import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { usePlacementTestResults, useResetPlacementTest } from '@/hooks/useApi';
import { LoadError, Loading } from '@/components/LoadState';
import { LearningQuestion, ResultStrip } from '@/components/games/LearningQuestion';

function displayAnswer(value: string) {
  return value.replace(/^hand([12])$/, 'Hand $1');
}

export default function PlacementReview({ skippedLabel = 'Retake Test' }: { skippedLabel?: string }) {
  const { data, isLoading, refetch } = usePlacementTestResults();
  const reset = useResetPlacementTest();
  const [expanded, setExpanded] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (isLoading) return <Loading subject="placement results" />;
  if (!data) return <LoadError subject="your placement results" retry={refetch} />;

  const skipped = data.answers.filter(answer => answer.isSkipped).length;
  const completed = data.totalQuestions > 0;
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{completed ? 'Placement test' : 'Placement test skipped'}</h2>
        {completed ? (
          <>
            <p className="mt-2 text-sm sm:text-base">
              <strong>{data.score}/{data.totalQuestions} correct</strong> · {skipped}&nbsp;skipped · {data.totalQuestions - data.score - skipped}&nbsp;incorrect
            </p>
            <p className="text-muted-foreground text-sm mt-1">
              Starting level {data.level} · {new Date(data.completedAt).toLocaleDateString()}
            </p>
          </>
        ) : <p className="page-subtitle">Answer 10 questions to find your starting level.</p>}
      </div>
      {completed && <ResultStrip answers={data.answers.map(answer =>
        answer.isCorrect ? 'correct' : answer.isSkipped ? 'skipped' : 'incorrect')} />}
      <div className="flex flex-wrap gap-2">
        {completed && (
          <button className="btn-secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? <><ChevronUp size={18} /> Hide Details</> : <><ChevronDown size={18} /> View Results</>}
          </button>
        )}
        {!confirm && <button className={completed ? 'btn-ghost' : 'btn-secondary'} onClick={() => setConfirm(true)}>
          <RotateCcw size={16} /> {completed ? 'Retake Test' : skippedLabel}
        </button>}
      </div>
      {confirm && <div>
        <p className="mb-3">{completed ? 'This replaces your last test result.' : 'Ready to start the test?'} You keep your XP and course progress.</p>
        {reset.isError && <p className="mb-3 text-sm text-rose-300" role="alert">We couldn’t restart the test. Try again.</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={reset.isPending}
            onClick={() => reset.mutate(undefined, { onSuccess: () => window.location.assign('/placement-test') })}>
            {reset.isPending ? 'Starting…' : 'Confirm and keep progress'}
          </button>
          <button className="btn-ghost" disabled={reset.isPending} onClick={() => { setConfirm(false); reset.reset(); }}>Cancel</button>
        </div>
      </div>}
      {expanded && <ol className="divide-y divide-border">
        {data.answers.map((answer, i) => (
          <li key={answer.questionId} className="py-4 space-y-1 text-sm">
            <div className="flex flex-wrap justify-between gap-2 font-medium">
              <span>{i + 1}. {answer.moduleName}</span>
              <span className={answer.isCorrect ? 'text-emerald-300' : answer.isSkipped ? 'text-gold' : 'text-rose-300'}>
                {answer.isCorrect ? 'Correct' : answer.isSkipped ? 'Skipped' : 'Incorrect'}
              </span>
            </div>
            {answer.question ? (
              <div className="py-3">
                <LearningQuestion question={answer.question} disabled onSelect={() => {}}
                  selectedAnswer={answer.isSkipped ? null : answer.userAnswer} correctAnswer={answer.correctAnswer} />
              </div>
            ) : <>
              {answer.questionText && <p>{answer.questionText}</p>}
              {!answer.isCorrect && !answer.isSkipped && <p>Your answer was {displayAnswer(answer.userAnswer)}.</p>}
              <p>Correct answer · {displayAnswer(answer.correctAnswer)}</p>
            </>}
            {answer.explanation && <p className="text-muted-foreground">{answer.explanation}</p>}
          </li>
        ))}
      </ol>}
    </section>
  );
}
