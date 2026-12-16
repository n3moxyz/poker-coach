import PlacementReview from '@/components/PlacementReview';
import { useModules } from '@/hooks/useApi';
import { formatXp } from '@/lib/utils';
import CourseRows from '@/components/CourseRows';
import { LoadError, Loading } from '@/components/LoadState';

export default function ModuleList() {
  const { data, isLoading, refetch } = useModules();
  if (isLoading) return <Loading subject="modules" />;
  if (!data) return <LoadError subject="modules" retry={refetch} />;
  const available = data.modules.filter(m => m.isUnlocked).length;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <header>
        <h1 className="page-title">Learning Modules</h1>
        <p className="page-subtitle">{available} of {data.modules.length} available · {formatXp(data.totalXp)} XP</p>
      </header>
      <section className="card !p-0">
        <CourseRows modules={data.modules} xp={data.totalXp} />
      </section>
      <p className="text-sm text-muted-foreground">
        Complete a module with 70% accuracy over at least 10 answers. Master it with 80% over at least 20.
      </p>
      <PlacementReview />
    </div>
  );
}
