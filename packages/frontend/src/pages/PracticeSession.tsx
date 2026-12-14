import { useAuth } from '@clerk/clerk-react';
import { useRef, useState, useEffect, useCallback, memo, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import CheckCircle from 'lucide-react/dist/esm/icons/check-circle';
import XCircle from 'lucide-react/dist/esm/icons/x-circle';
import Zap from 'lucide-react/dist/esm/icons/zap';
import Trophy from 'lucide-react/dist/esm/icons/trophy';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Lightbulb from 'lucide-react/dist/esm/icons/lightbulb';
import SkipForward from 'lucide-react/dist/esm/icons/skip-forward';
import ThumbsUp from 'lucide-react/dist/esm/icons/thumbs-up';
import ThumbsDown from 'lucide-react/dist/esm/icons/thumbs-down';
import LogOut from 'lucide-react/dist/esm/icons/log-out';
import { useQuestions, useSubmitAnswer } from '@/hooks/useApi';
import { useHotkeys } from '@/hooks/useHotkeys';
import { cn, formatXp } from '@/lib/utils';
import type { Question, AnswerResult } from '@/lib/api';
import PlayingCard from '@/components/games/PlayingCard';
import TableView from '@/components/games/TableView';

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
      return "Positions clockwise: SB, BB, UTG, MP, CO, BTN. Button acts last post-flop = information advantage. Late position can play more hands.";
    case 'PLAY_FOLD':
    case 'PREFLOP':
    case 'HAND_CATEGORY':
      return "Premium hands: AA, KK, QQ, AK. In early position, play tight. On the button, you can play more hands due to position advantage.";
    case 'BET_INTENT':
    case 'BET_RESPONSE':
    case 'BET_SIZE':
      return "Three reasons to bet: Value (want calls from worse), Bluff (want better hands to fold), Protection (deny free cards to draws).";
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

export default function PracticeSession() {
  const { slug } = useParams<{ slug: string }>();
  const { userId } = useAuth();
  const storageKey = `poker-coach-session:v2:${userId}:${slug}`;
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
  }, [session.currentIndex]);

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

  // Get options for current question (for number key selection)
  const currentOptions = useMemo(() => {
    if (!currentQuestion) return [];
    const content = currentQuestion.content as Record<string, unknown>;
    if (currentQuestion.type === 'HAND_COMPARE') {
      return content.reversed ? ['hand2', 'hand1'] : ['hand1', 'hand2'];
    }
    if (currentQuestion.type === 'PLAY_FOLD') {
      return ['Play', 'Fold'];
    }
    if (currentQuestion.type === 'MULTIWAY_SHOWDOWN') {
      const players = content.players as Array<{ name: string }>;
      return players?.map(p => p.name) || [];
    }
    return (content.options as string[]) || [];
  }, [currentQuestion]);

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

  if (isLoading) {
    return <PracticeSessionSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="md:ml-64 p-8 text-center">
        <p className="text-red-400">Questions are taking a moment to load.</p>
        <button className="btn-primary m-4" onClick={() => refetch()}>Retry</button>
        <Link to={`/modules/${slug}`} className="text-gold hover:text-gold-light mt-4 inline-block">
          Back to Module
        </Link>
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
      <div className="md:ml-64 p-8 text-center">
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
    <div className="md:ml-64 pb-20 md:pb-6">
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

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <button
          disabled={isChecking}
          onClick={() => setShowExitConfirm(true)}
          className="inline-flex min-h-11 items-center gap-2 text-muted-foreground hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Save & Exit
        </button>
        <div className="text-sm text-muted-foreground">
          Question {session.currentIndex + 1} of {data.questions.length}
        </div>
      </div>

      {/* Progress bar */}
      <div className="progress-bar mb-6">
        <div
          className="progress-bar-fill"
          style={{
            width: `${((session.currentIndex + (showResult ? 1 : 0)) / data.questions.length) * 100}%`,
          }}
        />
      </div>

      {/* Question card */}
      <div className="card felt-bg mb-6">
        <fieldset className="min-w-0" disabled={failed || isChecking}>
        <QuestionDisplay
          question={currentQuestion}
          selectedAnswer={selectedAnswer}
          onSelect={handleSelectAnswer}
          showResult={showResult}
          correctAnswer={currentResult?.correctAnswer}
        />
        </fieldset>
      </div>

      {/* Result feedback */}
      {showResult && currentResult && (
        <div role="status" className="animate-slide-up mb-6">
          <div
            className={cn(
              'card border-2',
              currentResult.isCorrect
                ? 'border-green-500/50 bg-green-500/10'
                : 'border-red-500/50 bg-red-500/10'
            )}
          >
            <div className={cn('flex items-center gap-3 mb-3', currentResult.isCorrect && 'animate-scale-in')}>
              {currentResult.isCorrect ? (
                <CheckCircle className="w-6 h-6 text-green-400 animate-bounce-subtle" />
              ) : (
                <XCircle className="w-6 h-6 text-red-400" />
              )}
              <span
                className={cn(
                  'text-lg font-semibold',
                  currentResult.isCorrect ? 'text-green-400' : 'text-red-400'
                )}
              >
                {currentResult.isCorrect ? 'Correct!' : 'Incorrect'}
              </span>
              {currentResult.xp.earned > 0 && (
                <span className="xp-badge ml-auto animate-xp-pop">
                  +{currentResult.xp.earned} XP
                </span>
              )}
            </div>
            <p className="text-muted-foreground">{currentResult.explanation}</p>

            {currentResult.xp.masteryBonus > 0 && (
              <p className="text-gold mt-3">Module mastered · +{currentResult.xp.masteryBonus} XP</p>
            )}
            {/* Achievement notifications */}
            {currentResult.achievements.length > 0 && (
              <div className="mt-4 space-y-2">
                {currentResult.achievements.map((achievement, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-gold/20 border border-gold/30"
                  >
                    <Trophy className="w-5 h-5 text-gold" />
                    <span className="text-gold font-medium">
                      {achievement.iconEmoji} {achievement.name}
                    </span>
                    <span className="text-gold/70 text-sm">
                      +{achievement.xpReward} XP
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Level up notification */}
            {currentResult.levelUp && (
              <div className="mt-4 p-3 rounded-lg bg-gold/20 border border-gold/30 text-center">
                <Zap className="w-8 h-8 text-gold mx-auto mb-2" />
                <div className="text-gold font-bold text-lg">Level Up!</div>
                <div className="text-gold/70">
                  You reached level {currentResult.levelUp.newLevel}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Checking state */}
      {isChecking && (
        <div className="text-center py-4 text-muted-foreground">
          Checking...
        </div>
      )}

      {failed && selectedAnswer && (
        <div role="alert" className="card mb-4">
          <p>We couldn’t confirm your answer. Retry to check it without scoring twice.</p>
          <button className="btn-primary mt-3 w-full" onClick={() => handleSelectAnswer(selectedAnswer)}>Retry</button>
          <button className="btn-ghost mt-2 w-full" onClick={() => {
            try { localStorage.removeItem(storageKey); } catch { /* Storage disabled. */ }
            navigate(`/practice/${slug}`, { replace: true });
          }}>Start a fresh drill</button>
        </div>
      )}
      {!showResult && !isChecking && !failed && (
        <div className="flex gap-3 mb-4">
          <button
            onClick={toggleHint}
            className={cn(
              "flex-1 py-3 rounded-lg border-2 transition-all flex items-center justify-center gap-2",
              showHint
                ? "border-yellow-500/50 bg-yellow-500/10 text-yellow-400"
                : "border-border hover:border-border-light text-muted-foreground hover:text-white"
            )}
          >
            <Lightbulb className="w-4 h-4" />
            {showHint ? 'Hide Hint' : 'Show Hint'}
            <kbd className="hidden sm:inline-block ml-1 px-1.5 py-0.5 text-xs bg-background-tertiary rounded">H</kbd>
          </button>
          <button
            onClick={handleSkip}
            className="flex-1 py-3 rounded-lg border-2 border-border hover:border-border-light text-muted-foreground hover:text-white transition-all flex items-center justify-center gap-2"
          >
            <SkipForward className="w-4 h-4" />
            Skip Question
            <kbd className="hidden sm:inline-block ml-1 px-1.5 py-0.5 text-xs bg-background-tertiary rounded">S</kbd>
          </button>
        </div>
      )}

      {/* Hint display */}
      {showHint && !showResult && currentQuestion && (
        <div className="card border-yellow-500/30 bg-yellow-500/5 mb-4">
          <div className="flex items-start gap-2">
            <Lightbulb className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
            <p className="text-yellow-200/80 text-sm">
              {getHintForQuestion(currentQuestion)}
            </p>
          </div>
        </div>
      )}

      {showResult && (
        <button onClick={handleNext} className="btn-primary w-full py-4 text-lg group">
          {session.currentIndex >= data.questions.length - 1 ? (
            <>
              See Results
              <kbd className="hidden sm:inline-block ml-2 px-1.5 py-0.5 text-xs bg-black/20 rounded group-hover:bg-black/30">Enter</kbd>
            </>
          ) : (
            <>
              Next Question
              <ArrowRight className="w-5 h-5 ml-2" />
              <kbd className="hidden sm:inline-block ml-2 px-1.5 py-0.5 text-xs bg-black/20 rounded group-hover:bg-black/30">→</kbd>
            </>
          )}
        </button>
      )}
    </div>
  );
}

interface QuestionDisplayProps {
  question: Question;
  selectedAnswer: string | null;
  onSelect: (answer: string) => void;
  showResult: boolean;
  correctAnswer?: string;
}

const QuestionDisplay = memo(function QuestionDisplay({
  question,
  selectedAnswer,
  onSelect,
  showResult,
  correctAnswer,
}: QuestionDisplayProps) {
  const content = question.content as Record<string, unknown>;

  // Multi-way showdown questions (TableView)
  if (question.type === 'MULTIWAY_SHOWDOWN' || question.type === 'SPLIT_POT') {
    const board = content.board as string[];
    const players = content.players as Array<{ seat: number; name: string; cards: string[] }>;

    return (
      <div>
        <h2 className="text-lg font-semibold text-white mb-6 text-center">
          {content.question as string}
        </h2>

        {question.type === 'SPLIT_POT' && content.options ? (
          // Split pot uses options for answer selection
          <>
            <TableView
              board={board}
              players={players}
              disabled={true}
              className="mb-6"
            />
            <div className="space-y-3">
              {(content.options as string[]).map((option, index) => (
                <button
                  key={option}
                  onClick={() => onSelect(option)}
                  disabled={showResult}
                  className={cn(
                    'w-full p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                    selectedAnswer === option
                      ? 'border-gold bg-gold/10'
                      : 'border-border hover:border-border-light',
                    showResult && correctAnswer === option && 'border-green-500 bg-green-500/10',
                    showResult && selectedAnswer === option && correctAnswer !== option && 'border-red-500 bg-red-500/10'
                  )}
                >
                  {!showResult && (
                    <kbd className="hidden sm:flex items-center justify-center w-6 h-6 text-xs bg-background-tertiary rounded text-muted-foreground flex-shrink-0">
                      {index + 1}
                    </kbd>
                  )}
                  <span className="text-white">{option}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          // Multi-way showdown - click on player to select winner
          <TableView
            board={board}
            players={players}
            selectedPlayer={selectedAnswer || undefined}
            onSelectPlayer={onSelect}
            disabled={showResult}
            showResult={showResult}
            correctAnswer={correctAnswer}
          />
        )}
      </div>
    );
  }

  // Play/Fold questions (binary buttons)
  if (question.type === 'PLAY_FOLD') {
    const hand = content.hand as string[];
    const position = content.position as string;

    return (
      <div>
        <h2 className="text-lg font-semibold text-white mb-4 text-center">
          {content.question as string}
        </h2>

        {/* Position indicator */}
        <div className="text-center text-sm text-muted-foreground mb-4">
          Position: <span className="text-gold">{position}</span>
        </div>

        {/* Show the hand */}
        <div className="flex justify-center gap-2 mb-8">
          {hand.map((card, i) => (
            <PlayingCard key={i} card={card} size="lg" />
          ))}
        </div>

        {/* Play / Fold buttons */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => onSelect('Fold')}
            disabled={showResult}
            className={cn(
              'p-6 rounded-xl border-2 transition-all flex flex-col items-center gap-2',
              selectedAnswer === 'Fold'
                ? 'border-red-500 bg-red-500/20'
                : 'border-border hover:border-red-500/50 hover:bg-red-500/10',
              showResult && correctAnswer === 'Fold' && 'border-green-500 bg-green-500/10',
              showResult && selectedAnswer === 'Fold' && correctAnswer !== 'Fold' && 'border-red-500 bg-red-500/10'
            )}
          >
            <ThumbsDown className={cn(
              'w-8 h-8',
              selectedAnswer === 'Fold' ? 'text-red-400' : 'text-muted-foreground'
            )} />
            <span className={cn(
              'text-lg font-semibold',
              selectedAnswer === 'Fold' ? 'text-red-400' : 'text-white'
            )}>Fold</span>
            {!showResult && (
              <kbd className="px-2 py-1 text-xs bg-background-tertiary rounded text-muted-foreground">2</kbd>
            )}
          </button>

          <button
            onClick={() => onSelect('Play')}
            disabled={showResult}
            className={cn(
              'p-6 rounded-xl border-2 transition-all flex flex-col items-center gap-2',
              selectedAnswer === 'Play'
                ? 'border-green-500 bg-green-500/20'
                : 'border-border hover:border-green-500/50 hover:bg-green-500/10',
              showResult && correctAnswer === 'Play' && 'border-green-500 bg-green-500/10',
              showResult && selectedAnswer === 'Play' && correctAnswer !== 'Play' && 'border-red-500 bg-red-500/10'
            )}
          >
            <ThumbsUp className={cn(
              'w-8 h-8',
              selectedAnswer === 'Play' ? 'text-green-400' : 'text-muted-foreground'
            )} />
            <span className={cn(
              'text-lg font-semibold',
              selectedAnswer === 'Play' ? 'text-green-400' : 'text-white'
            )}>Play</span>
            {!showResult && (
              <kbd className="px-2 py-1 text-xs bg-background-tertiary rounded text-muted-foreground">1</kbd>
            )}
          </button>
        </div>
      </div>
    );
  }

  // Hand comparison questions
  if (question.type === 'HAND_COMPARE') {
    const hand1 = content.hand1 as { cards: string[]; name: string };
    const hand2 = content.hand2 as { cards: string[]; name: string };

    return (
      <div>
        <h2 className="text-lg font-semibold text-white mb-6 text-center">
          {content.question as string}
        </h2>
        <div className="grid lg:grid-cols-2 gap-4">
          {[
            { hand: hand1, value: 'hand1', num: 1 },
            { hand: hand2, value: 'hand2', num: 2 },
          ].sort((a, b) => content.reversed ? b.num - a.num : a.num - b.num).map(({ hand, value }, index) => (
            <button
              key={value}
              onClick={() => onSelect(value)}
              disabled={showResult}
              className={cn(
                'p-2 sm:p-4 rounded-xl border-2 transition-all relative',
                selectedAnswer === value
                  ? 'border-gold bg-gold/10'
                  : 'border-border hover:border-border-light',
                showResult &&
                  correctAnswer === value &&
                  'border-green-500 bg-green-500/10',
                showResult &&
                  selectedAnswer === value &&
                  correctAnswer !== value &&
                  'border-red-500 bg-red-500/10'
              )}
            >
              {!showResult && (
                <kbd className="hidden sm:flex absolute top-2 left-2 items-center justify-center w-6 h-6 text-xs bg-background-tertiary rounded text-muted-foreground">
                  {index + 1}
                </kbd>
              )}
              <div className="text-sm text-muted-foreground mb-2">
                {showResult ? hand.name : `Hand ${index + 1}`}
              </div>
              <div className="flex justify-center gap-1">
                {hand.cards.map((card, i) => (
                  <PlayingCard key={i} card={card} size="sm" />
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Multiple choice questions (default)
  const options = content.options as string[];
  const questionText = content.question as string;

  // Extract hand cards if present (for various question types)
  const handCards = content.hand
    ? (Array.isArray(content.hand) ? content.hand : (content.hand as { cards: string[] }).cards) as string[]
    : null;

  // Extract board cards if present (for HAND_STRENGTH, BOARD_TEXTURE, etc.)
  const boardCards = content.board as string[] | undefined;

  return (
    <div>
      <h2 className="text-lg font-semibold text-white mb-6">{questionText}</h2>

      {/* Show situation/scenario context if present */}
      {typeof content.situation === 'string' && (
        <div className="bg-background-tertiary p-4 rounded-lg mb-6 text-muted-foreground">
          {content.situation}
        </div>
      )}

      {/* Show setup context if present (for SCENARIO type) */}
      {typeof content.setup === 'string' && (
        <div className="bg-background-tertiary p-4 rounded-lg mb-6 text-muted-foreground">
          {content.setup}
        </div>
      )}

      {/* Show betting line if present (for STORY_CONSISTENT type) */}
      {typeof content.line === 'string' && (
        <div className="bg-background-tertiary p-4 rounded-lg mb-6 text-muted-foreground italic">
          "{content.line}"
        </div>
      )}

      {/* Show hand if present */}
      {handCards && handCards.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1 mb-4">
          {handCards.map((card, i) => (
            <PlayingCard key={i} card={card} size="sm" />
          ))}
        </div>
      )}

      {/* Show board if present */}
      {boardCards && boardCards.length > 0 && (
        <div className="mb-6">
          <div className="text-xs text-muted-foreground text-center mb-2">Board</div>
          <div className="flex justify-center gap-1">
            {boardCards.map((card, i) => (
              <PlayingCard key={i} card={card} size="sm" />
            ))}
          </div>
        </div>
      )}

      {/* Options */}
      <div className="space-y-3">
        {options?.map((option, index) => (
          <button
            key={option}
            onClick={() => onSelect(option)}
            disabled={showResult}
            className={cn(
              'w-full p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3',
              selectedAnswer === option
                ? 'border-gold bg-gold/10'
                : 'border-border hover:border-border-light',
              showResult &&
                correctAnswer === option &&
                'border-green-500 bg-green-500/10',
              showResult &&
                selectedAnswer === option &&
                correctAnswer !== option &&
                'border-red-500 bg-red-500/10'
            )}
          >
            {!showResult && (
              <kbd className="hidden sm:flex items-center justify-center w-6 h-6 text-xs bg-background-tertiary rounded text-muted-foreground flex-shrink-0">
                {index + 1}
              </kbd>
            )}
            <span className="text-white">{option}</span>
          </button>
        ))}
      </div>
    </div>
  );
});

interface SessionSummaryProps {
  moduleName: string;
  slug: string;
  answers: Array<{ questionId: string; answer: string; result: AnswerResult | null; skipped?: boolean }>;
}

function SessionSummary({ moduleName, slug, answers }: SessionSummaryProps) {
  const navigate = useNavigate();

  const totalCorrect = answers.filter((a) => a.result?.isCorrect).length;
  const totalSkipped = answers.filter((a) => a.skipped).length;
  const totalAnswered = answers.length - totalSkipped;
  const totalXp = answers.reduce((sum, a) => sum + answerXp(a.result), 0);
  const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  const status = [...answers].reverse().find(a => a.result)?.result?.moduleProgress.status;
  const isModuleCompleted = status === 'COMPLETED' || status === 'MASTERED';

  return (
    <div className="md:ml-64 pb-20 md:pb-6">
      <div className="card felt-bg text-center mb-6">
        {isModuleCompleted ? (
          <>
            <div className="text-5xl mb-3">🎉</div>
            <h1 className="text-2xl font-bold text-white mb-2">{status === 'MASTERED' ? 'Module Mastered!' : 'Module Completed!'}</h1>
            <p className="text-green-400">{moduleName}</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-white mb-2">Session Complete!</h1>
            <p className="text-muted-foreground">{moduleName}</p>
          </>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-6 [&>.card]:px-1 [&_.text-3xl]:text-xl">
        <div className="card text-center">
          <div className="text-3xl font-bold text-green-400">{totalCorrect}/{totalAnswered || answers.length}</div>
          <div className="text-sm text-muted-foreground">Correct</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-bold text-gold">{formatXp(totalXp)}</div>
          <div className="text-sm text-muted-foreground">XP Earned</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-bold text-blue-400">{totalAnswered ? accuracy + '%' : '—'}</div>
          <div className="text-sm text-muted-foreground">Accuracy</div>
        </div>
      </div>

      {totalSkipped > 0 && (
        <div className="card mb-4 text-center">
          <span className="text-yellow-400">{totalSkipped} question{totalSkipped > 1 ? 's' : ''} skipped</span>
        </div>
      )}

      {/* Answer breakdown */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold text-white mb-4">Results</h2>
        <div className="flex gap-1">
          {answers.map((answer, i) => (
            <div
              key={i}
              className={cn(
                'flex-1 h-2 rounded-full',
                answer.skipped
                  ? 'bg-yellow-500'
                  : answer.result?.isCorrect
                  ? 'bg-green-500'
                  : 'bg-red-500'
              )}
            />
          ))}
        </div>
        <div className="flex gap-4 mt-3 text-xs text-muted-foreground justify-center">
          <span className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-full bg-green-500" /> Correct
          </span>
          <span className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-full bg-red-500" /> Incorrect
          </span>
          {totalSkipped > 0 && (
            <span className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-yellow-500" /> Skipped
            </span>
          )}
        </div>
      </div>

      {isModuleCompleted ? (
        <>
          {/* Completion message */}
          <div className="card border-green-500/30 bg-green-500/10 mb-6 text-center">
            <CheckCircle className="w-8 h-8 text-green-400 mx-auto mb-2" />
            <p className="text-green-400 font-medium">
              You've achieved {accuracy}% accuracy!
            </p>
            <p className="text-muted-foreground text-sm mt-1">
              Your progress is saved.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => navigate(`/practice/${slug}`, { replace: true })}
              className="btn-secondary py-4"
            >
              Practice More
            </button>
            <button
              onClick={() => navigate('/modules')}
              className="btn-primary py-4 flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-5 h-5" />
              Complete
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Encouragement message */}
          <div className="card border-yellow-500/30 bg-yellow-500/10 mb-6 text-center">
            <p className="text-yellow-400 font-medium">
              Complete with 70% accuracy over at least 10 answered questions
            </p>
            <p className="text-muted-foreground text-sm mt-1">
              Skipped questions don’t affect your accuracy.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => navigate(`/practice/${slug}`, { replace: true })}
              className="btn-primary py-4"
            >
              Practice Again
            </button>
            <button
              onClick={() => navigate('/modules')}
              className="btn-secondary py-4"
            >
              Back to Modules
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function PracticeSessionSkeleton() {
  return (
    <div className="md:ml-64 pb-20 md:pb-6 animate-pulse">
      <div className="flex justify-between mb-6">
        <div className="h-6 w-32 bg-background-secondary rounded" />
        <div className="h-6 w-24 bg-background-secondary rounded" />
      </div>
      <div className="h-2 bg-background-secondary rounded mb-6" />
      <div className="card felt-bg h-64 mb-6" />
      <div className="h-14 bg-gold/50 rounded-lg" />
    </div>
  );
}
