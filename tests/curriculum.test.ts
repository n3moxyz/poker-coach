import { practiceQuestion } from '../packages/backend/src/lib/practiceQuestion';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { evaluateHand, stringToCard, determineWinners } from '../packages/frontend/src/lib/poker';
import { handRankingsQuestions } from '../packages/backend/prisma/questions/hand-rankings';
import { boardReadingQuestions } from '../packages/backend/prisma/questions/board-reading';
import { calculateModuleStatus } from '../packages/backend/src/services/moduleStatusService';

const evaluate = (cards: string[]) => evaluateHand(cards.map(stringToCard));

test('Every practice answer is selectable', async () => {
  const folder = '../packages/backend/prisma/questions/';
  let count = 0;
  for (const file of readdirSync(new URL(folder, import.meta.url))) {
    const mod = await import(folder + file);
    const questions = Object.values(mod).find(Array.isArray)!;
    for (const { content, correctAnswer, type } of questions) {
      const options = type === 'HAND_COMPARE' ? ['hand1', 'hand2']
        : type === 'PLAY_FOLD' ? ['Play', 'Fold']
        : type === 'MULTIWAY_SHOWDOWN' ? content.players.map(p => p.name)
        : content.options;
      assert.ok(options?.includes(correctAnswer), file + ' ' + content.question + ' ' + correctAnswer);
      count++;
    }
  }
  assert.equal(count, 385);
});

handRankingsQuestions.forEach(({ content, correctAnswer }, i) => {
  test('Hand Rankings ' + (i + 1), () => {
    if (content.hand1 && content.hand2) {
      const winners = determineWinners([evaluate(content.hand1.cards), evaluate(content.hand2.cards)]);
      assert.equal(winners.length, 1);
      assert.equal('hand' + (winners[0] + 1), correctAnswer);
    } else {
      assert.equal(evaluate(content.hand!.cards).name.replace('Flush (Wheel)', 'Flush'), correctAnswer.replace('the Wheel', 'Wheel'));
    }
  });
});

boardReadingQuestions.forEach(({ content, type, correctAnswer }, i) => {
  test('Board Reading ' + (i + 1), () => {
    const cards = [...content.board, ...content.players.flatMap(p => p.cards)];
    assert.equal(new Set(cards).size, cards.length);
    const winners = determineWinners(content.players.map(p => evaluate([...content.board, ...p.cards])));
    if (type === 'SPLIT_POT') {
      assert.equal(winners.length > 1, correctAnswer.startsWith('Yes'));
    } else {
      assert.equal(winners.length, 1);
      assert.equal(content.players[winners[0]].name, correctAnswer);
    }
  });
});

test('Module milestones require enough answers and cannot pay out twice', () => {
  const status = (correctAnswers: number, totalAnswers: number, status = 'IN_PROGRESS') =>
    calculateModuleStatus({ isUnlocked: true, userProgress: { correctAnswers, totalAnswers, status } });
  assert.equal(status(1, 1), 'IN_PROGRESS');
  assert.equal(status(7, 10), 'COMPLETED');
  assert.equal(status(15, 20), 'COMPLETED');
  assert.equal(status(16, 20), 'MASTERED');
  assert.equal(status(16, 21, 'MASTERED'), 'MASTERED');
});

test('Legacy straight flush is corrected on read without editing the stored question', () => {
  const fixed = handRankingsQuestions[22];
  const old = {
    ...fixed,
    content: { ...fixed.content, hand2: { ...fixed.content.hand2!, name: 'King-high Flush' } },
    correctAnswer: 'hand1',
    explanation: 'Legacy feedback',
  };
  assert.deepEqual(practiceQuestion(old), fixed);
  assert.equal(old.correctAnswer, 'hand1');
  const other = { ...old, content: { ...old.content, hand2: { ...old.content.hand2, cards: ['Kd', 'Qd', 'Jd', '10d', '8d'] } } };
  assert.equal(practiceQuestion(other), other);
});
