Create tickets with `python tools/board.py new --title "..." --event <event> --agents-ok <agent>,<agent> [--due YYYY-MM-DD --due-source <file> --priority P2 --depends-on TKT-001]`.
The tool writes the frontmatter and this body skeleton; then fill in Goal, Inputs, May touch, Must not touch, Stop points and Done when.

Keys: id, title, status (draft|ready|running|review|done|blocked), event (one of `events` in board.json), priority (P1|P2|P3), due, due_source, owner,
agents_ok, depends_on, waiting_on, approved_by, reviewer, verdict, brief, workdir, linear, created, updated, author, model.
