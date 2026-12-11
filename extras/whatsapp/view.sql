-- How the mirror shows messages. Edit freely: WA Reader runs this after every copy (no rebuild needed).
-- Copy of the live file: ~/Library/Application Support/wa-mirror/view.sql
CREATE VIEW messages AS
SELECT c.ZPARTNERNAME AS chat,
  CASE
    WHEN m.ZISFROMME = 1 THEN 'me'
    WHEN m.ZGROUPMEMBER IS NOT NULL THEN COALESCE(NULLIF(gm.ZCONTACTNAME, ''), NULLIF(pn.ZPUSHNAME, ''), gm.ZMEMBERJID)  -- ZFIRSTNAME holds an encoded value, not a name
    ELSE c.ZPARTNERNAME
  END AS sender,
  m.ZISFROMME AS from_me,
  strftime('%Y-%m-%dT%H:%M', m.ZMESSAGEDATE + 978307200, 'unixepoch', 'localtime') AS ts,
  m.ZTEXT AS text
FROM wa_messages m
JOIN wa_chats c ON c.Z_PK = m.ZCHATSESSION
LEFT JOIN wa_groupmember gm ON gm.Z_PK = m.ZGROUPMEMBER
LEFT JOIN wa_profilepushname pn ON pn.ZJID = gm.ZMEMBERJID
WHERE m.ZTEXT IS NOT NULL;
