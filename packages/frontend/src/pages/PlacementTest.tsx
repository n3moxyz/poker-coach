import BackupEmail from '@/components/BackupEmail';
import { useState, useCallback, useRef, useEffect } from 'react';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import SkipForward from 'lucide-react/dist/esm/icons/skip-forward';
import {
  useApiToken,
  usePlacementQuestions,
  useSubmitPlacementTest,
  useSkipPlacementTest,
  usePlacementTestStatus,
} from '@/hooks/useApi';
import { Brand, CardFan } from '@/components/Brand';
import { LearningQuestion, ResultStrip } from '@/components/games/LearningQuestion';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { PlacementQuestion, PlacementResult, PlacementAnswerFeedback } from '@/lib/api';

type TestScore = Pick<PlacementResult, 'score' | 'totalQuestions' | 'level'> & Partial<PlacementResult>;

type TestPhase = 'welcome' | 'testing' | 'results';

// Special marker for skipped questions - treated as wrong but shown differently in review
const SKIPPED_MARKER = '__SKIPPED__';

export default function PlacementTest() {
  const getToken = useApiToken();
  const { data: statusData, isLoading: statusLoading, refetch: checkStatus } = usePlacementTestStatus();
  const { data: questionsData, isLoading: questionsLoading, error: questionsError } = usePlacementQuestions();
  const submitTest = useSubmitPlacementTest();
  const skipTest = useSkipPlacementTest();

  const [phase, setPhase] = useState<TestPhase>('welcome');
  const [currentIndex, setCurrentIndex] = useState(0);
  // Store answers as a map for easy update when going back
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  // Use ref to track answers synchronously (avoids stale closure issues)
  const answersRef = useRef<Record<string, string>>({});
  const [result, setResult] = useState<TestScore | null>(null);
  const [answerFeedback, setAnswerFeedback] = useState<PlacementAnswerFeedback[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);

  // IMPORTANT: Store questions in state to prevent them from disappearing when query is invalidated
  // This fixes the race condition where mutation success invalidates queries before results are shown
  const [storedQuestions, setStoredQuestions] = useState<PlacementQuestion[]>([]);

  // Update stored questions when data loads (but never clear them once set)
  useEffect(() => {
    if (questionsData?.questions && questionsData.questions.length > 0 && storedQuestions.length === 0) {
      setStoredQuestions(questionsData.questions);
    }
  }, [questionsData?.questions, storedQuestions.length]);

  // Use stored questions if available, otherwise use fresh data
  const questions = storedQuestions.length > 0 ? storedQuestions : (questionsData?.questions || []);

  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion ? answersMap[currentQuestion.id] : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [phase, currentIndex]);

  // A committed test rejects duplicate submissions. Read the saved outcome before offering a retry.
  const recoverPlacement = useCallback(async () => {
    try {
      const status = await checkStatus({ throwOnError: true });
      if (status.data?.needsPlacementTest !== false) return false;
      const saved = await api.getPlacementTestResults(await getToken());
      if (!saved.totalQuestions) {
        window.location.replace('/');
        return true;
      }
      setResult(saved);
      setAnswerFeedback(saved.answers.map(answer => ({
        ...answer,
        explanation: answer.explanation ?? '',
        questionText: answer.questionText ?? undefined,
      })));
      return true;
    } catch {
      return false;
    }
  }, [getToken, checkStatus]);

  const handleStartTest = useCallback(() => {
    setSubmitError(false);
    setPhase('testing');
  }, []);

  const handleSkipTest = useCallback(async () => {
    // Set phase to results BEFORE mutation to prevent redirect race condition
    setPhase('results');
    try {
      await skipTest.mutateAsync();
      window.location.replace('/');
    } catch {
      if (await recoverPlacement()) return;
      setSubmitError(true);
      // Revert phase on error
      setPhase('welcome');
    }
  }, [skipTest, recoverPlacement]);

  // Auto-advance when user selects an answer
  const handleSelectAnswer = useCallback(async (answer: string) => {
    if (!currentQuestion || isSubmitting) return;

    setSubmitError(false);
    setIsSubmitting(true);
    // Store the answer in both state (for UI) and ref (for synchronous access)
    answersRef.current[currentQuestion.id] = answer;
    setAnswersMap((prev) => ({
      ...prev,
      [currentQuestion.id]: answer,
    }));

    // Small delay for visual feedback before advancing
    await new Promise((resolve) => setTimeout(resolve, 200));

    if (currentIndex >= questions.length - 1) {
      // This is the last question - submit all answers
      // Set phase to results BEFORE mutation to prevent redirect race condition
      // (mutation's onSuccess updates statusData before our code continues)
      setPhase('results');
      try {
        // Use the ref for synchronous access to all answers
        const allAnswers = questions.map((q) => ({
          questionId: q.id,
          answer: answersRef.current[q.id] || '',
        }));
        const response = await submitTest.mutateAsync(allAnswers);
        setResult(response.result);
        setAnswerFeedback(response.answers);
      } catch {
        if (await recoverPlacement()) return;
        setSubmitError(true);
        // Revert phase on error so user can retry
        setPhase('testing');
      } finally {
        setIsSubmitting(false);
      }
    } else {
      setIsSubmitting(false);
      // Move to next question
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentQuestion, currentIndex, questions, submitTest, isSubmitting, recoverPlacement]);

  const handleGoBack = useCallback(() => {
    if (currentIndex > 0) {
      setSubmitError(false);
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  // Skip current question (mark as skipped, which will be treated as wrong)
  const handleSkipQuestion = useCallback(async () => {
    if (!currentQuestion || isSubmitting) return;
    // Use the same flow as selecting an answer, but with the skipped marker
    await handleSelectAnswer(SKIPPED_MARKER);
  }, [currentQuestion, isSubmitting, handleSelectAnswer]);

  const handleContinue = useCallback(() => {
    // Force a full page reload to refresh the app state
    window.location.href = '/';
  }, []);

  // RESULTS SCREEN - Check this FIRST to prevent any other checks from interfering
  // This must come before loading/error checks because queries get invalidated after submission
  if (phase === 'results') {
    if (result) {
      return (
        <ResultsScreen
          result={result}
          feedback={answerFeedback}
          questions={questions}
          onContinue={handleContinue}
        />
      );
    }
    // Still waiting for result after submission
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-gold mx-auto mb-4" />
          <p className="text-muted-foreground">Calculating your results...</p>
        </div>
      </div>
    );
  }

  // Loading state (only when not showing results)
  if (statusLoading || questionsLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  // If placement test already completed, redirect to dashboard
  // BUT only if we're still on welcome screen - don't redirect mid-test or during results
  if (statusData && !statusData.needsPlacementTest && phase === 'welcome') {
    window.location.href = '/';
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-gold mx-auto mb-4" />
          <p className="text-muted-foreground">Placement test already completed. Redirecting...</p>
        </div>
      </div>
    );
  }

  // If API error (likely already completed), show message with redirect option
  // BUT only if we haven't started the test yet (phase === 'welcome')
  // If we're in testing phase, we have stored questions and should continue
  if ((questionsError || questions.length === 0) && phase === 'welcome') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <h2 className="text-xl font-semibold text-white mb-4">Unable to Load Questions</h2>
          <p className="text-muted-foreground mb-6">
            Check your connection and try again.
          </p>
          <button
            onClick={handleContinue}
            className="btn-primary"
          >
            Try again
            <ArrowRight className="w-5 h-5 ml-2" />
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'welcome') {
    return (
      <WelcomeScreen
        onStart={handleStartTest}
        onSkip={handleSkipTest}
        isSkipping={skipTest.isPending}
        error={submitError}
        totalQuestions={questions.length}
      />
    );
  }

  if (!currentQuestion) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">No questions available.</p>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => currentIndex ? handleGoBack() : setPhase('welcome')}
          className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-background-secondary hover:text-white"
          disabled={isSubmitting}
          aria-label={currentIndex ? 'Go to previous question' : 'Back to introduction'}
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <h1 className="text-base font-medium">Placement Test</h1>
        <span className="text-sm tabular-nums text-muted-foreground">{currentIndex + 1} / {questions.length}</span>
      </div>
      <nav className="flex gap-1 mb-4" aria-label="Question progress">
        {questions.map((q, i) => {
          const skipped = answersMap[q.id] === SKIPPED_MARKER;
          return (
            <button
              key={q.id}
              onClick={() => { setSubmitError(false); setCurrentIndex(i); }}
              disabled={i >= currentIndex || isSubmitting}
              aria-label={`Question ${i + 1}${i < currentIndex ? (skipped ? ' (skipped)' : ' (answered)') : i === currentIndex ? ' (current)' : ''}`}
              className="flex-1 h-11 group"
            >
              <span className={cn(
                'block h-1 rounded-full group-hover:opacity-80',
                i === currentIndex ? 'bg-gold' : i > currentIndex ? 'bg-white/10' : skipped ? 'bg-white/40' : 'bg-emerald-400'
              )} />
            </button>
          );
        })}
      </nav>
      <section aria-live="polite">
        <p className="text-sm font-medium text-gold mb-3">{currentQuestion.moduleName}</p>
        <LearningQuestion
          question={currentQuestion}
          selectedAnswer={currentAnswer}
          onSelect={handleSelectAnswer}
          disabled={isSubmitting}
        />
      </section>
      {submitError && !isSubmitting ? (
        <div role="alert" className="mt-5 text-center space-y-3">
          <p>We couldn’t confirm your score. Your answers are still here.</p>
          <div className="flex justify-center gap-3">
            <button onClick={() => currentAnswer && handleSelectAnswer(currentAnswer)} className="btn-primary">Retry</button>
            <button onClick={handleSkipTest} className="btn-secondary">Skip placement</button>
          </div>
        </div>
      ) : (
        <div className="mt-4 text-center">
          <button onClick={handleSkipQuestion} disabled={isSubmitting} className="btn-ghost gap-2">
            <SkipForward className="size-4" aria-hidden="true" />
            Skip Question
          </button>
          <p className="mt-2 text-sm text-muted-foreground">Choose an answer to continue. Skips count as incorrect.</p>
        </div>
      )}
    </main>
  );
}

