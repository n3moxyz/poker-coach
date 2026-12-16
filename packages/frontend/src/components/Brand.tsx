export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-xl font-bold tracking-tight">
      <img alt="" width={27} height={30} src="/favicon.svg" />
      Poker Coach
    </span>
  );
}

// A small illustration, separate from the playable hands and their accessible labels.
export function CardFan({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 304 226" className={className} aria-hidden="true" fill="none">
      {[
        { rank: 'Q', suit: '♣', x: 32, y: 38, tilt: -21 },
        { rank: 'K', suit: '♦', x: 90, y: 16, tilt: -5 },
        { rank: 'A', suit: '♠', x: 151, y: 26, tilt: 13 },
      ].map(({ rank, suit, x, y, tilt }) => (
        <g key={rank} transform={`translate(${x} ${y}) rotate(${tilt} 62 85)`}>
          <rect x="-3" y="4" width="126" height="174" rx="10" fill="#031811" opacity=".24" />
          <rect width="124" height="172" rx="9" fill="#fff9ea" stroke="#d7d3c5" />
          <g fill={rank === 'K' ? '#bf3631' : '#122321'} textAnchor="middle" fontFamily="Georgia, serif">
            {[0,180].map(angle => <g key={angle} transform={`rotate(${angle} 62 86)`}>
              <text x="17" y="29" fontSize="25" fontWeight="bold">{rank}</text>
              <text x="17" y="48" fontSize="20">{suit}</text>
            </g>)}
            <rect x="32" y="20" width="60" height="132" rx="29" stroke="#be984b" strokeWidth=".9" fill="none" />
            <path fill="#be984b" d="m62 30 3 6-3 6-3-6zm0 100 3 6-3 6-3-6z" />
            <text x="62" y="110" fontSize="76">{suit}</text>
          </g>
        </g>
      ))}
    </svg>
  );
}
