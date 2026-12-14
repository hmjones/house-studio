# House Studio

After completing a requested project change, run the relevant checks, including
`python tests/syntax.py` and `node tests/cabinets.cjs` for cabinet changes.
When checks pass, automatically commit the completed work and push the current
branch to GitHub on `origin` unless the user asks otherwise. For work on
`main`, push to `main`. Verify the remote commit and report the result.

Fetch before pushing and preserve upstream changes. Never force-push or include
unrelated edits, credentials, or temporary files. If checks fail, syncing is
blocked, or a conflict needs a design decision, report what remains local.
