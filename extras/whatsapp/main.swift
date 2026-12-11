// WA Reader: copies chosen WhatsApp chats into a private read-only mirror for the Pond "whatsapp" skill.
// It never opens WhatsApp's own files for writing: it copies the database to a temp folder first and reads the copy.
// Only this app gets Full Disk Access. It never sends anything and has no network code.
import Foundation
import SQLite3

let fm = FileManager.default
let home = fm.homeDirectoryForCurrentUser
let env = ProcessInfo.processInfo.environment  // WA_* overrides are for tests only
let container = env["WA_CONTAINER"].map { URL(fileURLWithPath: $0) } ?? home.appendingPathComponent("Library/Group Containers/group.net.whatsapp.WhatsApp.shared")
let out = env["WA_OUT"].map { URL(fileURLWithPath: $0) } ?? home.appendingPathComponent("Library/Caches/wa-mirror")
let config = env["WA_CONFIG"].map { URL(fileURLWithPath: $0) } ?? home.appendingPathComponent("Library/Application Support/wa-mirror")
let allowFile = config.appendingPathComponent("allow.txt")
let days = 90
var notes: [String] = []
let tmp = fm.temporaryDirectory.appendingPathComponent("wa-reader-\(getpid())")

func status(_ ok: Bool) {
  let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd HH:mm:ss"
  let text = "\(f.string(from: Date())) \(ok ? "ok" : "FAILED")\n" + notes.joined(separator: "\n") + "\n"
  try? text.write(to: out.appendingPathComponent("status.txt"), atomically: true, encoding: .utf8)
}
func fail(_ msg: String) -> Never { try? fm.removeItem(at: tmp); notes.append(msg); status(false); FileHandle.standardError.write((msg + "\n").data(using: .utf8)!); exit(1) }

