# Preserve players across a Clerk instance change

Clerk gives each imported user a new subject. PokerCoach stores the original ID on the player, progress, hands and browser drafts. Matching email addresses can attach progress to the wrong player.

1. Match source Clerk IDs to player IDs. Confirm verified primary addresses and check for conflicts. Stop if either list changes during the move.
2. Import only the matched accounts into the correct production instance. Keep the original ID as the Clerk external ID. Keep the source intact.
3. Read back each new ID, external ID and verified address. Compare the links with the source and check saved activity counts.
4. Generate the backend-only `CLERK_PLAYER_LINKS` value from these pairs. Use comma-separated `newClerkId:originalPlayerId` entries with no spaces. Keep all values in private server configuration.
5. Verify that the compiled resolver returns each original player ID. Check every sign-in method and confirm a recovery route for hidden relay addresses.
6. Deploy the compatible app first. The development key ignores the links. Recheck the roster before switching keys.
7. Switch the backend secret and the production frontend publishable key together. Keep preview and local keys unchanged.
8. Verify sign-in, placement, saved progress and a resumed drill with an authorized account. Check sign-out and account isolation.

If verification fails, restore the prior matching key pair and frontend deployment. Retain both Clerk instances and the links. Reconcile any players who joined during the switch before retrying. Never rewrite player rows or reset the database to fix sign-in.

The API accepts production sessions from the PokerCoach Clerk issuer and site only. Unknown new subjects keep their own IDs. The browser uses the synced player ID for drafts. Never accept a player ID from the browser to select somebody’s progress.
