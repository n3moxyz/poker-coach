import { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import CheckCircle from 'lucide-react/dist/esm/icons/check-circle';
import XCircle from 'lucide-react/dist/esm/icons/x-circle';
import Trophy from 'lucide-react/dist/esm/icons/trophy';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Lightbulb from 'lucide-react/dist/esm/icons/lightbulb';
import SkipForward from 'lucide-react/dist/esm/icons/skip-forward';
import LogOut from 'lucide-react/dist/esm/icons/log-out';
import { useQuestions, useSubmitAnswer } from '@/hooks/useApi';
import { LearningQuestion, choices, ResultStrip } from '@/components/games/LearningQuestion';
import { ApiError } from '@/lib/api';
import { Loading, LoadError } from '@/components/LoadState';
import { useHotkeys } from '@/hooks/useHotkeys';
import { cn, formatXp } from '@/lib/utils';
import type { Question, AnswerResult } from '@/lib/api';

const QUESTIONS_PER_SESSION = 10;

// Generate contextual hints based on question type
function getHintForQuestion(question: Question): string {
  const content = question.content as Record<string, unknown>;

  switch (question.type) {
    case 'HAND_COMPARE':
    case 'HAND_RANK':
      return "Remember the hand rankings from highest to lowest: Royal Flush, Straight Flush, Four of a Kind, Full House, Flush, Straight, Three of a Kind, Two Pair, One Pair, High Card.";
    case 'MULTIWAY_SHOWDOWN':
    case 'SPLIT_POT':
      return "Each player makes their best 5-card hand from 7 cards (2 hole + 5 board). Look for the highest hand ranking first, then compare kickers if tied.";
    case 'ACTION_AVAILABLE':
    case 'STREET_ORDER':
    case 'BLIND_STRUCTURE':
    case 'TURN_ORDER':
      return "Streets go: Preflop → Flop (3 cards) → Turn (1 card) → River (1 card). Actions: Check (no bet to call), Bet (first to put money in), Call, Raise, Fold.";
    case 'POSITION_ID':
    case 'POSITION_ADVANTAGE':
    case 'POSITION_ORDER':
    case 'POSITION_STRATEGY':
      return "Start at the button. Moving clockwise, the small blind and big blind sit before the first player to act preflop. Button acts last post-flop = information advantage. Late position can play more hands.";
    case 'PLAY_FOLD':
    case 'PREFLOP':
    case 'HAND_CATEGORY':
      return "Premium hands: AA, KK, QQ, AK. In early position, play tight. On the button, you can play more hands due to position advantage.";
    case 'BET_INTENT':
    case 'BET_RESPONSE':
    case 'BET_SIZE':
      return "A value bet invites weaker hands to call. A bluff aims to make stronger hands fold. Betting for protection makes draws pay to see another card.";
    case 'HAND_STRENGTH':
    case 'BOARD_TEXTURE':
    case 'FLOP_ACTION':
      return "Categorize your hand: Strong (top pair+), Medium (middle pair), Weak (bottom pair/no pair), Draw (flush/straight draw). Dry boards = few draws, Wet boards = many draws.";
    case 'ODDS_CALC':
    case 'OUTS_COUNT':
    case 'ODDS_CONVERT':
    case 'DECISION':
    case 'RULE_OF':
      return "Rule of 2 and 4: Multiply outs by 2 for one card, by 4 for two cards. Flush draw = 9 outs (~36% with two cards). OESD = 8 outs (~32%).";
    case 'STORY_CONSISTENT':
    case 'BLUFF_SPOT':
    case 'VALUE_OR_BLUFF':
    case 'BLUFF_FREQUENCY':
      return "Good bluffs tell a consistent story. Bluff in position, with scare cards, against players who can fold. Small bets usually want calls (value), big bets apply pressure.";
    case 'SPOT_MISTAKE':
    case 'TILT_RESPONSE':
    case 'RESULTS_VS_DECISION':
    case 'BANKROLL':
    case 'SESSION_MANAGEMENT':
      return "Focus on decision quality, not results. Good decisions can lose, bad decisions can win. Take breaks when tilting. Have 20+ buy-ins for your stake.";
    default:
      if (content.hint) {
        return content.hint as string;
      }
      return "Take your time and consider all the options carefully. Think about the fundamental concepts you've learned.";
  }
}

interface SessionState {
  currentIndex: number;
  answers: Array<{
    questionId: string;
    answer: string;
    result: AnswerResult | null;
    skipped?: boolean;
  }>;
  isComplete: boolean;
}

interface SavedSession extends SessionState {
  questions: Question[];
  savedAt: number;
  attemptId: string;
  pending?: string;
}

function readSession(key: string): SavedSession | null {
  try {
    const saved: SavedSession = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved || !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt >= 86400000 ||
        !Array.isArray(saved.questions) || !Array.isArray(saved.answers) ||
        !Number.isInteger(saved.currentIndex) || !saved.questions[saved.currentIndex] ||
        !saved.attemptId || saved.isComplete ||
        ![saved.currentIndex, saved.currentIndex + 1].includes(saved.answers.length) ||
        !saved.questions.every(q => q?.id && q.content?.question) ||
        !saved.answers.every((a,i) => a.questionId === saved.questions[i].id &&
          (a.skipped || (a.result?.xp && Array.isArray(a.result.achievements))))) return null;
    return saved;
  } catch {
    return null;
  }
}