try? fm.createDirectory(at: out, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
try? fm.createDirectory(at: config, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
if !fm.fileExists(atPath: allowFile.path) {
  try? "# One chat per line: the chat name as WhatsApp shows it (see chats.tsv). Lines starting with # are ignored.\n"
    .write(to: allowFile, atomically: true, encoding: .utf8)
}

// ---- find the chat database ----
guard let items = try? fm.contentsOfDirectory(atPath: container.path) else {
  fail("Cannot read the WhatsApp folder. Give WA Reader Full Disk Access in System Settings > Privacy & Security.")
}
var dbURL: URL? = nil
let preferred = container.appendingPathComponent("ChatStorage.sqlite")
if fm.fileExists(atPath: preferred.path) { dbURL = preferred }
else {
  let e = fm.enumerator(at: container, includingPropertiesForKeys: nil)
  while let u = e?.nextObject() as? URL {
    if u.pathExtension == "sqlite" { notes.append("seen: \(u.path.replacingOccurrences(of: container.path, with: ""))") }
    if u.lastPathComponent == "ChatStorage.sqlite" { dbURL = u; break }
  }
}
guard let src = dbURL else { fail("No ChatStorage.sqlite found. Top level has: \(items.sorted().joined(separator: ", "))") }

// ---- copy it (with its WAL files) so WhatsApp's files are never touched ----
try? fm.createDirectory(at: tmp, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
for suffix in ["", "-wal", "-shm"] {
  let s = URL(fileURLWithPath: src.path + suffix)
  if fm.fileExists(atPath: s.path) {
    do { try fm.copyItem(at: s, to: tmp.appendingPathComponent("db.sqlite" + suffix)) } catch { fail("Copy failed: \(error.localizedDescription)") }
  }
}

var db: OpaquePointer?
guard sqlite3_open_v2(tmp.appendingPathComponent("db.sqlite").path, &db, SQLITE_OPEN_READWRITE, nil) == SQLITE_OK else { fail("Cannot open the copy.") }
func columns(_ table: String) -> Set<String> {
  var st: OpaquePointer?; var s = Set<String>()
  if sqlite3_prepare_v2(db, "PRAGMA table_info(\(table))", -1, &st, nil) == SQLITE_OK {
    while sqlite3_step(st) == SQLITE_ROW { s.insert(String(cString: sqlite3_column_text(st, 1))) }
  }
  sqlite3_finalize(st); return s
}
let mcols = columns("ZWAMESSAGE"), scols = columns("ZWACHATSESSION")
for need in ["ZTEXT", "ZMESSAGEDATE", "ZCHATSESSION", "ZISFROMME"] where !mcols.contains(need) { fail("Unexpected schema: ZWAMESSAGE has no \(need). Columns: \(mcols.sorted().joined(separator: ","))") }
for need in ["ZPARTNERNAME", "ZCONTACTJID"] where !scols.contains(need) { fail("Unexpected schema: ZWACHATSESSION has no \(need).") }
func text(_ st: OpaquePointer?, _ i: Int32) -> String { sqlite3_column_text(st, i).map { String(cString: $0) } ?? "" }

// ---- chats.tsv: names only, no message text, so the user can pick chats ----
var list = "chat\tjid\tmessages\tlast\n"
var st: OpaquePointer?
let appleEpoch = 978307200.0
let listSQL = """
  SELECT s.ZPARTNERNAME, s.ZCONTACTJID, COUNT(m.Z_PK), MAX(m.ZMESSAGEDATE) FROM ZWACHATSESSION s
  LEFT JOIN ZWAMESSAGE m ON m.ZCHATSESSION = s.Z_PK GROUP BY s.Z_PK ORDER BY MAX(m.ZMESSAGEDATE) DESC
  """
let df = DateFormatter(); df.dateFormat = "yyyy-MM-dd HH:mm"
if sqlite3_prepare_v2(db, listSQL, -1, &st, nil) == SQLITE_OK {
  while sqlite3_step(st) == SQLITE_ROW {
    let last = sqlite3_column_type(st, 3) == SQLITE_NULL ? "" : df.string(from: Date(timeIntervalSince1970: sqlite3_column_double(st, 3) + appleEpoch))
    list += "\(text(st, 0).replacingOccurrences(of: "\t", with: " "))\t\(text(st, 1))\t\(sqlite3_column_int(st, 2))\t\(last)\n"
  }
}
sqlite3_finalize(st)
try? list.write(to: out.appendingPathComponent("chats.tsv"), atomically: true, encoding: .utf8)
try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: out.appendingPathComponent("chats.tsv").path)

// ---- mirror.sqlite: raw rows from allowed chats (last 90 days) plus the name tables ----
// Names are resolved by view.sql (in the config folder), so fixes there need no rebuild.
let allow = ((try? String(contentsOf: allowFile, encoding: .utf8)) ?? "").split(separator: "\n")
  .map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && !$0.hasPrefix("#") }
sqlite3_close(db)
let mirrorTmp = out.appendingPathComponent("mirror.tmp.sqlite")
try? fm.removeItem(at: mirrorTmp)
var mdb: OpaquePointer?
guard sqlite3_open(mirrorTmp.path, &mdb) == SQLITE_OK else { fail("Cannot write the mirror.") }
func exec(_ sql: String) -> Bool {
  if sqlite3_exec(mdb, sql, nil, nil, nil) != SQLITE_OK { notes.append("sql: \(String(cString: sqlite3_errmsg(mdb)))"); return false }
  return true
}
let q = { (v: String) in "'" + v.replacingOccurrences(of: "'", with: "''") + "'" }
_ = exec("ATTACH DATABASE \(q(tmp.appendingPathComponent("db.sqlite").path)) AS wa")
let names = allow.map(q).joined(separator: ",")
let cutoff = Date().addingTimeInterval(-Double(days) * 86400).timeIntervalSince1970 - appleEpoch
_ = exec("""
  CREATE TABLE wa_chats AS SELECT * FROM wa.ZWACHATSESSION WHERE ZPARTNERNAME IN (\(names.isEmpty ? "''" : names)) OR ZCONTACTJID IN (\(names.isEmpty ? "''" : names));
  CREATE TABLE wa_messages AS SELECT m.* FROM wa.ZWAMESSAGE m WHERE m.ZCHATSESSION IN (SELECT Z_PK FROM wa_chats) AND m.ZMESSAGEDATE > \(cutoff);
  CREATE INDEX wa_by_chat ON wa_messages(ZCHATSESSION, ZMESSAGEDATE);
  CREATE TABLE meta(key TEXT, value TEXT);
  """)
// Name tables, when present (contact names and jids only).
for t in ["ZWAGROUPMEMBER", "ZWAPROFILEPUSHNAME", "ZWAGROUPINFO"] {
  var st2: OpaquePointer?
  sqlite3_prepare_v2(mdb, "SELECT 1 FROM wa.sqlite_master WHERE type='table' AND name='\(t)'", -1, &st2, nil)
  let has = sqlite3_step(st2) == SQLITE_ROW; sqlite3_finalize(st2)
  if has { _ = exec("CREATE TABLE \(t.lowercased().replacingOccurrences(of: "zwa", with: "wa_")) AS SELECT * FROM wa.\(t)") }
  else { notes.append("no table \(t)") }
}
_ = exec("DETACH DATABASE wa")
// The readable view. view.sql wins when present.
let viewFile = config.appendingPathComponent("view.sql")
let defaultView = """
  CREATE VIEW messages AS SELECT c.ZPARTNERNAME AS chat,
    CASE WHEN m.ZISFROMME = 1 THEN 'me' ELSE c.ZPARTNERNAME END AS sender, m.ZISFROMME AS from_me,
    strftime('%Y-%m-%dT%H:%M', m.ZMESSAGEDATE + 978307200, 'unixepoch', 'localtime') AS ts, m.ZTEXT AS text
  FROM wa_messages m JOIN wa_chats c ON c.Z_PK = m.ZCHATSESSION WHERE m.ZTEXT IS NOT NULL;
  """
if let v = try? String(contentsOf: viewFile, encoding: .utf8), exec(v) { notes.append("view: view.sql") }
else { _ = exec("DROP VIEW IF EXISTS messages"); _ = exec(defaultView); notes.append("view: built-in") }
var st3: OpaquePointer?; var count = 0
if sqlite3_prepare_v2(mdb, "SELECT COUNT(*) FROM messages", -1, &st3, nil) == SQLITE_OK, sqlite3_step(st3) == SQLITE_ROW { count = Int(sqlite3_column_int(st3, 0)) }
sqlite3_finalize(st3)
_ = exec("INSERT INTO meta VALUES('updated', datetime('now','localtime'))")
sqlite3_close(mdb)
let mirror = out.appendingPathComponent("mirror.sqlite")
try? fm.removeItem(at: mirror)
try? fm.moveItem(at: mirrorTmp, to: mirror)
try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: mirror.path)
notes.append("chats allowed: \(allow.count), messages mirrored: \(count) (last \(days) days)")
try? fm.removeItem(at: tmp)
status(true)
