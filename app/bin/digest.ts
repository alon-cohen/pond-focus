// Short Pond snapshot for /pond start. No AI. Usage: bun bin/digest.ts
import { join, resolve } from "node:path";
import { buildDigest } from "../server/digest";

const APP = resolve(import.meta.dir, "..");
const data = resolve(process.env.POND_DATA ?? join(APP, "../data"));
const inbox = resolve(process.env.POND_INBOX ?? join(data, "inbox"));
console.log(buildDigest(data, inbox, new Date()));
