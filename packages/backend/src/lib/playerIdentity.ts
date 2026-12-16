// Only the server can supply links. Never use an email or a client-provided player ID.
const clerkId = /^user_[A-Za-z0-9]+$/;

export function playerResolver(links: string | undefined, live: boolean) {
  const players = new Map<string, string>();
  const originals = new Set<string>();
  if (live) {
    if (!links) throw new Error('Missing production Clerk player links');
    for (const entry of links.split(',')) {
      const pair = entry.split(':');
      const [subject, player] = pair;
      if (pair.length !== 2 || !clerkId.test(subject) || !clerkId.test(player) ||
          subject === player || players.has(subject) || originals.has(player) ||
          players.has(player) || originals.has(subject)) {
        throw new Error('Invalid production Clerk player links');
      }
      players.set(subject, player);
      originals.add(player);
    }
  }

  return (subject: string) => {
    if (!clerkId.test(subject) || originals.has(subject)) throw new Error('Invalid Clerk identity');
    return players.get(subject) ?? subject;
  };
}
