import { Trophy } from 'lucide-react';
import { useLeaderboard } from '@/hooks/useApi';
import { cn, formatXp } from '@/lib/utils';
import { LoadError, Loading } from '@/components/LoadState';

export default function Leaderboard() {
  const { data, isLoading, refetch } = useLeaderboard(20);
  if (isLoading) return <Loading subject="leaderboard" />;
  if (!data) return <LoadError subject="the leaderboard" retry={refetch} />;

  const { leaderboard, currentUser, totalPlayers } = data;
  return (
    <section className="space-y-6 max-w-3xl mx-auto">
      <header>
        <h1 className="page-title">Leaderboard</h1>
        <p className="page-subtitle">{totalPlayers === 1
          ? 'You’re the first player here. Earn XP in lessons and at the practice table.'
          : 'Ranked by total XP. Players with the same score share a rank.'}</p>
      </header>
      {currentUser && totalPlayers > 1 && (
        <div className="felt-bg flex items-center justify-between gap-2 p-5 sm:p-6 rounded-xl flex-wrap">
          <p className="text-lg">Your rank <strong className="text-gold ml-2">#{currentUser.rank}</strong> of {totalPlayers}</p>
          <p className="text-emerald-100 tabular-nums">{formatXp(currentUser.totalXp)} XP</p>
        </div>
      )}
      <div className="card !p-0">
        <div className="flex gap-3 px-4 sm:px-6 py-4 text-sm text-muted-foreground">
          <span className="w-9">Rank</span><span>Player</span><span className="ml-auto">XP</span>
        </div>
        <ol className="border-t divide-y">
          {leaderboard.map(entry => (
            <li key={entry.userId} className={cn('flex items-center gap-3 px-4 sm:px-6 py-4 tabular-nums',entry.isCurrentUser && 'bg-felt/40')}>
              <span className={cn('w-9 shrink-0 font-mono text-center',entry.rank === 1 && 'text-gold')}>{entry.rank}</span>
              {entry.avatarUrl ? <img src={entry.avatarUrl} alt="" className="hidden sm:block w-10 h-10 rounded-full object-cover" />
                : <span className="hidden sm:grid place-content-center w-10 h-10 bg-background-tertiary rounded-full">{entry.name.slice(0,1).toUpperCase()}</span>}
              <div className="flex-1 min-w-0">
                <div className="font-medium [overflow-wrap:anywhere]">{entry.name}{entry.isCurrentUser && <span className="text-emerald-200"> (You)</span>}</div>
                <p className="text-muted-foreground text-sm">Level {entry.level}</p>
              </div>
              {entry.rank === 1 && totalPlayers > 1 && <Trophy className="text-gold shrink-0" size={18} aria-hidden />}
              <span className="font-semibold">{formatXp(entry.totalXp)}</span>
            </li>
          ))}
        </ol>
      </div>
      {totalPlayers > leaderboard.length && <p className="text-sm text-muted-foreground">Showing the first {leaderboard.length} of {totalPlayers} players.</p>}
    </section>
  );
}
