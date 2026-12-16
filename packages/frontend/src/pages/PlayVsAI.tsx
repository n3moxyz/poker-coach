import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { useGameStore, BLIND_SCHEDULE } from '@/stores/gameStore';
import { useCompleteHand } from '@/hooks/useGame';
import GameSetup from '@/components/game/GameSetup';
import GameTable from '@/components/game/GameTable';
import ActionBar from '@/components/game/ActionBar';
import CoachingPanel from '@/components/game/CoachingPanel';
import HandSummary from '@/components/game/HandSummary';
import RebuyModal from '@/components/game/RebuyModal';
import TournamentResults from '@/components/game/TournamentResults';
import { letterGrade } from '@/lib/coaching';
import { minimumRaiseTo } from '@/lib/tableRules';
import { evaluateHand } from '@/lib/poker';
import { isSoundEnabled, toggleSound } from '@/lib/sounds';
import Volume2 from 'lucide-react/dist/esm/icons/volume-2';
import VolumeX from 'lucide-react/dist/esm/icons/volume-x';
import LogOut from 'lucide-react/dist/esm/icons/log-out';
import ClipboardList from 'lucide-react/dist/esm/icons/clipboard-list';
import { cn } from '@/lib/utils';

export default function PlayVsAI() {
  // Game state
  const phase = useGameStore(s => s.phase);
  const config = useGameStore(s => s.config);
  const players = useGameStore(s => s.players);
  const communityCards = useGameStore(s => s.communityCards);
  const pot = useGameStore(s => s.pot);
  const currentBet = useGameStore(s => s.currentBet);
  const dealerIndex = useGameStore(s => s.dealerIndex);
  const activePlayerIndex = useGameStore(s => s.activePlayerIndex);
  const isProcessingAI = useGameStore(s => s.isProcessingAI);

  // Feedback & history
  const feedbacks = useGameStore(s => s.feedbacks);
  const handActions = useGameStore(s => s.handActions);
  const handHistory = useGameStore(s => s.handHistory);

  // Session stats
  const totalHandsPlayed = useGameStore(s => s.totalHandsPlayed);
  const sessionXpEarned = useGameStore(s => s.sessionXpEarned);
  const rebuyCount = useGameStore(s => s.rebuyCount);

  // Tournament state
  const currentBlindLevel = useGameStore(s => s.currentBlindLevel);
  const handsAtCurrentLevel = useGameStore(s => s.handsAtCurrentLevel);
  const eliminatedPlayers = useGameStore(s => s.eliminatedPlayers);
  const tournamentFinished = useGameStore(s => s.tournamentFinished);
  const tournamentPlacement = useGameStore(s => s.tournamentPlacement);

  // Cash game
  const needsRebuy = useGameStore(s => s.needsRebuy);

  // Actions (stable references — don't cause re-renders)
  const updateConfig = useGameStore(s => s.updateConfig);
  const startGame = useGameStore(s => s.startGame);
  const playerFold = useGameStore(s => s.playerFold);
  const playerFoldAndSkip = useGameStore(s => s.playerFoldAndSkip);
  const playerCheck = useGameStore(s => s.playerCheck);
  const playerCall = useGameStore(s => s.playerCall);
  const playerRaise = useGameStore(s => s.playerRaise);
  const playerAllIn = useGameStore(s => s.playerAllIn);
  const newHand = useGameStore(s => s.newHand);
  const resetGame = useGameStore(s => s.resetGame);
  const addSessionXp = useGameStore(s => s.addSessionXp);
  const doRebuy = useGameStore(s => s.doRebuy);

  const { isSignedIn } = useAuth();
  const [soundOn, setSoundOn] = useState(isSoundEnabled);
  const lastXpEarned = handHistory[handHistory.length - 1]?.savedXp;
  const [showCompactResult, setShowCompactResult] = useState(false);
  const [foldChoice, setFoldChoice] = useState<'pending' | null>(null);
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeHand = useCompleteHand();
  const xpSubmittedRef = useRef<string | null>(null);

  useEffect(() => {
    if (phase === 'showdown' || phase === 'setup' || phase === 'preflop') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [phase, totalHandsPlayed]);

  // Reset fold choice on phase change
  useEffect(() => {
    setFoldChoice(null);
  }, [phase]);

  const recordXp = ({ xpEarned, achievements }: { xpEarned: number; achievements: { xpReward: number }[] }) => {
    const handId = handHistory[handHistory.length - 1]?.id;
    if (handId) addSessionXp(handId, xpEarned, achievements.reduce((sum, award) => sum + award.xpReward, 0));
  };

  // Submit hand for XP when showdown is reached
  useEffect(() => {
    if (phase !== 'showdown') {
      xpSubmittedRef.current = null;
      completeHand.reset();
      return;
    }

    const lastHand = handHistory[handHistory.length - 1];
    if (!lastHand || lastHand.savedXp !== undefined || xpSubmittedRef.current === lastHand.id) return;
    xpSubmittedRef.current = lastHand.id;

    const humanPlayer = lastHand.players.find((p) => p.id === 'human');
    // Convert coaching grade (Good/Okay/Mistake) → letter grade (A/B/C/D/F) for backend
    const score = lastHand.grade.score;
    completeHand.mutate(
      {
        playerCount: lastHand.players.length,
        difficulty: config.difficulty.toUpperCase(),
        smallBlind: config.smallBlind,
        bigBlind: config.bigBlind,
        handHistory: lastHand,
        result: lastHand.actions.some(a => a.playerId === 'human' && a.action === 'fold')
          ? 'FOLDED' : lastHand.winners.includes('You')
            ? lastHand.winners.length > 1 ? 'SPLIT' : 'WON'
            : 'LOST',
        chipsDelta: humanPlayer?.chipDelta || 0,
        overallGrade: letterGrade(score),
      },
      { onSuccess: recordXp }
    );
  }, [phase, handHistory]);

  // Handle auto-advance when review is off
  useEffect(() => {
    if (phase !== 'showdown' || lastXpEarned == null || config.showHandReview || completeHand.isError || completeHand.isPending || tournamentFinished || needsRebuy) {
      if (autoAdvanceTimer.current) {
        clearTimeout(autoAdvanceTimer.current);
        autoAdvanceTimer.current = null;
      }
      setShowCompactResult(false);
      return;
    }

    setShowCompactResult(true);
    autoAdvanceTimer.current = setTimeout(() => {
      advanceToNextHand();
      setShowCompactResult(false);
    }, 3000);

    return () => {
      if (autoAdvanceTimer.current) {
        clearTimeout(autoAdvanceTimer.current);
      }
    };
  }, [phase, lastXpEarned, config.showHandReview, completeHand.isError, completeHand.isPending, tournamentFinished, needsRebuy]);

  function advanceToNextHand() {
    if (autoAdvanceTimer.current) {
      clearTimeout(autoAdvanceTimer.current);
      autoAdvanceTimer.current = null;
    }
    newHand();
  }

  function handleToggleReview() {
    updateConfig({ showHandReview: !config.showHandReview });
  }

  // Build session context string
  const getSessionContext = useCallback((): string => {
    const handNum = `Hand #${totalHandsPlayed}`;
    if (config.gameMode === 'hand-by-hand') return handNum;

    if (config.gameMode === 'cash-game') {
      const humanPlayer = players.find((p) => p.isHuman);
      const sessionPL = humanPlayer
        ? humanPlayer.chips - (1 + rebuyCount) * config.startingChips
        : 0;
      const plStr = sessionPL >= 0 ? `+$${sessionPL}` : `-$${Math.abs(sessionPL)}`;
      return `${handNum} | Session P/L: ${plStr}${rebuyCount > 0 ? ` | Rebuys: ${rebuyCount}` : ''}`;
    }

    // Tournament
    const level = currentBlindLevel + 1;
    const blindInfo = BLIND_SCHEDULE[Math.min(currentBlindLevel, BLIND_SCHEDULE.length - 1)];
    const remaining = players.filter((p) => p.chips > 0).length;
    return `${handNum} | Level ${level} ($${blindInfo.smallBlind}/$${blindInfo.bigBlind}) | ${remaining} player${remaining === 1 ? '' : 's'} left`;
  }, [totalHandsPlayed, config.gameMode, config.startingChips, players, rebuyCount, currentBlindLevel]);

  // Average grade across all hands this session
  function getAverageGrade(): string {
    if (handHistory.length === 0) return '-';
    const total = handHistory.reduce((sum, h) => sum + h.grade.score, 0);
    return letterGrade(total / handHistory.length);
  }

  if (phase === 'setup') {
    return (
      <div>
        <GameSetup
          config={config}
          onUpdateConfig={updateConfig}
          onStart={startGame}
        />
      </div>
    );
  }

  if (phase === 'summary') {
    return (
      <div className="max-w-lg mx-auto card text-center space-y-4">
        <h1 className="font-display text-2xl">Session complete</h1>
        <p>All chips played. Rebuys are off for this table.</p>
        <p>{getSessionContext()} · +{sessionXpEarned} XP</p>
        <button className="btn-primary w-full" onClick={resetGame}>Back to Menu</button>
      </div>
    );
  }

  // Tournament finished
  if (tournamentFinished && tournamentPlacement !== null) {
    return (
      <div>
        <TournamentResults
          placement={tournamentPlacement}
          tied={(() => {
            const stacks = handHistory[handHistory.length - 1]?.startingChips;
            return !!stacks && tournamentPlacement > 1 && players.some(p => !p.isHuman && !p.chips && stacks[p.id] === stacks.human);
          })()}
          totalPlayers={config.playerCount}
          totalHandsPlayed={totalHandsPlayed}
          blindLevelReached={currentBlindLevel}
          averageGrade={getAverageGrade()}
          sessionXpEarned={sessionXpEarned}
          eliminatedPlayers={eliminatedPlayers}
          onNewTournament={() => {
            resetGame();
            // Pre-select tournament mode
            updateConfig({ gameMode: 'tournament' });
          }}
          onBackToMenu={resetGame}
        />
      </div>
    );
  }

  // Rebuy modal (cash game)
  if (needsRebuy) {
    return (
      <div>
        <RebuyModal
          startingChips={config.startingChips}
          rebuyCount={rebuyCount}
          totalHandsPlayed={totalHandsPlayed}
          sessionXpEarned={sessionXpEarned}
          onRebuy={doRebuy}
          onCashOut={resetGame}
        />
      </div>
    );
  }

  if (phase === 'showdown') {
    const lastHand = handHistory[handHistory.length - 1];

    const busted = players.some(p => p.isHuman && !p.chips);
    const finished = config.gameMode === 'tournament' && (busted || players.filter(p => p.chips > 0).length <= 1);
    const nextLabel = finished ? 'See results' : config.gameMode === 'cash-game' && busted
      ? (config.rebuyEnabled ? 'Rebuy options' : 'End session') : 'Play Again';

    // Compact result strip (review OFF)
    if (showCompactResult && lastHand) {
      const humanPlayer = lastHand.players.find((p) => p.id === 'human');
      const won = lastHand.winners.includes('You');
      const folded = lastHand.actions.some(a => a.playerId === 'human' && a.action === 'fold');
      const chipDelta = humanPlayer?.chipDelta || 0;

      return (
        <div className="max-w-3xl mx-auto space-y-4">
          <button
            onClick={() => {
              setShowCompactResult(false);
              advanceToNextHand();
            }}
            className="w-full card py-4 flex flex-wrap items-center justify-center gap-3 hover:border-gold/30 transition-colors cursor-pointer"
          >
            <span className={cn(
              'text-sm font-bold px-2 py-0.5 rounded',
              lastHand.grade.grade === 'Good' ? 'bg-green-500/20 text-green-400' :
              lastHand.grade.grade === 'Okay' ? 'bg-yellow-500/20 text-yellow-400' :
              'bg-red-500/20 text-red-400'
            )}>
              {lastHand.grade.score}/100
            </span>
            <span className={cn('font-semibold', won ? 'text-gold' : 'text-red-400')}>
              {folded ? 'Folded' : won ? (lastHand.winners.length > 1 ? 'Shared pot' : 'Won') : 'Lost'}
            </span>
            <span className={cn('text-sm', chipDelta >= 0 ? 'text-green-400' : 'text-red-400')}>
              {chipDelta >= 0 ? '+' : ''}{chipDelta} chips
            </span>
            {lastXpEarned != null && lastXpEarned > 0 && (
              <span className="text-xs font-bold text-gold bg-gold/15 px-2 py-0.5 rounded-full border border-gold/30">
                +{lastXpEarned} XP
              </span>
            )}
            <span className="text-xs text-muted-foreground ml-2">{nextLabel === 'Play Again' ? 'Next hand' : nextLabel} in 3s</span>
          </button>
        </div>
      );
    }

    // Full hand summary (review ON)
    if (lastHand) {
      return (
        <div>
          {completeHand.isError && (
            <div role="alert" className="card mb-3 text-center">
              <p>We couldn’t confirm this hand.</p>
              <button className="btn-secondary mt-3" onClick={() => {
                if (completeHand.variables) completeHand.mutate(completeHand.variables, { onSuccess: recordXp });
              }}>Retry save</button>
            </div>
          )}
          <HandSummary
            key={lastHand.id}
            nextLabel={nextLabel}
            saving={completeHand.isPending}
            saveFailed={completeHand.isError}
            record={lastHand}
            xpEarned={lastXpEarned}
            sessionContext={getSessionContext()}
            onPlayAgain={advanceToNextHand}
            onBackToMenu={() => {
              if (!completeHand.isError || window.confirm('Leave without confirming this hand? You can check History before playing again.')) resetGame();
            }}
            isSignedIn={!!isSignedIn}
          />
        </div>
      );
    }
  }

  // Game is active (preflop/flop/turn/river)
  const humanPlayer = players.find((p) => p.isHuman);
  const isHumanTurn = humanPlayer && players[activePlayerIndex]?.isHuman && !isProcessingAI;
  const toCall = humanPlayer ? Math.min(humanPlayer.chips, currentBet - humanPlayer.currentBet) : 0;
  const canCheck = isHumanTurn && toCall === 0;
  const canCall = isHumanTurn && toCall > 0;
  const maxRaise = humanPlayer ? humanPlayer.currentBet + humanPlayer.chips : 0;
  const minRaise = Math.min(maxRaise, minimumRaiseTo(handActions, phase, config.bigBlind));
  const canRaise = isHumanTurn && humanPlayer && humanPlayer.chips > toCall &&
    players.some(p => !p.isHuman && !p.hasFolded && !p.isAllIn);

  // Evaluate human hand for display
  const humanHandName = getHumanHandName(humanPlayer, communityCards);

  // Build tournament info for GameTable
  const tournamentInfo = config.gameMode === 'tournament' ? {
    blindLevel: currentBlindLevel,
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    ante: BLIND_SCHEDULE[Math.min(currentBlindLevel, BLIND_SCHEDULE.length - 1)]?.ante || 0,
    handsUntilNextLevel: currentBlindLevel === config.blindSchedule.length - 1 ? -1 : config.handsPerLevel - handsAtCurrentLevel,
    playersRemaining: players.length,
  } : undefined;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Phase indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <PhaseIndicator phase={phase} />
          {humanHandName && (
            <span className="text-sm text-gold">{humanHandName}</span>
          )}
        </div>
        <div className="flex items-center flex-wrap gap-x-1 sm:gap-x-2 text-sm text-muted-foreground">
          <span>Hand #{totalHandsPlayed}</span>
          {isProcessingAI && (
            <span className="animate-pulse text-yellow-400">AI thinking...</span>
          )}
          <button
            onClick={handleToggleReview}
            className={cn(
              'min-w-11 min-h-11 inline-grid place-items-center rounded hover:bg-white/10 transition-colors',
              config.showHandReview ? 'text-gold' : 'text-slate-400'
            )}
            aria-pressed={config.showHandReview}
            aria-label="Hand review"
            title={config.showHandReview ? 'Hand review ON' : 'Hand review OFF'}
          >
            <ClipboardList className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSoundOn(toggleSound())}
            className="min-w-11 min-h-11 inline-grid place-items-center rounded hover:bg-white/10 transition-colors"
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Mute sounds' : 'Enable sounds'}
            title={soundOn ? 'Mute sounds' : 'Enable sounds'}
          >
            {soundOn
              ? <Volume2 className="w-4 h-4 text-gray-400" />
              : <VolumeX className="w-4 h-4 text-slate-400" />
            }
          </button>
          <button
            onClick={() => { if (window.confirm('Leave this table? The current hand will be discarded.')) resetGame(); }}
            className="min-w-11 min-h-11 inline-grid place-items-center rounded hover:bg-red-500/20 transition-colors"
            aria-label="Exit to setup" title="Exit to setup"
          >
            <LogOut className="w-4 h-4 text-red-400" />
          </button>
        </div>
      </div>

      {/* Game Table */}
      <GameTable
        players={players}
        communityCards={communityCards}
        pot={pot}
        dealerIndex={dealerIndex}
        activePlayerIndex={activePlayerIndex}
        phase={phase}
        handActions={handActions}
        tournamentInfo={tournamentInfo}
      />


      {/* Action Bar */}
      {isHumanTurn && humanPlayer && !foldChoice && (
        <ActionBar
          canCheck={!!canCheck}
          canCall={!!canCall}
          canRaise={!!canRaise}
          callAmount={toCall}
          minRaise={minRaise}
          maxRaise={maxRaise}
          currentBet={currentBet}
          pot={pot}
          disabled={!isHumanTurn}
          onFold={() => setFoldChoice('pending')}
          onCheck={playerCheck}
          onCall={playerCall}
          onRaise={playerRaise}
          onAllIn={playerAllIn}
        />
      )}

      {/* Fold choice prompt */}
      {foldChoice === 'pending' && (
        <div className="flex flex-wrap items-center justify-center gap-2 py-2">
          <span className="text-sm text-muted-foreground">Fold this hand?</span>
          <button
            onClick={() => {
              setFoldChoice(null);
              playerFold();
            }}
            className="btn-secondary px-4 py-2 text-sm"
          >
            Watch hand play out
          </button>
          <button
            onClick={() => {
              setFoldChoice(null);
              playerFoldAndSkip();
            }}
            className="btn-primary px-4 py-2 text-sm"
          >
            Skip to review
          </button>
          <button className="btn-secondary px-4 py-2 text-sm" onClick={() => setFoldChoice(null)}>Cancel</button>
        </div>
      )}

      <CoachingPanel feedbacks={feedbacks} />

      {/* Waiting indicator when it's not human's turn */}
      {!isHumanTurn && (
        <div className="text-center py-4">
          <div className="text-muted-foreground text-sm animate-pulse">
            {players[activePlayerIndex]?.name || 'Opponent'} is thinking…
          </div>
        </div>
      )}
    </div>
  );
}

