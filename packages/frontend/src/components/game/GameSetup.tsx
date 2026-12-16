import { useState } from 'react';
import { Check, ChevronDown, Minus, Plus, Spade } from 'lucide-react';
import { cn } from '@/lib/utils';
import { type GameConfig, type GameMode, TOURNAMENT_SPEEDS } from '@/stores/gameStore';
import { COMMON_SPOTS, type CommonSpot } from '@/lib/commonSpots';

interface GameSetupProps {
  config: GameConfig;
  onUpdateConfig: (config: Partial<GameConfig>) => void;
  onStart: () => void;
}

const modes = {
  'hand-by-hand': { label: 'Practice', description: 'Start each hand with a fresh stack.' },
  'cash-game': { label: 'Cash Game', description: 'Carry your chips into the next hand.' },
  tournament: { label: 'Tournament', description: 'Blinds rise until one player has all the chips.' },
};
const difficulties = {
  easy: { label: 'Easy', description: 'Predictable opponents who rarely bluff.' },
  medium: { label: 'Medium', description: 'Opponents adjust their bets to their seat.' },
  hard: { label: 'Hard', description: 'Opponents mix strong bets with bluffs.' },
};
const blindPresets = [[1, 2], [2, 5], [5, 10]];

function option(active: boolean) {
  return cn(
    'min-h-11 rounded-lg border px-2 py-2 text-sm font-medium transition-colors',
    active ? 'border-gold bg-gold/10 text-gold' : 'border-border-light hover:bg-background-tertiary'
  );
}

