import { Fragment, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import {
  GRID, RANKS, TIER_COLORS, POSITION_LABELS, isOpenable, type Position, type CellData,
} from '@/lib/rangeData';

const POSITIONS: Position[] = ['early', 'middle', 'late', 'blind'];

export default function RangeMatrix() {
  const [position, setPosition] = useState<Position | null>(null);
  const [selected, setSelected] = useState<CellData | null>(null);
  const [hovered, setHovered] = useState<CellData | null>(null);
  const chart = useRef<HTMLDivElement>(null);
  const hand = hovered ?? selected;

  function move(event: KeyboardEvent, row: number, column: number) {
    const end = RANKS.length - 1;
    const targets: Record<string, number[]> = {
      ArrowUp: [row - 1, column], ArrowDown: [row + 1, column],
      ArrowLeft: [row, column - 1], ArrowRight: [row, column + 1],
      Home: [row, 0], End: [row, end],
    };
    const target = targets[event.key];
    if (!target) return;
    event.preventDefault();
    const next = GRID[target[0]]?.[target[1]];
    if (!next) return;
    const button = chart.current?.querySelector<HTMLButtonElement>(`[data-hand="${next.label}"]`);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  return (
    <section className="max-w-5xl mx-auto">
      <h1 className="page-title">Preflop Ranges</h1>
      <p className="page-subtitle">Choose your seat to see which hands to raise when everyone before you has folded.</p>
      <div className="grid xl:grid-cols-[minmax(0,640px)_1fr] gap-6 xl:gap-10 mt-5">
        <div className="min-w-0 max-w-[640px]">
          <div role="group" aria-label="Position" className="grid grid-cols-4 gap-1">
            {POSITIONS.map(pos => (
              <button key={pos} aria-pressed={position === pos}
                onClick={() => setPosition(position === pos ? null : pos)}
                className={cn('min-h-11 rounded-lg text-sm font-medium transition-colors',
                  position === pos ? 'bg-gold text-background' : 'bg-background-tertiary hover:bg-felt')}>
                {POSITION_LABELS[pos]}
              </button>
            ))}
          </div>
          <div role="status" className="sticky top-0 z-10 min-h-14 flex flex-wrap items-center gap-x-3 text-sm bg-background">
            {hand ? <>
              <strong className="font-mono text-lg">{hand.label}</strong>
              <span>{hand.pair ? 'Pair' : hand.suited ? 'Suited' : 'Offsuit'}</span>
              <span className="text-muted-foreground">{TIER_COLORS[hand.tier].label}</span>
              {position && (isOpenable(hand.tier, position)
                ? <strong className="text-emerald-300">Open</strong> : <strong className="text-rose-300">Fold</strong>)}
            </> : <p className="text-muted-foreground">
              <span className="hidden min-[704px]:inline">Select a hand or use the arrow keys to explore.</span>
              <span className="min-[704px]:hidden">Swipe across the chart. Tap a hand.</span>
            </p>}
          </div>
          <div className="overflow-x-auto pb-2" ref={chart} onPointerLeave={() => setHovered(null)}>
            <div className="grid min-w-[610px] grid-cols-[24px_repeat(13,minmax(0,1fr))] gap-px text-center text-xs font-mono">
              <div />
              {RANKS.map(rank => <span key={rank} className="pb-2 text-muted-foreground">{rank}</span>)}
              {GRID.map((row, i) => (
                <Fragment key={i}>
                  <span className="sticky left-0 bg-background grid place-items-center text-muted-foreground">{RANKS[i]}</span>
                  {row.map((cell, j) => {
                    const tier = TIER_COLORS[cell.tier];
                    const fold = position && !isOpenable(cell.tier, position);
                    return (
                      <button key={cell.label} data-hand={cell.label}
                        aria-pressed={selected === cell} tabIndex={cell === (selected ?? GRID[0][0]) ? 0 : -1}
                        onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(cell); }}
                        onFocus={() => { setHovered(null); setSelected(cell); }}
                        onClick={() => setSelected(cell)} onKeyDown={e => move(e, i, j)}
                        className={cn('aspect-square rounded scroll-ml-7 scroll-mt-16 scroll-mb-20 font-medium',
                          fold ? 'text-slate-400 bg-background-secondary' : [tier.bg, tier.text],
                          cell === hand && 'ring-2 ring-inset ring-white underline underline-offset-4')}>
                        {cell.label}
                      </button>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>
        </div>
        <aside className="text-sm text-muted-foreground space-y-4 max-w-prose">
          <h2 className="text-lg font-semibold text-white">Reading the chart</h2>
          <p>Pairs run diagonally. Above them, AKs means ace and king of the same suit. Below them, AKo means different suits. T means ten.</p>
          <ul className="flex flex-wrap gap-3 xl:grid">
            {Object.values(TIER_COLORS).map(tier => <li key={tier.label} className="flex items-center gap-2">
              <span className={cn('size-4 rounded', tier.bg)} />{tier.label}
            </li>)}
          </ul>
          <p>With a seat selected, raise the colored hands and fold the gray ones. Select the same seat again to clear it.</p>
          <p>Blind means the small blind here. These beginner ranges assume no previous raises or calls.</p>
        </aside>
      </div>
    </section>
  );
}