function PhaseIndicator({ phase }: { phase: string }) {
  const phases = ['preflop', 'flop', 'turn', 'river'];
  const currentIdx = phases.indexOf(phase);

  return (
    <div className="flex items-center gap-1">
      {phases.map((p, i) => (
        <div key={p} className="flex items-center gap-1">
          <div
            className={`px-2 py-1 rounded text-xs font-medium ${
              i === currentIdx
                ? 'bg-gold/20 text-gold border border-gold/30'
                : i < currentIdx
                  ? 'bg-green-500/10 text-green-400'
                  : 'bg-background-tertiary text-muted-foreground'
            }`}
          >
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </div>
          {i < phases.length - 1 && (
            <div className={`w-2 h-0.5 ${i < currentIdx ? 'bg-green-500' : 'bg-border'}`} />
          )}
        </div>
      ))}
    </div>
  );
}

function getHumanHandName(
  humanPlayer: { cards: { rank: string; suit: string }[] } | undefined,
  communityCards: { rank: string; suit: string }[]
): string | null {
  if (!humanPlayer || humanPlayer.cards.length < 2 || communityCards.length < 3) return null;

  try {
    const allCards = [...humanPlayer.cards, ...communityCards] as any;
    const result = evaluateHand(allCards);
    return result.name;
  } catch {
    return null;
  }
}