export default function GameSetup({ config, onUpdateConfig, onStart }: GameSetupProps) {
  const [advanced, setAdvanced] = useState(false);
  const [draft, setDraft] = useState<{ small: string; big: string } | null>(null);
  const tournament = config.gameMode === 'tournament';
  const minPlayers = tournament ? 3 : 2;
  const { smallBlind, bigBlind } = tournament ? config.blindSchedule[0] : config;
  const usingCustom = !blindPresets.some(([sb, bb]) => sb === smallBlind && bb === bigBlind);
  const stack = config.startingChips / bigBlind;
  const mode = modes[config.gameMode];
  const difficulty = difficulties[config.difficulty];
  const spot = COMMON_SPOTS.find(({ config: preset }) =>
    Object.entries(preset).every(([key, value]) => config[key as keyof GameConfig] === value)
  );

  function choosePreset(preset: CommonSpot) {
    setDraft(null);
    onUpdateConfig({
      ...preset.config,
      ...(preset.config.gameMode === 'tournament' ? {
        smallBlind: config.blindSchedule[0].smallBlind,
        bigBlind: config.blindSchedule[0].bigBlind,
      } : {}),
    });
  }

  function chooseMode(gameMode: GameMode) {
    setDraft(null);
    // Tournament play always starts at the first level, regardless of prior custom blinds.
    onUpdateConfig({
      gameMode,
      playerCount: Math.max(gameMode === 'tournament' ? 3 : 2, config.playerCount),
      ...(gameMode === 'tournament' ? {
        smallBlind: config.blindSchedule[0].smallBlind,
        bigBlind: config.blindSchedule[0].bigBlind,
        startingChips: stack * config.blindSchedule[0].bigBlind,
      } : {}),
    });
  }

  function setBlinds(small: number, big: number) {
    setDraft(null);
    onUpdateConfig({ smallBlind: small, bigBlind: big, startingChips: Math.round(stack * big) });
  }

  const small = Number(draft?.small);
  const big = Number(draft?.big);
  const invalid = draft && (!/^[0-9]+$/.test(draft.small) || !/^[0-9]+$/.test(draft.big) || small < 1 || big < small);
  // Keep the entire pot within the signed integer used in hand history.
  const maxBlind = Math.floor(2147483647 / (8 * 200));
  const error = invalid ? 'Use positive whole numbers. The big blind must be at least the small blind.'
    : draft && big > maxBlind ? `Use blinds up to ${maxBlind.toLocaleString()} chips.` : '';
  const pending = draft && (small !== smallBlind || big !== bigBlind);
  const deal = (
    <button
      className="btn-primary w-full"
      disabled={Boolean(error || pending)}
      onClick={() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        onStart();
      }}
    >
      <Spade size={18} aria-hidden /> Deal Me In
    </button>
  );

  return (
    <div className="space-y-5 sm:space-y-7">
      <header>
        <h1 className="page-title">Play vs AI</h1>
        <p className="page-subtitle">Practice against computer opponents with virtual chips.</p>
      </header>

      <div className="grid gap-5 sm:gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.72fr)] items-start">
        <aside className="card space-y-4 sm:max-lg:grid sm:max-lg:grid-cols-[minmax(0,1fr)_auto] sm:max-lg:items-start sm:max-lg:gap-5 sm:max-lg:space-y-0 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-6">
          <div aria-live="polite" aria-atomic="true">
            <p className="eyebrow text-gold mb-1">{mode.label} · {difficulty.label}</p>
            <h2 className="font-semibold text-xl">{spot?.name ?? 'Custom table'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{mode.description}</p>
            <dl className="flex flex-wrap justify-between gap-3 mt-4 pt-4 border-t tabular-nums">
              {[
                ['Players', config.playerCount],
                ['Blinds', `$${smallBlind}/$${bigBlind}`],
                ['Stack', `$${config.startingChips.toLocaleString()}`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {deal}
          {(pending || error) && <p className="sm:max-lg:col-span-2 text-sm text-gold">Apply your blinds before dealing.</p>}
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <div className="grid grid-cols-[0.82fr_1.18fr] sm:grid-cols-2 gap-1 p-1 bg-background-secondary rounded-xl mb-4">
            <button className={option(!advanced)}
              aria-pressed={!advanced} onClick={() => { setDraft(null); setAdvanced(false); }}>
              Quick Start
            </button>
            <button className={option(advanced)}
              aria-pressed={advanced} onClick={() => setAdvanced(true)}>
              Advanced Settings
            </button>
          </div>

          {!advanced ? (
            <div className="divide-y border-y">
              {COMMON_SPOTS.map(preset => {
                const selected = spot?.id === preset.id;
                return (
                  <button key={preset.id} aria-pressed={selected} onClick={() => choosePreset(preset)}
                    className={cn('flex w-full gap-3 px-2 py-3.5 sm:px-4 items-center text-left transition-colors',
                      selected ? 'bg-felt' : 'hover:bg-background-secondary')}>
                    <span className="grow">
                      <span className="block font-semibold">{preset.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {modes[preset.config.gameMode!].label} · {preset.config.playerCount} players · {difficulties[preset.config.difficulty!].label}
                      </span>
                    </span>
                    {selected && <Check size={20} className="shrink-0 text-gold" aria-hidden />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-6">
              <fieldset>
                <legend className="font-semibold mb-2">Game mode</legend>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(modes) as GameMode[]).map(value =>
                    <button key={value} className={cn('grow', option(value === config.gameMode))}
                      aria-pressed={value === config.gameMode} onClick={() => chooseMode(value)}>
                      {modes[value].label}
                    </button>)}
                </div>
                <p className="text-sm text-muted-foreground mt-2">{mode.description}</p>
              </fieldset>
              <fieldset>
                <legend className="font-semibold mb-2">AI difficulty</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(difficulties) as GameConfig['difficulty'][]).map(value =>
                    <button key={value} className={option(value === config.difficulty)}
                      aria-pressed={value === config.difficulty} onClick={() => onUpdateConfig({ difficulty: value })}>
                      {difficulties[value].label}
                    </button>)}
                </div>
                <p className="text-sm text-muted-foreground mt-2">{difficulty.description}</p>
              </fieldset>
              <div className="flex flex-wrap gap-3 justify-between items-center">
                <div>
                  <h3 className="font-semibold">Players</h3>
                  <p className="text-sm text-muted-foreground">
                    You and {config.playerCount - 1} opponent{config.playerCount === 2 ? '' : 's'}
                  </p>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <button aria-label="Remove player" className="btn-secondary min-w-11 px-3" disabled={config.playerCount <= minPlayers}
                    onClick={() => onUpdateConfig({ playerCount: config.playerCount - 1 })}>
                    <Minus size={16} />
                  </button>
                  <span className="font-semibold text-lg">{config.playerCount}</span>
                  <button aria-label="Add player" className="btn-secondary min-w-11 px-3" disabled={config.playerCount >= 8}
                    onClick={() => onUpdateConfig({ playerCount: config.playerCount + 1 })}>
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              {tournament ? (
                <fieldset>
                  <legend className="font-semibold mb-2">Tournament speed</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.values(TOURNAMENT_SPEEDS).map(({ label, handsPerLevel }) =>
                      <button key={label} className={option(config.handsPerLevel === handsPerLevel)}
                        aria-pressed={config.handsPerLevel === handsPerLevel} onClick={() => onUpdateConfig({ handsPerLevel })}>
                        {label}<span className="block text-xs mt-1">{handsPerLevel} hands</span>
                      </button>)}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">Blinds rise every {config.handsPerLevel} hands.</p>
                  <details className="group">
                    <summary className="flex items-center gap-2 min-h-11 cursor-pointer text-sm">
                      Blind schedule ({config.blindSchedule.length} levels)
                      <ChevronDown className="group-open:rotate-180" size={16} />
                    </summary>
                    <table className="text-sm text-left w-full tabular-nums">
                      <thead className="text-muted-foreground"><tr><th>Level</th><th>Small</th><th>Big</th><th>Ante</th></tr></thead>
                      <tbody>
                        {config.blindSchedule.map((level, i) =>
                          <tr key={level.bigBlind} className="border-t">
                            <td className="py-1">{i + 1}</td><td>{level.smallBlind}</td><td>{level.bigBlind}</td><td>{level.ante || '—'}</td>
                          </tr>)}
                      </tbody>
                    </table>
                  </details>
                </fieldset>
              ) : (
                <fieldset>
                  <legend className="font-semibold mb-2">Blinds</legend>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {blindPresets.map(([sb, bb]) => {
                      const active = !draft && sb === smallBlind && bb === bigBlind;
                      return <button key={bb} className={option(active)}
                        aria-pressed={active} onClick={() => setBlinds(sb, bb)}>${sb}/${bb}</button>;
                    })}
                    <button className={option(Boolean(draft) || usingCustom)} aria-expanded={Boolean(draft)}
                      onClick={() => setDraft(draft ? null : { small: String(smallBlind), big: String(bigBlind) })}>
                      Custom
                      {usingCustom && !draft && <span className="block text-xs break-all">${smallBlind}/${bigBlind}</span>}
                    </button>
                  </div>
                  {draft && (
                    <form className="mt-3" onSubmit={event => {
                      event.preventDefault();
                      if (!error) setBlinds(small, big);
                    }}>
                      <div className="grid grid-cols-2 gap-2">
                        {(['small', 'big'] as const).map(key =>
                          <label key={key} className="text-sm text-muted-foreground">
                            {key === 'small' ? 'Small blind' : 'Big blind'}
                            <input id={key === 'small' ? 'sb-input' : 'bb-input'} inputMode="numeric"
                              aria-invalid={Boolean(error)} aria-describedby={error ? 'blind-error' : undefined}
                              value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}
                              className="block w-full min-h-11 mt-1 bg-background-tertiary px-3 border rounded-lg text-base text-white" />
                          </label>)}
                      </div>
                      {error && <p role="alert" id="blind-error" className="mt-2 text-sm text-red-300">{error}</p>}
                      <button type="submit" disabled={Boolean(error)} className="btn-secondary mt-3 w-full">Apply blinds</button>
                    </form>
                  )}
                </fieldset>
              )}

              <fieldset>
                <legend className="font-semibold mb-2">{tournament ? 'Buy-in' : 'Stack size'}</legend>
                <div className={cn('grid gap-2 tabular-nums', bigBlind > 4999 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-3')}>
                  {[50, 100, 200].map(multiplier =>
                    <button key={multiplier} className={option(stack === multiplier)}
                      aria-pressed={stack === multiplier} onClick={() => onUpdateConfig({ startingChips: multiplier * bigBlind })}>
                      {multiplier} bb<span className="block text-xs mt-1">${(multiplier * bigBlind).toLocaleString()}</span>
                    </button>)}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">Start with {config.startingChips.toLocaleString()} chips ({stack} big blinds).</p>
              </fieldset>

              <div className="border-t pt-2">
                {config.gameMode === 'cash-game' && (
                  <label className="flex min-h-11 items-center gap-3 text-sm cursor-pointer">
                    <input type="checkbox" className="accent-gold size-5 shrink-0" checked={config.rebuyEnabled}
                      onChange={e => onUpdateConfig({ rebuyEnabled: e.target.checked })} />
                    Allow rebuys when you run out of chips
                  </label>
                )}
                <label className="flex min-h-11 items-center gap-3 text-sm cursor-pointer">
                  <input type="checkbox" className="accent-gold size-5 shrink-0" checked={config.showHandReview}
                    onChange={e => onUpdateConfig({ showHandReview: e.target.checked })} />
                  Show hand review after each hand
                </label>
              </div>
              <div className="lg:hidden">{deal}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
