import { cn } from '@/lib/utils';
import PlayingCard, { HandDisplay } from './PlayingCard';

interface Player {
  seat: number;
  name: string;
  cards: string[];
}

interface TableViewProps {
  board: string[];
  players: Player[];
  selectedPlayer?: string;
  onSelectPlayer?: (playerName: string) => void;
  disabled?: boolean;
  showResult?: boolean;
  correctAnswer?: string;
  className?: string;
}

export default function TableView({
  board,
  players,
  selectedPlayer,
  onSelectPlayer,
  disabled = false,
  showResult = false,
  correctAnswer,
  className,
}: TableViewProps) {
  const getPlayerState = (playerName: string) => {
    if (!showResult) {
      if (selectedPlayer === playerName) return 'selected';
      return 'default';
    }
    // Show result mode
    const isCorrect = correctAnswer === playerName;
    const isSelected = selectedPlayer === playerName;
    if (isCorrect) return 'correct';
    if (isSelected && !isCorrect) return 'incorrect';
    return 'default';
  };

  const stateStyles = {
    default: 'border-gray-700 bg-gray-800/50',
    selected: 'border-gold bg-gold/10 ring-2 ring-gold/50',
    correct: 'border-green-500 bg-green-500/10 ring-2 ring-green-500/50',
    incorrect: 'border-red-500 bg-red-500/10 ring-2 ring-red-500/50',
  };

  return (
    <div className={cn('relative w-full max-w-2xl mx-auto', className)}>
      <p className="text-center text-sm text-white/80 mb-2">Community cards</p>
      <div className="flex justify-center gap-1 mb-5">
        {board.map(card => <PlayingCard key={card} card={card} size="sm" />)}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
          {players.map((player) => {

            const state = getPlayerState(player.name);
            const isClickable = !disabled && onSelectPlayer;

            return (
              <button
                key={player.seat}
                onClick={() => isClickable && onSelectPlayer?.(player.name)}
                disabled={disabled}
                className={cn(
                  'relative',
                  'transition-all duration-200',
                  isClickable && !disabled && 'hover:scale-105 cursor-pointer',
                  disabled && 'cursor-default'
                )}
              >
                <div
                  className={cn(
                    'flex flex-col items-center gap-1 p-2 sm:p-3 rounded-lg border-2 transition-colors',
                    stateStyles[state]
                  )}
                >
                  {/* Player Cards */}
                  <HandDisplay cards={player.cards} size="sm" />

                  {/* Player Name */}
                  <span className={cn(
                    'text-xs sm:text-sm font-medium px-2 py-0.5 rounded',
                    state === 'correct' && 'text-green-400',
                    state === 'incorrect' && 'text-red-400',
                    state === 'selected' && 'text-gold',
                    state === 'default' && 'text-gray-300'
                  )}>
                    {player.name}
                    {state === 'correct' && ' ✓'}
                    {state === 'incorrect' && ' ✗'}
                  </span>
                </div>
              </button>
            );
          })}
    </div>
    </div>
  );
}
