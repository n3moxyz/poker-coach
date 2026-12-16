import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useModule } from '@/hooks/useApi';
import { ApiError } from '@/lib/api';
import { formatXp, getDifficultyLabel, getStatusLabel } from '@/lib/utils';
import { LoadError, Loading } from '@/components/LoadState';

export default function ModuleDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useModule(slug || '');
  const back = <Link to="/modules" className="inline-flex gap-2 items-center min-h-11 text-muted-foreground hover:text-white">
    <ArrowLeft size={17} /> Back to Modules
  </Link>;
  if (isLoading) return <Loading subject="lesson" />;
  if (!data) {
    if (error instanceof ApiError && [403, 404].includes(error.status)) {
      const needed = (error.data as { xpNeeded?: number })?.xpNeeded;
      return <div className="max-w-xl mx-auto space-y-4">
        {back}
        <h1 className="page-title">{error.status === 403 ? 'Module locked' : 'Module not found'}</h1>
        <p>{needed ? `Earn ${formatXp(needed)} more XP to unlock this module.` : 'Choose an available module from the learning path.'}</p>
      </div>;
    }
    return <>{back}<LoadError subject="this module" retry={refetch} /></>;
  }

  const { module, progress } = data;
  const answered = progress.totalAnswers;
  const mastered = progress.status === 'MASTERED';
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {back}
      <header className="felt-bg rounded-xl p-5 sm:p-8 border border-border-light">
        <div className="eyebrow text-emerald-100">{getDifficultyLabel(module.difficulty)} · 10 questions</div>
        <h1 className="page-title mt-3">{module.name}</h1>
        <p className="mt-3 max-w-prose text-emerald-50/90">{module.description}</p>
        <button className="btn-primary mt-5" onClick={() => navigate(`/practice/${slug}`)}>
          {answered ? 'Continue Practice' : 'Start Practice'} <ArrowRight size={18} />
        </button>
      </header>
      <section className="card">
        <h2 className="font-semibold text-lg">{mastered ? 'Module Mastered!' : 'Your progress'}</h2>
        {answered > 0 && <dl className="flex gap-4 sm:gap-12 mt-3 tabular-nums">
          {[
            ['Answered', answered],
            ['Accuracy', Math.round(progress.correctAnswers * 100 / answered) + '%'],
            ['Streak', progress.currentStreak],
          ].map(([name, value]) => <div key={name}><dt className="text-muted-foreground text-sm">{name}</dt><dd className="text-xl font-semibold">{value}</dd></div>)}
        </dl>}
        <p className="text-muted-foreground text-sm mt-3">
          {mastered ? `You earned the ${formatXp(module.masteryXpBonus)} XP mastery bonus.`
            : <>{progress.status === 'COMPLETED' ? getStatusLabel(progress.status) + '. ' : 'Complete with 70% accuracy over at least 10 answers. '}
              Reach 80% over at least 20 answers to earn <span className="text-gold">{formatXp(module.masteryXpBonus)} bonus XP</span>.</>}
        </p>
      </section>
      <section className="px-1">
        <h2 className="font-semibold text-lg mb-3">What you’ll practice</h2>
        <ul className="divide-y divide-border text-muted-foreground">
          {module.questionTypes.map(qt => <li key={qt.type} className="flex gap-3 justify-between py-3">
            {formatQuestionType(qt.type)} <span className="tabular-nums whitespace-nowrap">{qt.count} {qt.count === 1 ? 'question' : 'questions'}</span>
          </li>)}
        </ul>
      </section>
    </div>
  );
}

function formatQuestionType(type: string): string {
  const types: Record<string, string> = {
    // Hand Rankings (Module 1)
    HAND_COMPARE: 'Compare two poker hands',
    HAND_RANK: 'Identify hand rankings',
    // Board Reading (Module 2)
    MULTIWAY_SHOWDOWN: 'Find the winner at showdown',
    SPLIT_POT: 'Identify split pot situations',
    // Hand Flow (Module 3)
    STREET_ORDER: 'Order of betting rounds',
    BLIND_STRUCTURE: 'Blinds and antes',
    ACTION_AVAILABLE: 'Available betting actions',
    TURN_ORDER: 'Who acts when',
    // Position (Module 4)
    POSITION_ID: 'Identify table positions',
    POSITION_ADVANTAGE: 'Position advantages',
    POSITION_ORDER: 'Acting order by position',
    POSITION_STRATEGY: 'Position-based strategy',
    // Starting Hands (Module 5)
    PLAY_FOLD: 'Play or fold decisions',
    PREFLOP: 'Preflop hand selection',
    HAND_CATEGORY: 'Categorize starting hands',
    // Betting Basics (Module 6)
    BET_INTENT: 'Why we bet (value, bluff, protection)',
    BET_RESPONSE: 'Responding to bets',
    BET_SIZE: 'Bet sizing',
    // Flop Play (Module 7)
    HAND_STRENGTH: 'Evaluate hand strength',
    BOARD_TEXTURE: 'Read board textures',
    FLOP_ACTION: 'Flop action decisions',
    // Pot Odds (Module 8)
    ODDS_CALC: 'Calculate pot odds',
    OUTS_COUNT: 'Count your outs',
    ODDS_CONVERT: 'Convert odds to percentages',
    DECISION: 'Odds-based decisions',
    RULE_OF: 'Rule of 2 and 4',
    // Bluffing (Module 9)
    STORY_CONSISTENT: 'Tell a consistent story',
    BLUFF_SPOT: 'Identify bluff spots',
    VALUE_OR_BLUFF: 'Value bet or bluff?',
    BLUFF_FREQUENCY: 'Bluffing frequency',
    // Mental Game (Module 10)
    SPOT_MISTAKE: 'Spot common mistakes',
    TILT_RESPONSE: 'Handle tilt',
    RESULTS_VS_DECISION: 'Results vs. decisions',
    BANKROLL: 'Bankroll management',
    SESSION_MANAGEMENT: 'Session management',
    // Fallback
    SCENARIO: 'Game scenarios',
  };
  return types[type] || type.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}
