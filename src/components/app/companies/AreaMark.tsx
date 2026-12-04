import { MapPin, Trees, LayoutGrid } from "lucide-react";

const roofs: Record<string, string> = {
  "1": "M2 10 12 4l10 6 M7 18v-6h4v6m3-5h3",
  "3": "M2 10 7 6l5 4 5-4 5 4 M7 14h2m3 0h2m3 0h1",
  "8": "M2 10 8 5h8l6 5 M7 18v-5h10v5",
  "12": "M2 10 7 5l5 5 5-5 5 5 M8 12v6m8-6v6",
  "13": "M2 10Q12 0 22 10 M7 18v-5h10v5",
};
export function AreaMark({ label }: { label: string }) {
  if (!label) return <LayoutGrid size={16} aria-hidden />;
  if (/^área externa/i.test(label)) return <Trees size={16} aria-hidden />;
  const n = label.match(/^Pavilhão\s+(\d+)/i)?.[1];
  if (!n || !roofs[n]) return <MapPin size={16} aria-hidden />;
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={roofs[n]} />
      <path d="M4 11v8h16v-8M2 20h20" />
    </svg>
  );
}
