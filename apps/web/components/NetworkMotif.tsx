export function NetworkMotif({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 420" className={className} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="aen-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" strokeOpacity="0.06" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="560" height="420" fill="url(#aen-grid)" />
      <g stroke="currentColor" strokeOpacity="0.18" strokeWidth="1">
        <line x1="92" y1="88" x2="212" y2="142" />
        <line x1="212" y1="142" x2="336" y2="92" />
        <line x1="212" y1="142" x2="252" y2="268" />
        <line x1="252" y1="268" x2="392" y2="316" />
        <line x1="392" y1="316" x2="474" y2="224" />
        <line x1="474" y1="224" x2="336" y2="92" />
        <line x1="92" y1="88" x2="140" y2="238" />
        <line x1="140" y1="238" x2="252" y2="268" />
        <line x1="336" y1="92" x2="392" y2="316" />
      </g>
      <g fill="currentColor">
        <circle cx="92" cy="88" r="3" fillOpacity="0.45" />
        <circle cx="336" cy="92" r="3" fillOpacity="0.45" />
        <circle cx="140" cy="238" r="3" fillOpacity="0.3" />
        <circle cx="392" cy="316" r="3" fillOpacity="0.3" />
        <circle cx="474" cy="224" r="3" fillOpacity="0.3" />
        <circle cx="252" cy="268" r="4" fillOpacity="0.7" />
        <circle cx="212" cy="142" r="5" className="text-accent" fill="currentColor" fillOpacity="1" />
      </g>
    </svg>
  )
}

export function MerkleMotif({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 180" className={className} aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeOpacity="0.2" strokeWidth="1">
        <path d="M60 140 L180 90 L300 140" fill="none" />
        <path d="M20 160 L60 140 M100 160 L60 140 M140 160 L180 90 M220 160 L180 90 M260 160 L300 140 M340 160 L300 140" fill="none" />
      </g>
      <g fill="currentColor">
        <rect x="54" y="134" width="12" height="8" fillOpacity="0.35" />
        <rect x="174" y="84" width="12" height="8" fillOpacity="0.55" />
        <rect x="294" y="134" width="12" height="8" fillOpacity="0.35" />
        <rect x="14" y="156" width="8" height="6" fillOpacity="0.25" />
        <rect x="94" y="156" width="8" height="6" fillOpacity="0.25" />
        <rect x="136" y="156" width="8" height="6" fillOpacity="0.25" />
        <rect x="216" y="156" width="8" height="6" fillOpacity="0.25" />
        <rect x="256" y="156" width="8" height="6" fillOpacity="0.25" />
        <rect x="329" y="156" width="8" height="6" fillOpacity="0.25" />
      </g>
      <text x="180" y="68" textAnchor="middle" className="mono" fontSize="9" fill="currentColor" fillOpacity="0.55">
        merkle root
      </text>
    </svg>
  )
}
