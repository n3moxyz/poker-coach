import { memo } from 'react';
import Check from 'lucide-react/dist/esm/icons/check';
import X from 'lucide-react/dist/esm/icons/x';
import type { Question, PlacementQuestion } from '@/lib/api';
import { cn } from '@/lib/utils';
import { HandDisplay } from './PlayingCard';
import TableView from './TableView';

type Prompt = Question | PlacementQuestion;
type Hand = { cards: string[]; name: string };
type Player = { seat: number; name: string; cards: string[] };

// Keyboard shortcuts and visual choices must follow the same order, including shuffled hands.
export function choices(question: Prompt) {
  const { type, content } = question;
  if (type === 'HAND_COMPARE') return content.reversed ? ['hand2', 'hand1'] : ['hand1', 'hand2'];
  if (type === 'PLAY_FOLD') return ['Play', 'Fold'];
  if (type === 'MULTIWAY_SHOWDOWN') return (content.players as Player[]).map(player => player.name);
  return (content.options as string[]) || [];
}

interface Props {
  question: Prompt;
  selectedAnswer: string | null;
  onSelect: (answer: string) => void;
  correctAnswer?: string;
  disabled?: boolean;
  shortcuts?: boolean;
}

export const LearningQuestion = memo(function LearningQuestion({
  question, selectedAnswer, onSelect, correctAnswer, disabled, shortcuts,
}: Props) {
  const { content, type } = question;
  const compare = type === 'HAND_COMPARE';
  const binary = type === 'PLAY_FOLD';
  const showdown = type === 'MULTIWAY_SHOWDOWN';
  const hand = Array.isArray(content.hand) ? content.hand : (content.hand as Hand)?.cards;
  const board = content.board as string[] | undefined;
  const context = [content.setup, content.situation, content.line].filter(value => typeof value === 'string');

  return (
    <div>
      {context.map((text, i) => (
        <p key={i} className="mb-3 leading-relaxed text-muted-foreground">{text}</p>
      ))}
      <h2 className={cn('mb-5 text-lg sm:text-xl font-semibold text-white leading-snug', (compare || binary || showdown) && 'text-center')}>
        {String(content.question)}
      </h2>
      {showdown || type === 'SPLIT_POT' ? (
        <TableView
          board={board || []}
          players={content.players as Player[]}
          selectedPlayer={selectedAnswer ?? undefined}
          onSelectPlayer={showdown ? onSelect : undefined}
          disabled={!showdown || Boolean(correctAnswer) || disabled}
          showResult={Boolean(correctAnswer)}
          correctAnswer={correctAnswer}
          className={!showdown ? 'mb-4' : ''}
        />
      ) : (
        <>
          {binary && <p className="mb-2 text-center text-sm text-muted-foreground">Position · {String(content.position)}</p>}
          {[hand, board].map((cards, i) => cards?.length ? (
            <div key={i} className="mb-4 text-center">
              {board && <p className="mb-1.5 text-sm text-muted-foreground">{i ? 'Board' : 'Your hand'}</p>}
              <HandDisplay cards={cards} size={binary ? 'lg' : 'sm'} className="justify-center" />
            </div>
          ) : null)}
        </>
      )}
      {!showdown && (
        <div className={cn('grid gap-2.5', binary && 'grid-cols-2', compare && 'sm:grid-cols-2')}>
          {choices(question).map((option, index) => {
            const selected = selectedAnswer === option;
            const correct = correctAnswer === option;
            const incorrect = correctAnswer && selected && !correct;
            const deal = compare ? content[option] as Hand : null;
            const label = deal ? (correctAnswer ? deal.name : 'Hand ' + (index + 1)) : option;
            return (
              <button
                key={option}
                disabled={disabled || Boolean(correctAnswer)}
                onClick={() => onSelect(option)}
                className={cn(
                  'flex min-h-12 items-center gap-2 rounded-xl border px-3 py-3 text-left font-medium leading-snug transition-colors enabled:active:bg-felt',
                  compare && 'flex-col justify-center px-1 sm:py-5',
                  binary && 'justify-center',
                  correct ? 'border-emerald-400 bg-emerald-400/10 text-emerald-200'
                    : incorrect ? 'border-rose-400 bg-rose-400/10 text-rose-200'
                    : selected ? 'border-gold bg-gold/10 text-gold'
                    : 'border-white/20 bg-white/[.04] text-white enabled:hover:border-gold/70 enabled:hover:bg-white/[.07]'
                )}
              >
                <span className={cn('flex items-center gap-2', compare && 'text-sm')}>
                  {shortcuts && !correctAnswer && (
                    <kbd aria-hidden="true" className="hidden sm:inline-grid place-items-center size-6 shrink-0 rounded border border-white/15 font-mono text-xs text-muted-foreground">
                      {index + 1}
                    </kbd>
                  )}
                  {correct && <Check className="size-4 shrink-0" aria-label="Correct answer" />}
                  {incorrect && <X className="size-4 shrink-0" aria-label="Your answer" />}
                  <span>{label}</span>
                </span>
                {deal && <HandDisplay cards={deal.cards} size="sm" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});

export function ResultStrip({ answers }: { answers: Array<'correct' | 'incorrect' | 'skipped'> }) {
  return (
    <ol className="flex gap-1" aria-label="Results in question order">
      {answers.map((answer, i) => (
        <li key={i} className={cn(
          'flex-1 rounded-md min-w-0 grid place-items-center h-8',
          answer === 'correct' ? 'bg-emerald-400/15 text-emerald-300' :
          answer === 'incorrect' ? 'bg-rose-400/15 text-rose-300' : 'bg-white/10 text-muted-foreground'
        )}>
          <span className="sr-only">Question {i + 1} {answer}</span>
          {answer === 'correct' ? <Check aria-hidden="true" className="size-4" />
            : answer === 'incorrect' ? <X aria-hidden="true" className="size-4" />
            : <span aria-hidden="true">–</span>}
        </li>
      ))}
    </ol>
  );
}
