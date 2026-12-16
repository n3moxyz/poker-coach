import { determineWinners, evaluateHand, type Card } from './poker';
import type { GamePhase, HandAction, PlayerState } from '../stores/gameStore';

/** The minimum raise adds the last full raise, even after a short all-in. */
export function minimumRaiseTo(actions: HandAction[], phase: GamePhase, bigBlind: number) {
  const bets = new Map<string, number>();
  let current = phase === 'preflop' ? bigBlind : 0;
  let increment = bigBlind;
  for (const action of actions) {
    if (action.phase !== phase) continue;
    const total = (bets.get(action.playerId) ?? 0) + action.amount;
    bets.set(action.playerId, total);
    if (total > current) {
      increment = Math.max(increment, total - current);
      current = total;
    }
  }
  return current + increment;
}

/** Divide each layer of the pot among eligible players. Return unmatched chips. */
export function settleHand(players: PlayerState[], stacks: Record<string, number>, board: Card[], dealer: number) {
  const contributions = players.map(p => stacks[p.id] - p.chips);
  const levels = [...new Set(contributions.filter(n => n > 0))].sort((a, b) => a - b);
  const active = players.filter(p => !p.hasFolded);
  const results = active.length > 1
    ? players.map(p => p.hasFolded ? null : evaluateHand([...p.cards, ...board]))
    : [];
  const payouts = players.map(() => 0);
  const winners = new Set<number>();
  const seatOrder = players.map((_, i) => (dealer + i + 1) % players.length);
  let pot = 0;
  let previous = 0;
  for (const level of levels) {
    const contributors = seatOrder.filter(i => contributions[i] >= level);
    const amount = (level - previous) * contributors.length;
    previous = level;
    const eligible = contributors.filter(i => !players[i].hasFolded);
    if (contributors.length === 1 || !eligible.length) {
      // No matching live bet at this depth. Refund any uncontested overage.
      for (const i of contributors) payouts[i] += amount / contributors.length;
      continue;
    }
    pot += amount;
    const shares = eligible.length === 1 ? eligible
      : determineWinners(eligible.map(i => results[i]!)).map(i => eligible[i]);
    shares.forEach((i, order) => {
      winners.add(i);
      payouts[i] += Math.floor(amount / shares.length) + (order < amount % shares.length ? 1 : 0);
    });
  }
  if (active.length === 1) winners.add(players.indexOf(active[0]));
  return {
    pot,
    players: players.map((p, i) => ({ ...p, chips: p.chips + payouts[i] })),
    winners: [...winners].map(i => players[i].name),
  };
}