function answerXp(result: AnswerResult | null) {
  return result ? result.xp.earned + result.xp.masteryBonus +
    result.achievements.reduce((sum, achievement) => sum + achievement.xpReward, 0) : 0;
}

export default function PracticeSession({ playerId }: { playerId: string }) {
  const { slug } = useParams<{ slug: string }>();
  const storageKey = `poker-coach-session:v2:${playerId}:${slug}`;
  const [saved] = useState(() => readSession(storageKey));
  const { data: fresh, isLoading, error, refetch } = useQuestions(slug || '', QUESTIONS_PER_SESSION);
  const data = fresh && saved ? { ...fresh, questions: saved.questions } : fresh;
  const submitAnswer = useSubmitAnswer();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionState>(saved ?? { currentIndex: 0, answers: [], isComplete: false });
  const restored = saved?.answers[saved.currentIndex];
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(restored?.answer ?? saved?.pending ?? null);
  const [showResult, setShowResult] = useState(Boolean(restored?.result));
  const [currentResult, setCurrentResult] = useState<AnswerResult | null>(restored?.result ?? null);
  const [startTime, setStartTime] = useState(Date.now);
  const [showHint, setShowHint] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [failed, setFailed] = useState(Boolean(saved?.pending));
  const [canSave, setCanSave] = useState(true);
  const [attemptId] = useState(() => saved?.attemptId ?? crypto.randomUUID());
  const dialog = useRef<HTMLDialogElement>(null);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Keep feedback and the next action above the mobile navigation on short screens.
    if (currentResult || failed || showHint) feedback.current?.scrollIntoView({ block: 'nearest' });
  }, [currentResult, failed, showHint, isLoading]);

  useEffect(() => {
    if (showExitConfirm) dialog.current?.showModal();
  }, [showExitConfirm]);

  useEffect(() => {
    if (!data?.questions) return;
    try {
      if (session.isComplete) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify({
        ...session, questions: data.questions, attemptId, savedAt: Date.now(),
        pending: showResult ? undefined : selectedAnswer,
      }));
    } catch {
      setCanSave(false);
    }
  }, [storageKey, session, data?.questions, attemptId, showResult, selectedAnswer]);

  // Reset start time and hint when moving to next question
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    setStartTime(Date.now());
    setShowHint(false);
  }, [session.currentIndex, session.isComplete]);

  const currentQuestion = data?.questions[session.currentIndex];

  const handleSelectAnswer = useCallback((answer: string) => {
    if (showResult || isChecking) return;
    if (failed && selectedAnswer !== answer) return;
    setFailed(false);
    setSelectedAnswer(answer);

    // Auto-submit when an answer is selected
    if (!currentQuestion) return;

    const timeSpent = Math.round((Date.now() - startTime) / 1000);

    // Show checking state immediately
    setIsChecking(true);

    // Submit to backend - result appears as soon as backend responds
    submitAnswer.mutate({
      questionId: currentQuestion.id,
      attemptId: attemptId + "-" + session.currentIndex,
      answer,
      timeSpent,
    }, {
      onSuccess: (result) => {
        setCurrentResult(result);
        setShowResult(true);
        setIsChecking(false);
        setSession((prev) => ({
          ...prev,
          answers: [
            ...prev.answers,
            { questionId: currentQuestion.id, answer: answer, result },
          ],
        }));
      },
      onError: () => {
        setFailed(true);
        setIsChecking(false);
      },
    });
  }, [showResult, isChecking, currentQuestion, startTime, submitAnswer, failed, selectedAnswer, attemptId, session.currentIndex]);

  const handleNext = useCallback(() => {
    if (!showResult) return;
    if (session.currentIndex >= (data?.questions.length || 0) - 1) {
      setSession((prev) => ({ ...prev, isComplete: true }));
    } else {
      setSession((prev) => ({ ...prev, currentIndex: prev.currentIndex + 1 }));
      setSelectedAnswer(null);
      setShowResult(false);
      setCurrentResult(null);
      setIsChecking(false);
    }
  }, [showResult, session.currentIndex, data?.questions.length]);

  const handleSkip = useCallback(() => {
    if (showResult || isChecking) return;
    if (!currentQuestion) return;

    // Skips do not change the accuracy denominator.
    setSession((prev) => ({
      ...prev,
      answers: [
        ...prev.answers,
        { questionId: currentQuestion.id, answer: '', result: null, skipped: true },
      ],
    }));

    // Move to next question
    if (session.currentIndex >= (data?.questions.length || 0) - 1) {
      setSession((prev) => ({ ...prev, isComplete: true }));
    } else {
      setSession((prev) => ({ ...prev, currentIndex: prev.currentIndex + 1 }));
      setSelectedAnswer(null);
      setShowResult(false);
      setCurrentResult(null);
    }
  }, [showResult, isChecking, currentQuestion, session.currentIndex, data?.questions.length]);

  const toggleHint = useCallback(() => {
    if (!showResult && !isChecking) {
      setShowHint((prev) => !prev);
    }
  }, [showResult, isChecking]);

  const currentOptions = useMemo(() => currentQuestion ? choices(currentQuestion) : [], [currentQuestion]);

  // Keyboard shortcuts
  useHotkeys(
    useMemo(
      () => showExitConfirm || session.isComplete || failed ? [] : [
        // Next question (after answering)
        {
          key: 'ArrowRight',
          callback: handleNext,
          enabled: showResult,
        },
        {
          key: 'Enter',
          callback: handleNext,
          enabled: showResult,
        },
        {
          key: ' ', // Space
          callback: handleNext,
          enabled: showResult,
        },
        ...currentOptions.map((option, index) => ({
          key: String(index + 1),
          callback: () => handleSelectAnswer(option),
          enabled: !showResult && !isChecking,
        })),
        // Hint toggle
        {
          key: 'h',
          callback: toggleHint,
          enabled: !showResult && !isChecking,
        },
        // Skip question
        {
          key: 's',
          callback: handleSkip,
          enabled: !showResult && !isChecking,
        },
      ],
      [showExitConfirm, session.isComplete, failed, showResult, isChecking, currentOptions, handleNext, handleSelectAnswer, toggleHint, handleSkip]
    )
  );

  if (isLoading) return <Loading subject="your drill" />;
  if (error || !data) {
    const status = error instanceof ApiError && error.status;
    const unavailable = status === 403 || status === 404;
    return (
      <div className="mx-auto max-w-lg py-8 text-center">
        {unavailable ? <p role="alert">{status === 403 ? 'This module is locked. Earn XP in an open module to unlock it.' : 'We couldn’t find this module.'}</p>
          : <LoadError subject="your drill" retry={refetch} />}
        <Link to="/modules" className="btn-secondary mt-4">Back to Modules</Link>
      </div>
    );
  }

  if (session.isComplete) {
    return (
      <SessionSummary
        moduleName={data.moduleName}
        slug={slug || ''}
        answers={session.answers}
      />
    );
  }

  if (!currentQuestion) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">No questions available.</p>
        <Link to={`/modules/${slug}`} className="text-gold hover:text-gold-light mt-4 inline-block">
          Back to Module
        </Link>
      </div>
    );
  }

  // Calculate current session stats for exit confirmation
  const answeredCount = session.answers.filter(a => !a.skipped).length;
  const correctCount = session.answers.filter((a) => a.result?.isCorrect).length;
  const totalXpEarned = session.answers.reduce((sum, a) => sum + answerXp(a.result), 0);

  return (
    <div className="mx-auto max-w-2xl">
      {/* Save & Exit Confirmation Modal */}
      {showExitConfirm && (
        <dialog ref={dialog} aria-label="Save and exit" onClose={() => setShowExitConfirm(false)} className="rounded-2xl bg-transparent text-white backdrop:bg-black/70">
          <div className="card max-w-sm w-full">
            <h3 className="text-lg font-semibold text-white mb-2">Save & Exit?</h3>
            <p className="text-muted-foreground text-sm mb-4">
              {canSave ? 'Resume here within 24 hours on this browser.' : 'Browser storage is unavailable. Only submitted answers will be kept.'}
            </p>

            {answeredCount > 0 && (
              <div className="bg-background-tertiary rounded-lg p-3 mb-4">
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div>
                    <div className="text-white font-medium">{answeredCount}/{data.questions.length}</div>
                    <div className="text-muted-foreground text-xs">Answered</div>
                  </div>
                  <div>
                    <div className="text-green-400 font-medium">{correctCount}</div>
                    <div className="text-muted-foreground text-xs">Correct</div>
                  </div>
                  <div>
                    <div className="text-gold font-medium">+{totalXpEarned}</div>
                    <div className="text-muted-foreground text-xs">XP</div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-3 rounded-lg bg-background-tertiary text-muted-foreground hover:text-white transition-colors active:scale-[0.98]"
              >
                Continue
              </button>
              <button
                onClick={() => navigate('/modules')}
                className="flex-1 py-3 rounded-lg bg-gold text-black font-medium hover:bg-gold-light transition-colors active:scale-[0.98]"
              >
                Exit
              </button>
            </div>
          </div>
        </dialog>
      )}

      <header className="flex items-center justify-between gap-2 mb-2">
        <div>
          <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">Question {session.currentIndex + 1} of {data.questions.length}</p>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-white">{data.moduleName}</h1>
        </div>
        <button
          disabled={isChecking}
          onClick={() => setShowExitConfirm(true)}
          className="btn-ghost shrink-0 text-sm px-1.5"
        >
          <LogOut className="size-4" /> Save & Exit
        </button>
      </header>
      <div className="mb-5 flex gap-1" aria-hidden="true">
        {data.questions.map((question, i) => (
          <span key={question.id} className={cn(
            'flex-1 h-1 rounded-full',
            i === session.currentIndex && !showResult ? 'bg-gold' :
            session.answers[i]?.skipped ? 'bg-white/40' :
            session.answers[i]?.result?.isCorrect ? 'bg-emerald-400' :
            session.answers[i]?.result ? 'bg-rose-400' : 'bg-white/10'
          )} />
        ))}
      </div>
      <fieldset className="card felt-bg min-w-0 px-3 sm:p-6" disabled={failed || isChecking}>
        <LearningQuestion
          question={currentQuestion}
          selectedAnswer={selectedAnswer}
          onSelect={handleSelectAnswer}
          correctAnswer={currentResult?.correctAnswer}
          shortcuts
        />
      </fieldset>
      {currentResult && (
        <div ref={feedback} className="mt-4 scroll-mb-24 lg:scroll-mb-4">
          <div role="status" className="card">
            <div className="flex items-center gap-2">
              {currentResult.isCorrect ? <CheckCircle className="size-5 text-emerald-300" /> : <XCircle className="size-5 text-rose-300" />}
              <span className={cn('font-semibold', currentResult.isCorrect ? 'text-emerald-300' : 'text-rose-300')}>
                {currentResult.isCorrect ? 'Correct!' : 'Incorrect'}
              </span>
              {currentResult.xp.earned > 0 && <span className="ml-auto text-gold font-medium tabular-nums">+{currentResult.xp.earned} XP</span>}
            </div>
            <p className="mt-2 text-sm sm:text-base leading-relaxed">{currentResult.explanation}</p>
            {currentResult.xp.masteryBonus > 0 && (
              <p className="mt-3 text-gold">Module mastered · +{currentResult.xp.masteryBonus} XP</p>
            )}
            {currentResult.achievements.map(achievement => (
              <p key={achievement.name} className="mt-3 flex items-center gap-2 text-gold text-sm">
                <Trophy className="size-4 shrink-0" /> {achievement.name} · +{achievement.xpReward} XP
              </p>
            ))}
            {currentResult.levelUp && <p className="mt-3 text-gold text-sm">Level {currentResult.levelUp.newLevel} reached</p>}
          </div>
          <button onClick={handleNext} className="btn-primary w-full mt-3">
            {session.currentIndex === data.questions.length - 1 ? 'See Results' : 'Next Question'}
            <ArrowRight className="size-5" />
          </button>
        </div>
      )}
      {isChecking && <p role="status" className="text-center py-4 text-muted-foreground">Checking…</p>}
      {failed && selectedAnswer && (
        <div ref={feedback} role="alert" className="card mt-4 scroll-mb-24 lg:scroll-mb-4">
          <p>We couldn’t confirm your answer. Retry to check it without scoring twice.</p>
          <button className="btn-primary mt-3 w-full" onClick={() => handleSelectAnswer(selectedAnswer)}>Retry</button>
          <button className="btn-ghost mt-2 w-full" onClick={() => {
            try { localStorage.removeItem(storageKey); } catch { /* Storage disabled. */ }
            navigate(`/practice/${slug}`, { replace: true });
          }}>Start a fresh drill</button>
        </div>
      )}
      {!showResult && !isChecking && !failed && (
        <>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <button onClick={toggleHint} aria-expanded={showHint} className="btn-secondary px-1 text-sm sm:text-base">
              <Lightbulb className="size-4" />
              {showHint ? 'Hide Hint' : 'Show Hint'}
              <kbd aria-hidden="true" className="hidden sm:block text-xs text-muted-foreground">H</kbd>
            </button>
            <button onClick={handleSkip} className="btn-ghost px-1 text-sm sm:text-base">
              <SkipForward className="size-4" />
              Skip Question
              <kbd aria-hidden="true" className="hidden sm:block text-xs">S</kbd>
            </button>
          </div>
          {showHint && (
            <div ref={feedback} role="status" className="mt-4 scroll-mb-24 lg:scroll-mb-4 text-sm leading-relaxed border-l-2 border-gold pl-4">
              {getHintForQuestion(currentQuestion)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface SessionSummaryProps {
  moduleName: string;
  slug: string;
  answers: SessionState['answers'];
}

function SessionSummary({ moduleName, slug, answers }: SessionSummaryProps) {
  const navigate = useNavigate();
  const correct = answers.filter(a => a.result?.isCorrect).length;
  const skipped = answers.filter(a => a.skipped).length;
  const answered = answers.length - skipped;
  const xp = answers.reduce((sum, a) => sum + answerXp(a.result), 0);
  const status = [...answers].reverse().find(a => a.result)?.result?.moduleProgress.status;
  const completed = status === 'COMPLETED' || status === 'MASTERED';
  return (
    <section className="max-w-xl mx-auto text-center sm:pt-10">
      <p className="text-sm font-medium text-gold mb-2">{moduleName}</p>
      <h1 className="page-title">
        {status === 'MASTERED' ? 'Module Mastered!' : completed ? 'Module Completed!' : 'Session Complete!'}
      </h1>
      <div className="card my-6">
        <dl className="grid grid-cols-3 gap-1 mb-5">
          {[
            ['Correct', answered ? `${correct}/${answered}` : '—'],
            ['Accuracy', answered ? Math.round(correct / answered * 100) + '%' : '—'],
            ['XP earned', formatXp(xp)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-xl sm:text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <ResultStrip answers={answers.map(a => a.skipped ? 'skipped' : a.result?.isCorrect ? 'correct' : 'incorrect')} />
        <p className="mt-3 text-sm text-muted-foreground">{correct} correct · {answered - correct} incorrect · {skipped} skipped</p>
      </div>
      <p className="text-sm text-muted-foreground">
        {status === 'MASTERED' ? 'Your progress is saved. Try the next module or keep practicing.' :
          completed ? 'Aim for 80% accuracy across at least 20 answers to master this module.' :
          'Reach 70% accuracy across at least 10 answers to complete this module.'}
        {skipped > 0 && ' Skipped questions don’t affect your accuracy.'}
      </p>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button className={completed ? 'btn-secondary' : 'btn-primary'} onClick={() => navigate(`/practice/${slug}`, { replace: true })}>
          {completed ? 'Practice More' : 'Practice Again'}
        </button>
        <button className={completed ? 'btn-primary' : 'btn-secondary'} onClick={() => navigate('/modules')}>
          {completed ? 'Complete' : 'Back to Modules'}
        </button>
      </div>
    </section>
  );
}
