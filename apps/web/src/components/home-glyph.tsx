const glyphs = {
  analysis: <>
    <path d="M3 4v15h18M3 16.5l5-5 3.7 2.9 5.6-8.1 3.7 2.4" />
    <path d="M8 11.5v6m9.3-11.2v6" strokeDasharray="1 2.3" />
  </>,
  discussion: <>
    <path d="M3 4.5h14.5v11H10l-4 4v-4H3v-11Z" />
    <path d="M17.5 8.5H21v12l-3-2.6h-6m-6-6 2.7-2.5 2.3 1.8 3-3" />
  </>,
  library: <>
    <path d="M12 6.4c-2.7-2-5.6-2.6-9-2v13.9c3.4-.6 6.3 0 9 2 2.7-2 5.6-2.6 9-2V4.4c-3.4-.6-6.3 0-9 2Z" />
    <path d="M12 6.4v13.9M6 9l3 .8m6 0 3-.8m-12 4 3 .8m6 0 3-.8" />
  </>,
  replay: <>
    <path d="M4.3 8A8.6 8.6 0 1 1 4 15m.3-7H8m-3.7 0V4.2" />
    <path d="M8.2 14.4l2.3-2.6 2.2 1.3 3.2-4M12 16.7h4" />
  </>,
  question: <>
    <path d="M12 3.5c5 0 9 3.3 9 7.6s-4 7.6-9 7.6H9l-4 2v-4.3a7 7 0 0 1-2-5.3c0-4.3 4-7.6 9-7.6Z" />
    <path d="M9.4 8.4c1.3-2 5.2-1.7 5.2.6 0 1.7-2.6 1.7-2.6 3.2m0 2.5h.01" />
  </>,
  report: <>
    <path d="M5 3h9.5L19 7.5V21H5V3Zm9.5 0v4.5H19" />
    <path d="m8 13.5 2.4-2 2.1 1.3 3.5-3M8 17h8" />
  </>,
  course: <>
    <path d="M4 6 12 3l8 3-8 3-8-3Zm2 2.6v6.6c2.7-.4 4.5.1 6 1.3 1.5-1.2 3.3-1.7 6-1.3V8.6M12 9v7.5" />
    <path d="M4 19c3-.5 5.9.1 8 1.8 2.1-1.7 5-2.3 8-1.8" />
  </>,
  mentor: <>
    <circle cx="9" cy="7" r="3" />
    <path d="M3.5 20v-2.4c0-3 2.3-5.1 5.5-5.1 1.6 0 3 .5 3.9 1.3M15.5 10l2.1-2.3 1.5 1.2 2.2-3.4m-5.8 9.1h6m-6 3h4" />
  </>,
  membership: <>
    <path d="M6 3.5h12v17l-6-4-6 4v-17Z" />
    <path d="m9 10 2 2 4-4" />
  </>,
  account: <>
    <circle cx="12" cy="8.5" r="3.2" />
    <path d="M5 20v-1.5a7 7 0 0 1 14 0V20H5Z" />
    <path d="M8.5 18h7" />
  </>,
  source: <>
    <path d="M5 3h9l5 5v13H5V3Zm9 0v5h5M8.5 12h7m-7 4h5" />
    <path d="M3 6v15" />
  </>,
  search: <>
    <circle cx="10.2" cy="10.2" r="5.8" />
    <path d="m14.4 14.4 5.1 5.1M8 10.1c0-1.2 1-2.2 2.2-2.2" />
  </>,
  leaderboard: <>
    <path d="M3.5 20v-6h5v6m0 0V9h7v11m0 0v-4.5h5V20h-17M12 3v3M9 4.5l1 1.6m5-1.6-1 1.6" />
  </>,
  rewards: <>
    <path d="M4 11h16v9H4v-9Zm-1-4h18v4H3V7Zm9 0v13M12 7H8.5a2 2 0 1 1 1.6-3.2L12 7Zm0 0h3.5a2 2 0 1 0-1.6-3.2L12 7Z" />
  </>,
  assistant: <>
    <path d="M5 3.5h7m-7 0v17h14v-8m-10 4h6m-6-4h3" />
    <path d="M17.5 3.5l1.1 2.8 2.9 1.2-2.9 1.1-1.1 2.9-1.2-2.9-2.8-1.1 2.8-1.2 1.2-2.8Z" />
  </>,
  market: <>
    <path d="M3.5 4.5v15h17m-13-4v-2m0-5v-2m5 10v-3m0-5v-3m5 9v-2m0-5V4.5" />
    <path d="M6 8.5h3v5H6v-5Zm5 0h3v5h-3v-5Zm5-1h3v5h-3v-5Z" />
  </>,
  record: <>
    <path d="M6 3.5h13v17H6v-17ZM4 7h4m-4 5h4m-4 5h4m2.5-2 2-2.5 1.7 1 2.3-3.5" />
  </>,
  security: <>
    <path d="M12 3.5c2.1 1.3 4.5 2 7 2.3V12c0 4-2.8 6.8-7 8.5C7.8 18.8 5 16 5 12V5.8c2.5-.3 4.9-1 7-2.3Z" />
    <path d="m9 12 2 2 4-4" />
  </>,
  tools: <>
    <path d="M4 8h16v11H4V8Zm5 0V5h6v3m-11 4h4m8 0h4" />
    <path d="m8 13.5 2.4-1.7 2.3 2.5 3.3-2.3" />
  </>,
};

export type SiteGlyphKind = keyof typeof glyphs;

function GlyphLines({ kind }: { kind: SiteGlyphKind }) {
  return <g fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{glyphs[kind]}</g>;
}

export function SiteGlyph({ kind, size = 24, className }: { kind: SiteGlyphKind; size?: number | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" focusable="false" data-home-glyph={kind}>
      <GlyphLines kind={kind} />
    </svg>
  );
}

export function SiteGlyphBadge({ kind, className }: { kind: SiteGlyphKind; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width="120" height="120" className={className} aria-hidden="true" focusable="false" data-home-glyph={kind}>
      <path d="M47 7Q60 0 73 7l32 18q12 7 12 22v29q0 15-12 22l-33 18q-12 7-25 0L15 98Q3 91 3 77V47q0-15 12-22Z" fill="currentColor" opacity=".16" />
      <path d="M52 14q8-4 16 0l28 16m15 45q0 12-9 17l-17 10" fill="none" stroke="currentColor" strokeLinecap="round" opacity=".3" />
      <g transform="translate(30 30) scale(2.5)"><GlyphLines kind={kind} /></g>
    </svg>
  );
}

export { SiteGlyph as HomeGlyph, SiteGlyphBadge as HomeGlyphBadge };
