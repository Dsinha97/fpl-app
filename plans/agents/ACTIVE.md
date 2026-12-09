# Active claims

One line per thing an agent is editing right now, so co-equal agents never edit the same file, sheet or folder at once.
Add a line before you start (`python tools/claims.py claim AGENT WHAT`); remove it when you finish (`release`).
A claim expires after its ttl (default 2 hours); an expired claim blocks nobody.

Format: `- <agent> | <what: file, wiki page, sheet rows, output folder> | started YYYY-MM-DD HH:MM [| ttl 2h]`

## Claims

