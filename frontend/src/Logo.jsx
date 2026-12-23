// Original mark: a seamed ball sending out broadcast waves, beside a slanted wordmark.
export default function Logo() {
  return (
    <span className="flex items-center gap-2" role="img" aria-label="Krikbuzz Live">
      <svg width="36" height="28" viewBox="0 0 42 32" aria-hidden="true">
        <circle cx="16" cy="16" r="14" fill="#fbbf24" />
        <path d="M9 5.5C14 12 14 20 9 26.5M23 5.5C18 12 18 20 23 26.5" stroke="#0f172a" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M33 10a9 9 0 0 1 0 12M38 5a15 15 0 0 1 0 22" stroke="#fbbf24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </svg>
      <span className="text-xl font-black italic tracking-tight text-white" style={{ transform: 'skewX(-6deg)' }}>
        KRIK<span className="text-amber-400">BUZZ</span>
      </span>
      <span className="rounded bg-amber-400 px-1.5 text-xs font-black italic text-slate-950">LIVE</span>
    </span>
  );
}
