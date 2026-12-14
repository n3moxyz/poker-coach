// Existing databases can contain the old Q23. Correct only this exact deal on read.
// Keep original IDs, recorded attempts and historical XP intact.
export function practiceQuestion<T extends { type: string; content: unknown }>(question: T): T {
  if (question.type !== 'HAND_COMPARE') return question;
  const content = question.content as {
    hand1?: { cards?: string[] };
    hand2?: { cards?: string[]; name?: string };
  };
  if (content.hand2?.name !== 'King-high Flush' ||
      content.hand1?.cards?.join(' ') !== 'Ah Kh Qh Jh 2h' ||
      content.hand2.cards?.join(' ') !== 'Kd Qd Jd 10d 9d') return question;

  return {
    ...question,
    content: { ...content, hand2: { ...content.hand2, name: 'King-high Straight Flush' } },
    correctAnswer: 'hand2',
    explanation: 'The diamonds run from Nine through King in the same suit. That makes a straight flush, which beats the Ace-high flush.',
  };
}
