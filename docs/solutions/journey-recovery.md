# Recover interrupted Poker Coach sessions

## A saved placement looks unsent

If the final response is lost, another submission can fail because the server already saved the test. Read placement status and results first. Recover that score or offer retry if the save cannot be confirmed. Keep the question order stable when a batch shares a timestamp.

The Modules and History reviews need the cards, board and situation for each question. Older API responses only include text. Retaking starts a new test and retains XP and course progress.

## A shortcut acts behind a menu

Keyboard listeners run on the window. Stop key events at the More dialog. Let focused buttons handle Enter and Space. Ignore repeated keydown events. Test S during practice and F at the table with More open. The current screen must stay unchanged.

## The table stops or a replay shows the wrong state

A delayed opponent action can outlive its table. Cancel pending work on reset and ignore stale actions. Keep the table for in-app navigation by the same player. Discard it when the player session ends.

Check that the replay uses the same card encoding as the table. Rebuild bets and pots from the starting stacks, antes and actions. Test unequal contributions and odd chips. Sum the chip changes after settlement. The total must be zero.

## Verify

Run the commands in [README](../../README.md#checks). The demo uses disposable PostgreSQL data. The browser test drops successful responses for answers, placement and hand saves. It compares the restored UI with database state.
