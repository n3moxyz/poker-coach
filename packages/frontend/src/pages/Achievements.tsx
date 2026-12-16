import { useState } from 'react';
import { BookOpen, Check, Flame, Spade, Award, Trophy } from 'lucide-react';
import { useAchievements } from '@/hooks/useApi';
import { cn, formatXp, formatTimeAgo } from '@/lib/utils';
import { LoadError, Loading } from '@/components/LoadState';

const categories = {
  PROGRESS: { label: 'Progress', icon: BookOpen },
  MASTERY: { label: 'Mastery', icon: Award },
  GAME: { label: 'Play', icon: Spade },
  STREAK: { label: 'Streaks', icon: Flame },
};

export default function Achievements() {
  const { data, isLoading, refetch } = useAchievements();
  const [filter, setFilter] = useState('all');
  if (isLoading) return <Loading subject="achievements" />;
  if (!data) return <LoadError subject="achievements" retry={refetch} />;

  const { summary, achievements } = data;
  return (
    <section className="space-y-6 max-w-4xl mx-auto">
      <header>
        <h1 className="page-title">Achievements</h1>
        <p className="page-subtitle">{summary.unlocked} of {summary.total} unlocked · {summary.percentage}% complete</p>
        <div className="progress-bar mt-4"><div className="h-full bg-gold" style={{width: summary.percentage + '%'}} /></div>
      </header>
      <div role="group" aria-label="Filter achievements" className="flex gap-1 sm:gap-2">
        {[['all','All'],...Object.entries(categories).map(([key, item]) => [key, item.label])].map(([key,label]) =>
          <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}
            className={cn('rounded-lg grow min-w-11 sm:grow-0 sm:px-3 min-h-11 text-xs min-[370px]:text-sm font-medium transition-colors',
              key === filter ? 'bg-gold text-background' : 'bg-background-tertiary hover:bg-felt')}>{label}</button>)}
      </div>
      {(['unlocked','locked'] as const).map(group => {
        const entries = achievements[group].filter(a => filter === 'all' || a.category === filter);
        if (!entries.length) return null;
        const earned = group === 'unlocked';
        return <section key={group}>
          <h2 className="font-semibold text-lg mb-2">{earned ? 'Unlocked' : 'Still to earn'} ({entries.length})</h2>
          <ul className="grid md:grid-cols-2 gap-x-8">
            {entries.map(a => {
              const Icon = earned ? Check : categories[a.category as keyof typeof categories]?.icon ?? Trophy;
              return <li key={a.id} className="flex gap-3 items-start border-t py-4">
                <span className={cn('grid place-items-center w-10 h-10 rounded-full shrink-0',
                  earned ? 'bg-felt text-emerald-300' : 'bg-background-tertiary text-muted-foreground')}><Icon size={19} /></span>
                <div className="min-w-0 grow">
                  <div className="flex flex-wrap items-baseline gap-x-2 justify-between">
                    <h3 className="font-semibold">{a.name}</h3>
                    <span className={cn('text-sm tabular-nums', earned ? 'text-gold' : 'text-emerald-200')}>+{formatXp(a.xpReward)} XP</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <span className="capitalize">{a.rarity.toLowerCase()}</span>
                    {a.unlockedAt && ' · ' + formatTimeAgo(a.unlockedAt)}
                  </p>
                </div>
              </li>;
            })}
          </ul>
        </section>;
      })}
    </section>
  );
}
