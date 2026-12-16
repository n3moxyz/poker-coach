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

## Apple private relay accounts

An imported address marked verified does not prove that a new sender can deliver sign-in codes. Clerk does not copy social connections during import. A different Apple developer team may receive a different Apple identifier and relay address.

1. Compare the complete source and destination Clerk rosters. Include people who signed in but never finished the first player sync.
2. Keep Apple sign-in on the original instance. A returning player opens **Open profile** on the dashboard or placement welcome screen.
3. The player selects **Add email address** and verifies an inbox they control. Keep the original Apple connection and relay address.
4. Check the source account again through the Clerk backend. Require a verified, non-relay address. Exclude test aliases. Check for a collision on either instance.
5. Attach the verified address only to the destination account whose external ID matches the original subject. Keep the original primary address. Never merge by email.
6. Confirm the player can sign in with the backup address on the production account portal. Check the production user ID and external ID again.
7. Repeat the roster check, including new sign-ups, before switching. Stop on any missing, conflicting or unverified account. Keep users on the original instance until all have a working sign-in method.

The reminder is informational. It does not write email addresses to the player database, change sign-in methods or authorize a migration. Never use a development token to authenticate a production session.

See [Clerk’s import limits](https://clerk.com/docs/guides/development/migrating/clerk-to-clerk), [Apple sign-in credentials](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/apple) and [Apple’s relay rules](https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/).
