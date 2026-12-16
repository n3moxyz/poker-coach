import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { type HandRecord, type HandAction } from '@/stores/gameStore';
import { letterGrade } from '@/lib/coaching';
import { useStreetEquities } from '@/hooks/useEquity';
import PlayingCard from '@/components/games/PlayingCard';
import EquityBar from './EquityBar';

interface HandSummaryProps {
  record: HandRecord;
  onPlayAgain: () => void;
  nextLabel: string;
  onBackToMenu: () => void;
  xpEarned?: number | null;
  sessionContext?: string;
  isSignedIn?: boolean;
  saving?: boolean;
  saveFailed?: boolean;
}

const streets = [
  { phase: 'preflop', label: 'Preflop', cards: 0 },
  { phase: 'flop', label: 'Flop', cards: 3 },
  { phase: 'turn', label: 'Turn', cards: 4 },
  { phase: 'river', label: 'River', cards: 5 },
] as const;

const gradeColors = { Good: 'text-green-400', Okay: 'text-gold', Mistake: 'text-red-400' };

export default function HandSummary({ record, nextLabel, onPlayAgain, onBackToMenu, xpEarned, sessionContext, isSignedIn, saving, saveFailed }: HandSummaryProps) {
  const human = record.players.find(p => p.id === 'human');
  const won = record.winners.includes('You');
  const split = won && record.winners.length > 1;
  const chipDelta = human?.chipDelta ?? 0;
  const folded = record.actions.some(a => a.playerId === 'human' && a.action === 'fold');
  const decisions = record.actions.filter(a => a.playerId === 'human' && a.action !== 'post-blind');
  // At each street, count opponents still in the hand at the first decision.
  const opponents = streets.map(({ phase }) => {
    const decision = decisions.find(a => a.phase === phase);
    if (!decision) return 0;
    return record.players.length - 1 - record.actions.slice(0, record.actions.indexOf(decision)).filter(a => a.action === 'fold').length;
  });
  const { equities, isComputing } = useStreetEquities(human?.cards, record.communityCards, opponents);
  const antes = Object.values(record.antes ?? {}).reduce((sum, amount) => sum + amount, 0);
  const addUp = (actions: HandAction[]) => actions.reduce((sum, a) => sum + a.amount, 0);
  const hasShowdown = record.players.length - record.actions.filter(a => a.action === 'fold').length > 1;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <p className="text-sm text-muted-foreground">{sessionContext}</p>
      <div className="card space-y-4">
        <div className="flex justify-between items-baseline flex-wrap gap-2">
          <h1 className="text-2xl sm:text-3xl font-display">
            {folded ? 'You folded' : split ? 'Shared pot' : won ? 'You won' : 'You lost'}
          </h1>
          <span className={cn('font-semibold tabular-nums', chipDelta >= 0 ? 'text-green-400' : 'text-red-400')}>
            {chipDelta > 0 ? '+' : ''}{chipDelta} chips
          </span>
        </div>
        <div className="flex justify-between items-center gap-3 flex-wrap border-t pt-3">
          <p className="text-sm">
            {decisions.length ? <>Grade <strong>{letterGrade(record.grade.score)}</strong> · {record.grade.score}/100</> : 'No decision required'}
          </p>
          <p className="text-sm font-semibold text-gold" role="status">
            {xpEarned != null ? `+${xpEarned} XP earned` : saveFailed ? 'Save pending' : isSignedIn ? 'Saving hand…' : 'Sign in to earn XP'}
            {!!record.awardXp && <span className="block text-xs text-muted-foreground">+{record.awardXp} XP from achievements</span>}
          </p>
        </div>
        <div className="flex flex-col min-[370px]:flex-row gap-2">
          <button disabled={saving || saveFailed} onClick={onPlayAgain} className="flex-1 btn-primary">{nextLabel}</button>
          <button disabled={saving} onClick={onBackToMenu} className="flex-1 btn-secondary">Back to Menu</button>
        </div>
      </div>
      <section className="card space-y-5">
        <h2 className="text-lg font-semibold">Hand Review</h2>
        <p className="text-sm text-muted-foreground">Grades use basic strategy. Equity estimates use random hands at your first decision on each street.</p>
        {antes > 0 && <p className="text-muted-foreground text-sm">Antes collected · ${antes}</p>}
        {streets.map(({ phase, label, cards }, index) => {
          const actions = record.actions.filter(a => a.phase === phase);
          if (!actions.length && (!hasShowdown || cards > record.communityCards.length)) return null;
          const pot = Math.min(record.pot, antes + addUp(record.actions.filter(a => streets.slice(0, index + 1).some(s => s.phase === a.phase))));
          return (
            <section key={phase} className="border-t pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-gold font-semibold">{label}</h3>
                <span className="text-sm text-muted-foreground">Pot: ${pot}</span>
              </div>
              {cards > 0 && <div className="flex gap-1">
                {record.communityCards.slice(0, cards).map(card => <PlayingCard key={card} card={card} size="xs" className="w-9 h-11 text-sm" />)}
              </div>}
              {opponents[index] > 0 && (
                <EquityBar equity={equities[phase]} isComputing={isComputing} label={`Equity vs ${opponents[index]} random hand${opponents[index] > 1 ? 's' : ''}`} />
              )}
              {actions.map((action, i) => {
                const player = record.players.find(p => p.id === action.playerId);
                const feedback = record.feedbacks[decisions.indexOf(action)];
                const bet = addUp(actions.slice(0, i + 1).filter(a => a.playerId === action.playerId));
                const firstBet = phase !== 'preflop' && !actions.slice(0, i).some(a => a.amount > 0);
                const description = action.action === 'raise' ? (firstBet ? 'bets $' : 'raises to $') + bet :
                  action.action === 'post-blind' ? 'posts $' + action.amount :
                    action.action === 'all-in' ? 'all-in $' + action.amount :
                      action.action === 'call' ? 'calls $' + action.amount : action.action + 's';
                return (
                  <Fragment key={i}>
                    <div className="flex items-center flex-wrap gap-1.5 text-sm">
                      <span className={action.playerId === 'human' ? 'text-white font-semibold' : 'text-muted-foreground'}>{action.playerName}</span>
                      {action.action !== 'post-blind' && player?.cards.map(card => (
                        <PlayingCard key={card} card={card} size="xs" className="w-7 h-7 text-xs" />
                      ))}
                      <span className="ml-auto tabular-nums">{description}</span>
                    </div>
                    {feedback && <div className="bg-background-tertiary text-sm p-3 rounded-lg space-y-1">
                      <p className={cn('font-semibold', gradeColors[feedback.grade])}>{feedback.grade}</p>
                      <p>{feedback.message}</p>
                      {feedback.detail && <p className="text-muted-foreground">{feedback.detail}</p>}
                    </div>}
                  </Fragment>
                );
              })}
            </section>
          );
        })}
        {antes + addUp(record.actions) > record.pot && (
          <p className="text-sm text-muted-foreground">Uncalled chips returned · ${antes + addUp(record.actions) - record.pot}</p>
        )}
        <p className="border-t pt-4 text-sm">
          {record.winners.join(' & ')} {record.winners.length > 1 ? 'shared' : 'won'} the ${record.pot} pot{hasShowdown ? ' at showdown' : ' after everyone else folded'}.
        </p>
      </section>
    </div>
  );
}
