import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stringToCard } from '../packages/frontend/src/lib/poker';
import { generateAIPlayers, getPosition } from '../packages/frontend/src/lib/aiOpponents';
import { evaluateAction } from '../packages/frontend/src/lib/coaching';
import { reconstructReplayState } from '../packages/frontend/src/lib/replayEngine';
import { setSoundEnabled } from '../packages/frontend/src/lib/sounds';
import { minimumRaiseTo, settleHand } from '../packages/frontend/src/lib/tableRules';
import { useGameStore, type GameConfig } from '../packages/frontend/src/stores/gameStore';

setSoundEnabled(false);
const game = useGameStore.getState;
const start = (config: Partial<GameConfig> = {}) => {
  game().resetGame();
  game().updateConfig(config);
  game().startGame();
};
function finishWith(chips: number[]) {
  const players = game().players.map((p, i) => ({ ...p, chips: chips[i] }));
  useGameStore.setState({ players, phase: 'showdown' });
  game().newHand();
}

test('Dealer acts late, opponents are distinct and the big blind can check for free', () => {
  assert.equal(getPosition(0, 0, 6), 'late');
  assert.equal(new Set(generateAIPlayers(7, 'medium').map(p => p.name)).size, 7);
  const feedback = evaluateAction({ action: 'check', amount: 0 }, {
    phase: 'preflop', position: 'blind', numPlayers: 3, currentBet: 2, playerBet: 2,
    bigBlind: 2, pot: 6, chips: 198, holeCards: ['7s', '2h'].map(stringToCard), communityCards: [],
  });
  assert.equal(feedback.grade, 'Good');
  assert.match(feedback.message, /checked/);
});

test('Invalid raises have no effect and a late AI turn after exit cannot complete a hand', () => {
  start();
  game().playerRaise(3);
  assert.equal(game().pot, 3);
  game().playerRaise(7);
  assert.equal(game().pot, 10);
  assert.equal(minimumRaiseTo(game().handActions, 'preflop', 2), 12);
  game().resetGame();
  game()._processAITurn();
  assert.equal(game().phase, 'setup');
  assert.equal(game().handHistory.length, 0);
});

test('A fold heads up deals no board, never loses extra chips and saves XP once', () => {
  start({ playerCount: 2 });
  game().playerFoldAndSkip();
  const record = game().handHistory[0];
  assert.deepEqual(record.communityCards, []);
  assert.equal(record.pot, 2);
  assert.deepEqual(record.players.map(p => p.chipDelta), [-1, 1]);
  game().addSessionXp(record.id, 20, 25);
  game().addSessionXp(record.id, 20, 25);
  assert.equal(game().sessionXpEarned, 45);
  const final = reconstructReplayState(record, record.actions.length - 1);
  assert.equal(final.players[0].hasFolded, true);
  assert.deepEqual(final.players.map(p => p.chips), [199, 201]);
});

test('Main pot, side pot, and unmatched chips settle separately', () => {
  start();
  const hands = [['As', 'Ah'], ['Ks', 'Kh'], ['Js', 'Jh']];
  const players = game().players.map((p, i) => ({ ...p, chips: 0, cards: hands[i].map(stringToCard) }));
  const stacks = Object.fromEntries(players.map((p, i) => [p.id, [10, 50, 90][i]]));
  const table = settleHand(players, stacks, ['2c', '4s', '6d', '9c', 'Qd'].map(stringToCard), 0);
  assert.equal(table.pot, 110);
  assert.deepEqual(table.players.map(p => p.chips), [30, 80, 40]);
  assert.deepEqual(table.winners, players.slice(0, 2).map(p => p.name));
  players[2].hasFolded = true;
  const tie = settleHand(players, Object.fromEntries(players.map(p => [p.id, 5])),
    ['10c', 'Jc', 'Qc', 'Kc', 'Ac'].map(stringToCard), 0);
  assert.deepEqual(tie.players.map(p => p.chips), [7, 8, 0]);
});

test('Cash table offers one rebuy and rotates once, or ends if rebuys are off', () => {
  start({ gameMode: 'cash-game', playerCount: 2 });
  finishWith([0, 400]);
  assert.equal(game().needsRebuy, true);
  game().doRebuy();
  assert.equal(game().rebuyCount, 1);
  assert.equal(game().dealerIndex, 1);
  assert.equal(game().handStartChips.human, 200);
  start({ gameMode: 'cash-game', playerCount: 2, rebuyEnabled: false });
  finishWith([0, 400]);
  assert.equal(game().phase, 'summary');
  assert.equal(game().needsRebuy, false);
});

test('Tournament levels last the full schedule, and replay includes antes and the all-in board', () => {
  start({ gameMode: 'tournament', handsPerLevel: 5 });
  useGameStore.setState({ totalHandsPlayed: 4 });
  finishWith([200, 200, 200]);
  assert.equal(game().currentBlindLevel, 0);
  finishWith([200, 200, 200]);
  assert.equal(game().currentBlindLevel, 1);
  useGameStore.setState({ totalHandsPlayed: 10 });
  finishWith([598, 1, 1]);
  assert.equal(game().currentBlindLevel, 2);
  const record = game().handHistory[0];
  assert.equal(record.players.reduce((sum, p) => sum + p.chipDelta, 0), 0);
  assert.equal(reconstructReplayState(record, -1).pot, 3);
  const end = reconstructReplayState(record, record.actions.length - 1);
  assert.equal(end.communityCards.length, 5);
  assert.equal(end.players.reduce((sum, p) => sum + p.chips, 0), 600);
  game().resetGame();
});

test('Tournament skips eliminated seats and reports both finishing outcomes', () => {
  start({ gameMode: 'tournament' });
  finishWith([200, 0, 400]);
  assert.equal(game().players.length, 2);
  assert.equal(game().dealerIndex, 1);
  finishWith([600, 0]);
  assert.equal(game().tournamentFinished, true);
  assert.equal(game().tournamentPlacement, 1);
  start({ gameMode: 'tournament' });
  finishWith([0, 300, 300]);
  assert.equal(game().tournamentPlacement, 3);
  game().resetGame();
});
