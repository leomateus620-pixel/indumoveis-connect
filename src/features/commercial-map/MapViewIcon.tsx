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

const rotationArrow = (
  <>
    <path d="M19.3 8.3A8 8 0 1 0 20 13.5" />
    <path d="M19.3 3.7v4.6h-4.6" />
  </>
);

const mapControls = {
  zoomIn: <path d="M5 12h14M12 5v14" />,
  zoomOut: <path d="M5 12h14" />,
  rotateLeft: <g transform="translate(24 0) scale(-1 1)">{rotationArrow}</g>,
  rotateRight: rotationArrow,
  frame: (
    <>
      <path d="M4 8V5.7A1.7 1.7 0 0 1 5.7 4H8m8 0h2.3A1.7 1.7 0 0 1 20 5.7V8m0 8v2.3a1.7 1.7 0 0 1-1.7 1.7H16m-8 0H5.7A1.7 1.7 0 0 1 4 18.3V16" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  expand: <path d="M4 8V4h4M4 4l5 5m7-5h4v4m0-4-5 5M4 16v4h4m-4 0 5-5m7 5h4v-4m0 4-5-5" />,
  shrink: <path d="M4 4l5 5M5 9h4V5m11-1-5 5m0-4v4h4M4 20l5-5m-4 0h4v4m11 1-5-5m0 4v-4h4" />,
  layers: (
    <>
      <path d="m12 3.8 8.6 4.5-8.6 4.5-8.6-4.5L12 3.8ZM3.4 12l8.6 4.5 8.6-4.5M3.4 15.8l8.6 4.4 8.6-4.4" />
      <path d="m9.5 8.3 2-1 3 1.6" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.7" />
      <path d="M9.45 9.1a2.65 2.65 0 1 1 4.1 2.2c-1 .6-1.55 1-1.55 2.1" />
      <circle cx="12" cy="16.7" r="0.85" fill="currentColor" stroke="none" />
    </>
  ),
  more: (
    <g fill="currentColor" stroke="none">
      <circle cx="5.5" cy="12" r="1.45" />
      <circle cx="12" cy="12" r="1.45" />
      <circle cx="18.5" cy="12" r="1.45" />
    </g>
  ),
  walk: (
    <>
      <path d="M4.8 12.8c0-2.3-1.4-3.4-1.4-5.9 0-2.1 1.3-3.3 3-3.3 2.2 0 3.4 1.6 3.2 4.2-.1 1.8-.9 3.2-1.1 4.8l-3.7.2Zm.5 2.5 3.1-.2.2 1.9a1.6 1.6 0 0 1-3.2.2l-.1-1.9Z" />
      <path d="M15.3 16.1c-.2-1.6-1-3-1.1-4.8-.2-2.6 1-4.2 3.2-4.2 1.7 0 3 1.2 3 3.3 0 2.5-1.4 3.6-1.4 5.9l-3.7-.2Zm.1 2.5 3.1.2-.1 1.9a1.6 1.6 0 0 1-3.2-.2l.2-1.9Z" />
    </>
  ),
};

export function MapControlIcon({ name }: { name: keyof typeof mapControls }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {mapControls[name]}
    </svg>
  );
}

export function MapSaleIcon({ active }: { active: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="im-map-sale-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 4h3.2L8 15.3h11.4l2.15-8.2H6" />
      <path d="M8 15.3 7.2 18.3h12" />
      <circle cx="9" cy="21" r="1" fill="currentColor" stroke="none" />
      <circle cx="18.25" cy="21" r="1" fill="currentColor" stroke="none" />
      {active ? (
        <path className="im-map-cart-mark" d="m10 10.9 2.25 2.2 4.5-4.35" />
      ) : (
        <path
          className="im-map-cart-mark"
          d="m13.25 8.9 1.9 1.9-1.9 1.9-1.9-1.9z"
          fill="currentColor"
          stroke="none"
        />
      )}
    </svg>
  );
}