interface WelcomeScreenProps {
  onStart: () => void;
  onSkip: () => void;
  isSkipping: boolean;
  error: boolean;
  totalQuestions: number;
}

function WelcomeScreen({ onStart, onSkip, isSkipping, error, totalQuestions }: WelcomeScreenProps) {
  return (
    <main className="min-h-dvh grid place-items-center px-5 py-8 text-center">
      <div className="w-full max-w-md">
        <Brand />
        <CardFan className="mx-auto my-6 w-40 sm:w-52" />
        <h1 className="page-title">Where should you start?</h1>
        <p className="page-subtitle max-w-sm mx-auto mt-3">
          Answer {totalQuestions} questions to unlock lessons that match your skills. You can retake the test anytime.
        </p>
        {error && <p role="alert" className="mt-4 text-rose-300">We couldn’t save your choice. Try again.</p>}
        <div className="mt-7 max-w-sm mx-auto">
          <button onClick={onStart} className="btn-primary w-full gap-2">
            Start Placement Test <ArrowRight className="size-5" aria-hidden="true" />
          </button>
          <button onClick={onSkip} disabled={isSkipping} className="btn-ghost w-full mt-2">
            {isSkipping ? 'Opening lessons…' : 'Skip (I’m a beginner)'}
          </button>
          <p className="mt-1 text-sm text-muted-foreground">Skip to start with Hand Rankings.</p>
          <BackupEmail />
        </div>
      </div>
    </main>
  );
}

