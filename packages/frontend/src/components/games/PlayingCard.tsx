import { cn, parseCard, isRedSuit, SUIT_SYMBOLS } from '@/lib/utils';

interface PlayingCardProps {
  card: string; // e.g., "Ah", "Kd", "10c", "2s"
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export default function PlayingCard({ card, size = 'md', className }: PlayingCardProps) {
  const { rank, suit } = parseCard(card);
  const isRed = isRedSuit(suit);
  const suitSymbol = SUIT_SYMBOLS[suit] || suit;

  const suitName: Record<string, string> = { h: 'hearts', d: 'diamonds', c: 'clubs', s: 'spades' };
  const rankName: Record<string, string> = { A: 'Ace', K: 'King', Q: 'Queen', J: 'Jack', T: '10' };
  const label = (rankName[rank] ?? rank) + ' of ' + (suitName[suit] ?? suit);

  // xs = tiny inline card for timelines/lists
  if (size === 'xs') {
    return (
      <span role="img" aria-label={label}
        className={cn(
          'inline-flex items-center justify-center bg-[#fffaf0] rounded px-0.5 py-px',
          'font-mono font-bold text-[9px] leading-none select-none flex-shrink-0',
          'w-5 h-6',
          isRed ? 'text-[#b32d34]' : 'text-[#122321]',
          className
        )}
      >
        {rank}{suitSymbol}
      </span>
    );
  }

  const sizeClasses = {
    sm: 'w-10 h-14',
    md: 'w-12 h-16',
    lg: 'w-16 h-[88px]',
  };

  const textSizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
  };

  const centerSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-3xl',
  };

  return (
    <div role="img" aria-label={label}
      className={cn(
        'bg-[#fffaf0] rounded-md shadow-card overflow-hidden relative',
        'font-mono font-bold select-none flex-shrink-0',
        isRed ? 'text-[#b32d34]' : 'text-[#122321]',
        sizeClasses[size],
        className
      )}
    >
      {/* Top left rank and suit */}
      <div className={cn('absolute top-0.5 left-1 leading-tight', textSizes[size])}>
        <div className="leading-none">{rank}</div>
        {size !== 'sm' && <div className="leading-none -mt-0.5">{suitSymbol}</div>}
      </div>
      {/* Center suit */}
      <div className={cn('absolute inset-0 flex items-center justify-center', centerSizes[size])}>
        {suitSymbol}
      </div>
      {/* Bottom right rank and suit (rotated) */}
      <div className={cn('absolute bottom-0.5 right-1 leading-tight rotate-180', textSizes[size])}>
        <div className="leading-none">{rank}</div>
        {size !== 'sm' && <div className="leading-none -mt-0.5">{suitSymbol}</div>}
      </div>
    </div>
  );
}

// Card back component
export function CardBack({ size = 'md', className }: Omit<PlayingCardProps, 'card'>) {
  const sizeClasses: Record<string, string> = {
    xs: 'w-7 h-10',
    sm: 'w-10 h-14',
    md: 'w-14 h-20',
    lg: 'w-20 h-28',
  };

  return (
    <div
      className={cn(
        'rounded-lg shadow-card',
        'bg-gradient-to-br from-blue-800 to-blue-900',
        'border-2 border-blue-700',
        sizeClasses[size],
        className
      )}
    >
      <div className="w-full h-full bg-card-pattern rounded-md" />
    </div>
  );
}

// Hand display component
interface HandDisplayProps {
  cards: string[];
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  overlap?: boolean;
}

export function HandDisplay({ cards, size = 'md', className, overlap = false }: HandDisplayProps) {
  return (
    <div
      className={cn(
        'flex',
        overlap ? '-space-x-4' : 'gap-1',
        className
      )}
    >
      {cards.map((card, index) => (
        <PlayingCard
          key={index}
          card={card}
          size={size}
          className={overlap ? 'hover:translate-y-[-4px] transition-transform' : ''}
        />
      ))}
    </div>
  );
}
