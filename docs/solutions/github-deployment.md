# Verify a PokerCoach backend deployment

A GitHub delivery can fail before it reaches Coolify. Check the repository webhook delivery and the application deployment log separately.

- A connection error or 502 can indicate an obsolete host or a blocked management port. Keep the dashboard private.
- Use the PokerCoach HTTPS route with certificate verification, JSON push events and the matching application webhook secret.
- The proxy matches the exact host, path, method, GitHub repository and hook headers, event and signature format. Coolify verifies the raw request signature.
- If you replace the hook, update its ID in the dedicated router. Keep the dashboard and other applications outside this route.
- A ping checks connectivity. A signed push to the configured branch tests deployment. Confirm that the response says the deployment was queued.
- Redeliver only the current main commit. Check for an existing deployment first. Replaying an old push can deploy an old revision.
- Confirm Coolify finished the webhook deployment. Compare the live API health revision with the full release commit.

If the route fails, disable the repository hook and remove only the dedicated route. Deploy the verified main revision manually until the hook works again.
