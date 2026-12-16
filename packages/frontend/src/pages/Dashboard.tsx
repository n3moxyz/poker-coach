import BackupEmail from '@/components/BackupEmail';
import { Link } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { ArrowRight, Spade } from 'lucide-react';
import { useProgress, useModules } from '@/hooks/useApi';
import { useGameStats, useGameHistory } from '@/hooks/useGame';
import { formatTimeAgo, formatXp } from '@/lib/utils';
import { CardFan } from '@/components/Brand';
import { LoadError, Loading } from '@/components/LoadState';
import CourseRows from '@/components/CourseRows';

export default function Dashboard() {
  const { user } = useUser();
  const progress = useProgress();
  const courses = useModules();
  const table = useGameStats();
  const history = useGameHistory(3, 0);

  if (progress.isLoading || courses.isLoading) return <Loading subject="your dashboard" />;
  if (!progress.data || !courses.data) {
    return <LoadError subject="your progress" retry={() => { progress.refetch(); courses.refetch(); }} />;
  }

  const { stats, modules: counts } = progress.data;
  const { modules } = courses.data;
  const lesson = modules.find(m => m.status === 'IN_PROGRESS')
    ?? modules.find(m => m.status === 'UNLOCKED')
    ?? modules.find(m => m.status === 'COMPLETED')
    ?? modules.find(m => m.isUnlocked);
  const started = !!lesson?.progress?.totalAnswers;
  const currentIndex = lesson ? modules.indexOf(lesson) : 0;
  const preview = modules.slice(Math.max(0, Math.min(currentIndex, modules.length - 3))).slice(0, 3);
  const game = table.data;
  const hands = history.data?.hands;

  return (
    <div className="space-y-6 sm:space-y-8">
      <header>
        <h1 className="page-title [overflow-wrap:anywhere]">Welcome{stats.totalQuestions || game?.handsPlayed ? ' back' : ''}, <span>{user?.firstName || 'Player'}</span></h1>
        <p className="page-subtitle">
          Level {stats.level}<span className="min-[390px]:hidden"> · {formatXp(stats.totalXp)} XP</span> · {formatXp(stats.xpToNextLevel)} XP to level {stats.level + 1}
          {stats.totalQuestions > 0 && ` · ${stats.accuracy}% practice accuracy`}
          {counts.mastered > 0 && ` · ${counts.mastered} of ${counts.total} mastered`}
        </p>
      </header>
      <BackupEmail />

      {lesson && <section className="felt-bg border border-border-light rounded-2xl isolate p-5 sm:p-8 sm:min-h-64 flex items-center">
        <div className="relative z-10 w-full sm:w-3/5">
          <div className="flex items-center mb-2 gap-2 text-emerald-100">
            <span className="eyebrow">Module {lesson.orderIndex} of {modules.length}</span>
            <span aria-hidden>·</span><span className="text-sm">10 questions</span>
          </div>
          <h2 className="font-display font-bold tracking-tight text-3xl sm:text-4xl mb-3">{lesson.name}</h2>
          <p className="max-w-md text-emerald-50/90 text-sm sm:text-base">
            {lesson.description}
          </p>
          <Link className="btn-primary mt-5 sm:mt-6 max-sm:relative" to={`/modules/${lesson.slug}`}>
            {started ? 'Continue' : 'Start'} {lesson.name} <ArrowRight size={18} />
          </Link>
        </div>
        <CardFan className="absolute pointer-events-none w-[92px] -right-4 -bottom-6 min-[390px]:w-28 sm:w-[35%] sm:max-w-[274px] sm:right-[4%] sm:bottom-auto drop-shadow-lg max-[360px]:hidden" />
      </section>}

      <div className="grid md:grid-cols-[1.4fr_1fr] gap-6 sm:gap-8">
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-semibold">Learning path</h2>
            <Link className="inline-flex items-center gap-1 text-sm text-gold hover:underline min-h-11" to="/modules">All modules <ArrowRight size={15} /></Link>
          </div>
          <div className="card !p-0">
            <CourseRows modules={preview} xp={courses.data.totalXp} compact />
          </div>
        </section>

        <section>
          <h2 className="flex items-center min-h-11 text-xl font-semibold mb-3">Practice table</h2>
          <div className="card">
            <Spade className="mb-3 text-emerald-300" size={25} />
            {table.isError ? <LoadError subject="your table stats" retry={() => table.refetch()} />
              : game?.handsPlayed ? <div className="space-y-2 tabular-nums">
                <p>{game.handsWon} of {game.handsPlayed} hands won</p>
                <p className="text-muted-foreground text-sm">{Math.round(game.winRate)}% win rate · Average grade {game.avgGrade || '—'}</p>
              </div>
              : <p className="text-muted-foreground">Play a hand against computer opponents. Get feedback on each decision using practice chips.</p>}
            <Link className="btn-secondary mt-5 w-full" to="/play">Set up a game <ArrowRight size={17} /></Link>
          </div>
        </section>
      </div>
      {history.isError ? <LoadError subject="recent hands" retry={() => history.refetch()} /> : !!hands?.length && (
        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-xl">Recent hands</h2>
            <Link className="inline-flex items-center gap-1 min-h-11 text-gold hover:underline" to="/play/history">Full history <ArrowRight size={16} /></Link>
          </div>
          <ul className="divide-y divide-border">
            {hands.map(hand => <li key={hand.id} className="flex items-center gap-3 py-3 text-sm tabular-nums">
              <span className="capitalize">{hand.result.toLowerCase()}</span>
              <span className="text-muted-foreground">{formatTimeAgo(hand.createdAt)}</span>
              <span className="ml-auto">{hand.chipsDelta > 0 ? '+' : ''}{hand.chipsDelta} chips</span>
              <span className="text-gold">+{hand.xpEarned} XP</span>
            </li>)}
          </ul>
        </section>
      )}
      <a href="/privacy.html" className="inline-flex items-center min-h-11 text-sm text-muted-foreground underline underline-offset-4 hover:text-white">Privacy policy</a>
    </div>
  );
}
