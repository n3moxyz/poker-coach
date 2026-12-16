import { RefreshCw } from 'lucide-react';

export function LoadError({ subject, retry }: { subject: string; retry: () => void }) {
  return (
    <div className="card text-center my-8 max-w-lg mx-auto" role="alert">
      <p className="mb-4">We couldn’t load {subject}.</p>
      <button onClick={retry} className="btn-secondary"><RefreshCw size={16} /> Retry</button>
    </div>
  );
}

export function Loading({ subject }: { subject: string }) {
  return <div role="status" className="grid min-h-48 place-items-center text-muted-foreground">Loading {subject}…</div>;
}
