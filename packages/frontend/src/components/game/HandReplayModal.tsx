import { useState, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';
import { type HandRecord } from '@/stores/gameStore';
import {
  reconstructReplayState,
  getPhases,
  getFirstIndexForPhase,
} from '@/lib/replayEngine';
import { stringToCard } from '@/lib/poker';
import { useEquity } from '@/hooks/useEquity';
import GameTable from './GameTable';
import EquityBar from './EquityBar';
import X from 'lucide-react/dist/esm/icons/x';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Play from 'lucide-react/dist/esm/icons/play';
import Pause from 'lucide-react/dist/esm/icons/pause';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';

interface HandReplayModalProps {
  record: HandRecord;
  onClose: () => void;
}

const PHASE_LABELS: Record<string, string> = {
  preflop: 'Pre-Flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

const ACTION_LABELS: Record<string, string> = {
  fold: 'folds',
  check: 'checks',
  call: 'calls',
  raise: 'raises',
  'all-in': 'goes all-in',
  'post-blind': 'posts blind',
};

export default function HandReplayModal({ record, onClose }: HandReplayModalProps) {
  const [actionIndex, setActionIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalActions = record.actions.length;
  const state = reconstructReplayState(record, actionIndex);
  const phases = getPhases(record.actions);

  const tablePlayers = state.players.map(p => ({ ...p, cards: p.cards.map(stringToCard) }));
  const communityCards = state.communityCards.map(stringToCard);
  const firstBlind = record.actions.find(a => a.action === 'post-blind');
  const smallBlind = record.players.findIndex(p => p.id === firstBlind?.playerId);
  const dealer = record.dealerIndex ?? (smallBlind < 0 ? 0 :
    (smallBlind + tablePlayers.length - (tablePlayers.length === 2 ? 0 : 1)) % tablePlayers.length);

  // Build handActions for GameTable's last-action display (only up to current index)
  const visibleActions = actionIndex >= 0 ? record.actions.slice(0, actionIndex + 1) : [];

  // Monte Carlo equity for the current replay state
  const humanPlayer = record.players.find((p) => p.id === 'human');
  const heroCards = humanPlayer?.cards;
  const numOpponents = state.players.filter(p => !p.isHuman && !p.hasFolded).length;
  const humanFolded = state.players.find((p) => p.isHuman)?.hasFolded ?? false;
  const { equity, isComputing: equityComputing } = useEquity(
    heroCards,
    state.communityCards,
    numOpponents,
    !humanFolded && actionIndex < totalActions - 1
  );

  // Current action description
  const currentAction = state.currentAction;
  const actor = state.players.find(p => p.id === currentAction?.playerId);
  const actionDesc = currentAction?.action === 'raise' && actor
    ? `${actor.name} raises to $${actor.currentBet}`
    : currentAction
    ? `${currentAction.playerName} ${ACTION_LABELS[currentAction.action] || currentAction.action}${
        currentAction.amount > 0 && currentAction.action !== 'fold' && currentAction.action !== 'check'
          ? ` $${currentAction.amount}`
          : ''
      }`
    : 'Hand start';

  // Find coaching feedback for the current action (human actions only)
  const currentFeedback = currentAction && currentAction.playerId === 'human' && currentAction.action !== 'post-blind'
    ? record.feedbacks[visibleActions.filter(a => a.playerId === 'human' && a.action !== 'post-blind').length - 1]
    : null;

  const togglePlay = useCallback(() => {
    if (actionIndex >= totalActions - 1) setActionIndex(-1);
    setIsPlaying(p => !p);
  }, [actionIndex, totalActions]);

  // Auto-play
  useEffect(() => {
    if (isPlaying && actionIndex < totalActions - 1) {
      timerRef.current = setTimeout(() => {
        setActionIndex((i) => i + 1);
      }, 1200);
    } else if (isPlaying && actionIndex >= totalActions - 1) {
      setIsPlaying(false);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, actionIndex, totalActions]);

  // Keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return;
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          setIsPlaying(false);
          setActionIndex((i) => Math.max(-1, i - 1));
          break;
        case 'ArrowRight':
          e.preventDefault();
          setIsPlaying(false);
          setActionIndex((i) => Math.min(totalActions - 1, i + 1));
          break;
        case ' ':
          if (e.target instanceof HTMLButtonElement) return;
          e.preventDefault();
          togglePlay();
          break;
        case 'Escape':
          onClose();
          break;
      }
    },
    [totalActions, onClose, togglePlay]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Focus trap: keep Tab cycling within the modal and auto-focus first element
  useEffect(() => {
    const modal = document.querySelector('[role="dialog"]');
    if (!modal) return;
    const focusableEls = modal.querySelectorAll(
      'button, input, [tabindex]:not([tabindex="-1"])'
    );
    const firstEl = focusableEls[0] as HTMLElement;
    const lastEl = focusableEls[focusableEls.length - 1] as HTMLElement;

    const trapFocus = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault();
          lastEl?.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault();
          firstEl?.focus();
        }
      }
    };

    const trigger = document.activeElement;
    document.addEventListener('keydown', trapFocus);
    firstEl?.focus();
    return () => {
      document.removeEventListener('keydown', trapFocus);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  const goToPhase = (phase: string) => {
    setIsPlaying(false);
    setActionIndex(getFirstIndexForPhase(record.actions, phase));
  };

  const reset = () => {
    setIsPlaying(false);
    setActionIndex(-1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="replay-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-4"
    >
      <div className="bg-background border border-border rounded-2xl w-full max-w-3xl max-h-[94dvh] overflow-y-auto overscroll-contain">
        {/* Header */}
        <div className="flex items-center justify-between sticky top-0 z-40 bg-background px-4 py-2 border-b border-border">
          <h2 id="replay-title" className="text-lg font-bold text-white">Hand Replay</h2>
          <button
            onClick={onClose}
            aria-label="Close hand replay"
            className="size-11 shrink-0 grid place-items-center rounded-lg hover:bg-background-secondary text-muted-foreground hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Game Table */}
        <div className="px-2 sm:px-4 pt-2">
          <GameTable
            players={tablePlayers}
            communityCards={communityCards}
            pot={state.pot}
            dealerIndex={dealer}
            hideStacks={!record.startingChips}
            activePlayerIndex={-1}
            phase={state.phase}
            handActions={visibleActions}
            isReplay
          />
        </div>

        {/* Street tabs */}
        <div className="flex gap-1 flex-wrap px-3 pt-2">
          {phases.map((phase) => (
            <button
              key={phase}
              aria-pressed={state.phase === phase}
              onClick={() => goToPhase(phase)}
              className={cn(
                'min-h-11 min-w-11 px-2 py-1.5 rounded text-xs font-medium transition-colors',
                state.phase === phase
                  ? 'bg-gold/20 text-gold border border-gold/30'
                  : 'bg-background-tertiary text-muted-foreground hover:text-white'
              )}
            >
              {PHASE_LABELS[phase] || phase}
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="p-4 space-y-3">
          {/* Progress bar */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setIsPlaying(false);
                setActionIndex((i) => Math.max(-1, i - 1));
              }}
              disabled={actionIndex <= -1}
              aria-label="Previous action"
              className="size-11 shrink-0 grid place-items-center rounded-lg hover:bg-background-secondary text-muted-foreground hover:text-white transition-colors disabled:opacity-30"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex-1 min-w-0">
              <input
                type="range"
                min={-1}
                max={totalActions - 1}
                value={actionIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setActionIndex(Number(e.target.value));
                }}
                aria-label="Replay progress"
                className="w-full min-w-0 h-11 accent-gold"
              />
              <div className="text-center text-xs text-muted-foreground mt-1">
                {actionIndex + 2} / {totalActions + 1}
              </div>
            </div>

            <button
              onClick={() => {
                setIsPlaying(false);
                setActionIndex((i) => Math.min(totalActions - 1, i + 1));
              }}
              disabled={actionIndex >= totalActions - 1}
              aria-label="Next action"
              className="size-11 shrink-0 grid place-items-center rounded-lg hover:bg-background-secondary text-muted-foreground hover:text-white transition-colors disabled:opacity-30"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Action description + play controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
              className="size-11 shrink-0 grid place-items-center rounded-lg bg-gold/10 border border-gold/30 text-gold hover:bg-gold/20 transition-colors"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              onClick={reset}
              aria-label="Reset to start"
              className="size-11 shrink-0 grid place-items-center rounded-lg hover:bg-background-secondary text-muted-foreground hover:text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <div className="flex-1 text-sm text-white">{actionDesc}</div>
          </div>

          {actionIndex === totalActions - 1 && (
            <p className="text-sm text-gold" role="status">
              {record.winners.join(' & ')} {record.winners.length > 1 ? 'shared' : 'won'} the ${record.pot} pot
            </p>
          )}
          {/* Equity bar */}
          {(equity != null || equityComputing) && !humanFolded && numOpponents > 0 && actionIndex < totalActions - 1 && (
            <EquityBar equity={equity} isComputing={equityComputing} label={`Equity vs ${numOpponents} random hand${numOpponents > 1 ? "s" : ""}`} size="md" />
          )}

          {/* Coaching feedback for current human action */}
          {currentFeedback && (
            <div
              className={cn(
                'text-sm p-3 rounded-lg border',
                currentFeedback.grade === 'Good'
                  ? 'bg-green-500/10 border-green-500/30 text-green-400'
                  : currentFeedback.grade === 'Mistake'
                    ? 'bg-red-500/10 border-red-500/30 text-red-400'
                    : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
              )}
            >
              <span className="font-bold text-xs uppercase mr-2">{currentFeedback.grade}</span>
              <span className="text-white">{currentFeedback.message}</span>
              {currentFeedback.detail && (
                <p className="text-gray-500 text-xs mt-1">{currentFeedback.detail}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
