/** The heart on a pattern's card and on a deck's. The marks on a card are SVG
 *  and not glyphs; PatternCard's ICON says why. */
export default function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width={15} height={15} aria-hidden="true" focusable="false">
      <path
        d="M8 13.55 3.05 8.6a3.05 3.05 0 0 1 4.31-4.31L8 4.93l.64-.64a3.05 3.05 0 0 1 4.31 4.31z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
