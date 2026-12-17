const paths = {
  back: "M20 12H4m7-7-7 7 7 7",
  forward: "M4 12h16m-7-7 7 7-7 7",
  go: "m9 6 6 6-6 6",
  down: "M5 9l7 7 7-7",
  up: "M5 15l7-7 7 7",
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16",
  close: "m5 5 14 14M19 5 5 19",
  warning: "M12 3 2 20h20L12 3Zm0 6v4m0 3v.4",
  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  fit: "M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5",
  replay: "M4 4v6h6m-6 0a8 8 0 1 1 1 7",
  layers: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  cube: "m12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10",
  globe: "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm0 0h18m-9-9c-5 5-5 13 0 18 5-5 5-13 0-18Z",
};

export default function BuildIcon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
