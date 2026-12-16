import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CirclePlay, History } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGameHistory, useHandDetail } from '@/hooks/useApi';
import { type GameHistoryEntry } from '@/lib/api';
import { type HandRecord } from '@/stores/gameStore';
import HandReplayModal from '@/components/game/HandReplayModal';
import PlacementReview from '@/components/PlacementReview';
import { LoadError, Loading } from '@/components/LoadState';

const PAGE_SIZE = 20;

export default function GameHistory() {
  const [offset, setOffset] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const { data, isLoading, isError, refetch } = useGameHistory(PAGE_SIZE, offset);
  const [replayHandId, setReplayHandId] = useState<string | null>(null);
  const { data: handDetail, isError: replayError, isLoading: loadingReplay, refetch: retryReplay } = useHandDetail(replayHandId);
  const hands = data?.hands ?? [];
  const total = data?.total ?? 0;
  const replayRecord = handDetail?.handHistory as HandRecord | undefined;

  function changePage(nextOffset: number) {
    setReplayHandId(null);
    setOffset(nextOffset);
    title.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  return (
    <div className="space-y-6">
      <header className="flex items-start flex-wrap gap-3 justify-between">
        <div>
          <h1 className="page-title" tabIndex={-1} ref={title}>Hand History</h1>
          {total > 0 && (
            <p className="page-subtitle" aria-live="polite">
              {total === 1 ? '1 hand played' : `${total} hands played`} · Choose a hand to replay.
            </p>
          )}
        </div>
        {total > 0 && <Link to="/play" className="btn-secondary">Back to play</Link>}
      </header>

      {isLoading && <Loading subject="hand history" />}
      {isError && <LoadError subject="hand history" retry={refetch} />}
      {data && total === 0 && (
        <section className="card">
          <History size={26} className="text-gold mb-4" aria-hidden />
          <h2 className="text-xl font-semibold">No hands yet</h2>
          <p className="page-subtitle mb-5">
            Play a hand against the computer. Come back here to replay each decision and see your grade.
          </p>
          <Link to="/play" className="btn-primary">Deal Me In</Link>
        </section>
      )}

      {hands.length > 0 && (
        <ol className="divide-y border-y">
          {hands.map(hand => (
            <li key={hand.id}>
              <HandRow hand={hand} onReplay={() => setReplayHandId(hand.id)} />
              {replayHandId === hand.id && loadingReplay && (
                <p role="status" className="text-sm text-muted-foreground py-2">Loading replay…</p>
              )}
              {replayHandId === hand.id && (replayError || (handDetail && !replayRecord)) && (
                <div role="alert" className="flex flex-wrap gap-3 py-2 items-center">
                  We couldn’t load this replay.
                  <button className="btn-secondary" onClick={() => retryReplay()}>Retry</button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {(offset > 0 || total > PAGE_SIZE) && (
        <nav aria-label="Hand history pages" className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <button className="btn-secondary px-3" disabled={!offset} onClick={() => changePage(offset - PAGE_SIZE)}>
            <ChevronLeft size={16} />Newer
          </button>
          {data && <span className="text-muted-foreground tabular-nums" role="status">
            {offset + 1}{hands.length > 1 && `–${offset + hands.length}`} of {total}
          </span>}
          <button className="btn-secondary px-3" disabled={offset + PAGE_SIZE >= total} onClick={() => changePage(offset + PAGE_SIZE)}>
            Older<ChevronRight size={16} />
          </button>
        </nav>
      )}

      <PlacementReview skippedLabel="Take placement test" />

      {replayRecord && replayHandId &&
        <HandReplayModal record={replayRecord} onClose={() => setReplayHandId(null)} />}
    </div>
  );
}

function HandRow({ hand, onReplay }: { hand: GameHistoryEntry; onReplay: () => void }) {
  const date = new Date(hand.createdAt);
  const timestamp = date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (
    <button onClick={onReplay} className="flex gap-3 text-left w-full items-center py-4 px-1 sm:px-3 hover:bg-background-secondary transition-colors"
      aria-label={`Replay hand · ${timestamp} · ${hand.difficulty} · ${hand.result} · ${hand.chipsDelta} chips · ${hand.xpEarned} XP${hand.overallGrade ? ' · Grade ' + hand.overallGrade : ''}`}>
      <span className="grow flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="flex flex-wrap gap-x-2 items-center">
            <span className="font-semibold capitalize">{hand.result.toLowerCase()}</span>
            <span className={cn('font-medium text-sm tabular-nums', hand.chipsDelta > 0 && 'text-green-300', hand.chipsDelta < 0 && 'text-red-300')}>
              {hand.chipsDelta > 0 ? '+' : ''}{hand.chipsDelta} chips
            </span>
          </span>
          <time className="block text-sm text-muted-foreground" dateTime={hand.createdAt}>{timestamp}</time>
        </span>
        <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          <span className="capitalize">{hand.difficulty.toLowerCase()}</span>
          {hand.overallGrade && <span>Grade {hand.overallGrade}</span>}
          <span className="text-gold tabular-nums">+{hand.xpEarned} XP</span>
        </span>
      </span>
      <CirclePlay className="shrink-0 text-muted-foreground" size={22} aria-hidden />
    </button>
  );
}
