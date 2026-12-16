import { CheckCircle2, ChevronRight, LockKeyhole } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Module } from '@/lib/api';
import { cn, formatXp, getDifficultyLabel, getStatusLabel } from '@/lib/utils';

export default function CourseRows({ modules, xp, compact = false }: {
  modules: Module[]; xp: number; compact?: boolean;
}) {
  return (
    <ol className="divide-y divide-border">
      {modules.map(module => {
        const done = module.status === 'COMPLETED' || module.status === 'MASTERED';
        const answers = module.progress?.totalAnswers ?? 0;
        const accuracy = answers ? Math.round((module.progress!.correctAnswers * 100) / answers) : null;
        const row = (
          <>
            <span className={cn('font-mono text-sm tabular-nums', module.isUnlocked ? 'text-gold' : 'text-muted-foreground')}>
              {String(module.orderIndex).padStart(2, '0')}
            </span>
            <div className="min-w-0 grow">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="font-semibold">{module.name}</span>
                {!compact && <span className="text-sm text-muted-foreground">{getDifficultyLabel(module.difficulty)}</span>}
              </div>
              {!compact && <p className="text-sm text-muted-foreground max-w-prose mt-1">{module.description}</p>}
              <div className={cn('text-sm mt-1', done ? 'text-emerald-300' : 'text-muted-foreground')}>
                {module.isUnlocked
                  ? <>{getStatusLabel(module.status)}{accuracy !== null && ` · ${accuracy}% accuracy`}</>
                  : `${formatXp(module.unlockRequirement - xp)} XP to unlock`}
              </div>
            </div>
            {module.isUnlocked
              ? done ? <CheckCircle2 size={19} className="shrink-0 text-emerald-300" /> : <ChevronRight size={19} className="shrink-0 text-gold" />
              : <LockKeyhole size={16} className="shrink-0 text-muted-foreground" />}
          </>
        );
        const style = cn('flex items-center gap-3 sm:gap-5 px-4 sm:px-5', compact ? 'py-3' : 'py-5');
        return <li key={module.id}>{module.isUnlocked
          ? <Link className={cn(style, 'transition-colors hover:bg-felt/60')} to={`/modules/${module.slug}`}>{row}</Link>
          : <div className={cn(style, 'text-slate-300')}>{row}</div>}</li>;
      })}
    </ol>
  );
}
