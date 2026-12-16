/**
 * Replay engine: derives board + player state at any action index from a HandRecord.
 * Pure functions — no side effects, no store dependency.
 */

import { type HandRecord, type HandAction, type GamePhase } from '@/stores/gameStore';

export interface ReplayPlayerState {
  id: string;
  name: string;
  cards: string[];
  chips: number;
  currentBet: number;
  hasFolded: boolean;
  isAllIn: boolean;
  isHuman: boolean;
  aiStyle?: string;
}

export interface ReplayState {
  players: ReplayPlayerState[];
  communityCards: string[];
  pot: number;
  phase: GamePhase;
  currentAction: HandAction | null;
  actionIndex: number;
  totalActions: number;
}

/**
 * Determine which community cards are visible based on the current phase of the action.
 * preflop = 0 cards, flop = 3, turn = 4, river = 5
 */
function getVisibleBoard(allCards: string[], phase: GamePhase): string[] {
  switch (phase) {
    case 'preflop':
      return [];
    case 'flop':
      return allCards.slice(0, 3);
    case 'turn':
      return allCards.slice(0, 4);
    case 'river':
    case 'showdown':
      return allCards.slice(0, 5);
    default:
      return [];
  }
}

/**
 * Given a HandRecord and an action index, reconstruct the full table state
 * at that point in the hand.
 */
export function reconstructReplayState(
  record: HandRecord,
  actionIndex: number
): ReplayState {
  const totalActions = record.actions.length;
  const clampedIndex = Math.max(-1, Math.min(actionIndex, totalActions - 1));

  // Older records lack stacks. The table omits their amounts instead of inventing them.
  const players: ReplayPlayerState[] = record.players.map((p) => ({
    id: p.id,
    name: p.name,
    cards: p.cards,
    chips: (record.startingChips?.[p.id] ?? 0) - (record.antes?.[p.id] ?? 0),
    currentBet: 0,
    hasFolded: false,
    isAllIn: false,
    isHuman: p.id === 'human',
    aiStyle: p.aiStyle,
  }));

  let pot = Object.values(record.antes ?? {}).reduce((sum, amount) => sum + amount, 0);
  let currentPhase: GamePhase = 'preflop';

  // Replay actions up to clampedIndex
  for (let i = 0; i <= clampedIndex; i++) {
    const action = record.actions[i];
    const player = players.find((p) => p.id === action.playerId);
    if (!player) continue;

    // Phase transition: collect bets into pot and reset currentBet
    if (action.phase !== currentPhase) {
      // Sweep bets into pot for the phase that just ended
      for (const p of players) {
        p.currentBet = 0;
      }
      currentPhase = action.phase as GamePhase;
    }

    switch (action.action) {
      case 'fold':
        player.hasFolded = true;
        break;
      case 'check':
        break;
      case 'call':
      case 'raise':
      case 'all-in':
      case 'post-blind':
        player.chips -= action.amount;
        player.currentBet += action.amount;
        pot += action.amount;
        if (action.action === 'all-in' || (record.startingChips && player.chips <= 0)) {
          player.isAllIn = true;
          player.chips = Math.max(0, player.chips);
        }
        break;
    }
  }

  const action = clampedIndex >= 0 ? record.actions[clampedIndex] : null;
  const finished = clampedIndex === totalActions - 1 && totalActions > 0;
  const phase = action ? action.phase : 'preflop';
  const runout = finished && players.filter(p => !p.hasFolded).length > 1;
  if (finished && record.startingChips) {
    players.forEach((player, i) => {
      player.chips = record.startingChips![player.id] + record.players[i].chipDelta;
    });
  }

  return {
    players,
    communityCards: runout ? record.communityCards : getVisibleBoard(record.communityCards, phase),
    pot: finished ? record.pot : pot,
    phase,
    currentAction: action,
    actionIndex: clampedIndex,
    totalActions,
  };
}

/** Get the street/phase at a given action index */
export function getPhaseAtIndex(actions: HandAction[], index: number): GamePhase {
  if (index < 0 || actions.length === 0) return 'preflop';
  const clamped = Math.min(index, actions.length - 1);
  return actions[clamped].phase as GamePhase;
}

/** Get the first action index for a given phase */
export function getFirstIndexForPhase(actions: HandAction[], phase: string): number {
  const idx = actions.findIndex((a) => a.phase === phase);
  return idx >= 0 ? idx : 0;
}

/** Get all unique phases in order */
export function getPhases(actions: HandAction[]): string[] {
  const seen = new Set<string>();
  const phases: string[] = [];
  for (const a of actions) {
    if (!seen.has(a.phase as string)) {
      seen.add(a.phase as string);
      phases.push(a.phase as string);
    }
  }
  return phases;
}
