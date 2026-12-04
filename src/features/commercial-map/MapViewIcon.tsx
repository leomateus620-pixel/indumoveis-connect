import type { MapView } from "./types";

/** Three projections of the same pavilion footprint, aligned to the view buttons. */
export function MapViewIcon({ view }: { view: MapView }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {view === "top" ? (
        <path d="M4 5h16v14H4z M9 5v14 M9 12h11" />
      ) : view === "front" ? (
        <path d="m3 15 6-8h12l-6 8z M3 15v3h12l6-8V7 M15 15v3" />
      ) : (
        <path d="m3 9 9-5 9 5-9 5z M3 9v7l9 5 9-5V9 M12 14v7" />
      )}
    </svg>
  );
}