interface ResultsScreenProps {
  result: TestScore;
  feedback: PlacementAnswerFeedback[];
  questions: PlacementQuestion[];
  onContinue: () => void;
}

function ResultsScreen({ result, feedback, questions, onContinue }: ResultsScreenProps) {
  const skipped = feedback.filter(answer => answer.userAnswer === SKIPPED_MARKER).length;
  const mistakes = feedback.filter(answer => !answer.isCorrect);
  const [showReview, setShowReview] = useState(false);
  return (
    <main className="max-w-2xl mx-auto px-4 py-10 sm:py-16">
      <div className="text-center">
        <p className="mb-3 text-sm font-medium text-gold">Placement test · {result.level}</p>
        <h1 className="page-title"><span>{result.score}/{result.totalQuestions}</span> correct</h1>
        <p className="page-subtitle mt-2">
          {result.modulesUnlocked ? `${result.modulesUnlocked} ${result.modulesUnlocked === 1 ? 'module' : 'modules'} available` : 'Your score is saved'}
          {result.xpGranted ? ` · +${result.xpGranted.toLocaleString()} XP` : ''}
        </p>
      </div>
      <div className="my-6">
        <ResultStrip answers={feedback.map(a => a.isCorrect ? 'correct' : a.userAnswer === SKIPPED_MARKER ? 'skipped' : 'incorrect')} />
        <p className="text-center text-sm text-muted-foreground mt-3">
          {result.score} correct · {mistakes.length - skipped} incorrect · {skipped} skipped
        </p>
      </div>
      <div className="mx-auto max-w-sm text-center">
        <button onClick={onContinue} className="btn-primary w-full gap-2">
          Go to Dashboard <ArrowRight className="size-5" aria-hidden="true" />
        </button>
        {mistakes.length > 0 && (
          <button onClick={() => setShowReview(!showReview)} aria-expanded={showReview} className="btn-ghost w-full mt-2">
            {showReview ? 'Hide Review' : `Review Answers (${mistakes.length})`}
          </button>
        )}
      </div>
      {showReview && (
        <div className="mt-4 space-y-5">
          {feedback.map((answer, i) => {
            const question = questions.find(q => q.id === answer.questionId);
            if (!question || answer.isCorrect) return null;
            const skipped = answer.userAnswer === SKIPPED_MARKER;
            return (
              <section key={answer.questionId} className="card px-3 sm:px-5">
                <p className="mb-3 text-sm text-muted-foreground">Question {i + 1} · {skipped ? 'Skipped' : 'Incorrect'}</p>
                <LearningQuestion question={question} selectedAnswer={skipped ? null : answer.userAnswer}
                  correctAnswer={answer.correctAnswer} onSelect={() => {}} disabled />
                <p className="mt-4 leading-relaxed text-muted-foreground">{answer.explanation}</p>
              </section>
            );
          })}
          <button className="btn-secondary w-full" onClick={onContinue}>Continue to lessons</button>
        </div>
      )}
    </main>
  );
}
