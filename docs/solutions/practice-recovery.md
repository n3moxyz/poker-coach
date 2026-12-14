# Recover a saved answer or hand after connection loss

A server can save the action before the browser loses its connection. Retrying with a new identifier can duplicate rewards.

The client keeps one submission ID for each attempt. The server scopes it to the player and serializes writes for that player. The same transaction updates the record, progress and achievement rewards. Repeated requests can recover the result without another award.

Keep the pending choice and the last feedback in the drill draft. Scope the draft by player and module. Expire it after 24 hours. Clear it on completion or an explicit fresh start. Active AI hands only support retries while the page stays open.

Run `node tests/demo.mjs --test`. The browser drops responses after the server writes an answer and a hand. The test checks the saved records after retry, then reloads progress. Use [README.md](../../README.md) for setup.
