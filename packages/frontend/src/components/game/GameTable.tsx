import { cn } from '@/lib/utils';
import { type PlayerState, type GamePhase, type HandAction } from '@/stores/gameStore';
import PlayingCard, { CardBack } from '@/components/games/PlayingCard';
import { type Card, cardToString } from '@/lib/poker';
import { useFirstHandTooltips } from '@/hooks/useOnboarding';

interface TournamentInfo {
  blindLevel: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  handsUntilNextLevel: number;
  playersRemaining: number;
}

interface GameTableProps {
  players: PlayerState[];
  communityCards: Card[];
  pot: number;
  dealerIndex: number;
  activePlayerIndex: number;
  phase: GamePhase;
  handActions: HandAction[];
  isReplay?: boolean;
  hideStacks?: boolean;
  tournamentInfo?: TournamentInfo;
}

function lastAction(player: PlayerState, actions: HandAction[], phase: GamePhase) {
  if (player.hasFolded) return 'Fold';
  if (player.isAllIn) return 'All-in';
  const action = actions.filter(a => a.playerId === player.id && a.phase === phase).pop();
  if (!action) return '';
  if (action.action === 'check') return 'Check';
  if (action.action === 'post-blind') return '$' + action.amount;
  if (action.action === 'call') return 'Call $' + action.amount;
  return 'To $' + player.currentBet;
}

export default function GameTable({
  players, communityCards, pot, dealerIndex, activePlayerIndex, phase, handActions,
  isReplay, hideStacks, tournamentInfo: level,
}: GameTableProps) {
  const { showTooltips, dismiss } = useFirstHandTooltips();
  // Keep the board in its own row so seats never cover cards, even with eight players.
  const seats = players.map((player, index) => {
    const relative = (index - dealerIndex + players.length) % players.length;
    const headsUp = players.length === 2;
    const badge = relative === 0 ? (headsUp ? 'D/SB' : 'D')
      : relative === 1 ? (headsUp ? 'BB' : 'SB') : relative === 2 ? 'BB' : null;
    const active = !isReplay && index === activePlayerIndex;
    const show = player.isHuman || isReplay || phase === 'showdown';
    const action = lastAction(player, handActions, phase);
    return (
      <div key={player.id} className={cn(
        'relative w-[30%] max-w-28 text-center rounded-xl border px-1 py-1.5 sm:p-2 text-xs sm:text-sm',
        active ? 'border-gold bg-[#10261f]' : 'border-white/15 bg-[#0a201a]',
        player.hasFolded && 'bg-black/20'
      )}>
        {badge && (
          <span className={cn('absolute -top-2 -left-1 text-[10px] font-bold rounded-md px-1.5 py-px leading-4',
            relative === 0 ? 'bg-gold text-black' : 'bg-[#d0e6de] text-[#13271f]')}>
            {badge}
          </span>
        )}
        <div className="flex gap-0.5 justify-center">
          {player.cards.map((card, i) => show
            ? <PlayingCard key={i} card={cardToString(card)} size="xs" className="w-[29px] h-9 text-xs sm:w-10 sm:h-12 sm:text-base" />
            : <CardBack key={i} size="xs" className="w-[29px] h-9 sm:w-10 sm:h-12 border border-white/35 from-[#27594b] to-[#154738]" />
          )}
        </div>
        <div className={cn('mt-1 font-semibold leading-4 truncate', active ? 'text-gold' : 'text-white', player.hasFolded && 'line-through text-gray-400')}>
          {player.isHuman ? 'You' : player.name}
        </div>
        {!hideStacks && <div className="text-[#c1d3ca] tabular-nums break-all">${player.chips}</div>}
        {action && <div className="text-gold break-words text-[11px] sm:text-xs font-semibold">{action}</div>}
      </div>
    );
  });
  const bottomSeats = players.length >= 5 ? 3 : 1;
  const top = bottomSeats === 3 ? seats.slice(2, -1) : seats.slice(1);
  const bottom = bottomSeats === 3 ? [seats[1], seats[0], seats[players.length - 1]] : [seats[0]];

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {level && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="text-gold font-medium">Level {level.blindLevel + 1}</span>
          <span>${level.smallBlind}/${level.bigBlind}</span>
          {level.ante > 0 && <span>Ante ${level.ante}</span>}
          {level.handsUntilNextLevel >= 0 &&
            <span>{level.handsUntilNextLevel === 0 ? 'Blinds rise next hand' : level.handsUntilNextLevel === 1 ? '1 hand until blinds rise' : level.handsUntilNextLevel + ' hands until blinds rise'}</span>}
          <span>{level.playersRemaining} players</span>
        </div>
      )}
      <div className="rounded-[2rem] sm:rounded-[5rem] border-4 border-[#245844] bg-[#0d3829] px-1.5 py-4 sm:px-10 sm:py-6 space-y-4">
        <div className="flex flex-wrap items-start justify-evenly gap-y-3 sm:flex-nowrap">{top}</div>
        <div className="flex flex-col items-center gap-2">
          <div className="flex gap-1 sm:gap-2" aria-label="Community cards">
            {communityCards.map(card => (
              <PlayingCard key={cardToString(card)} card={cardToString(card)} size="xs" className="w-9 h-11 text-sm sm:w-12 sm:h-16 sm:text-lg" />
            ))}
            {Array.from({ length: 5 - communityCards.length }, (_, i) => (
              <div key={i} className="w-9 h-11 sm:w-12 sm:h-16 rounded border border-white/15 bg-black/10" />
            ))}
          </div>
          <div className="text-white tabular-nums text-sm font-semibold">Pot: ${pot}</div>
        </div>
        <div className="flex justify-evenly items-start">{bottom}</div>
      </div>
      {showTooltips && !isReplay && (
        <div className="rounded-xl bg-background-secondary border border-border p-3 text-sm space-y-2">
          <p>Your two cards are private. Combine them with the shared cards in the middle to make the best five-card hand.</p>
          <button onClick={dismiss} className="btn-secondary w-full">Got it, let&#39;s play</button>
        </div>
      )}
    </div>
  );
}
