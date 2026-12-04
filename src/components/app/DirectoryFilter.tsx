import type { ReactNode } from "react";
import "./directory.css";

export function DirectoryFilter({
  label,
  selected,
  onClick,
  icon,
  title,
}: {
  label: string;
  selected: boolean;
  onClick(): void;
  icon: ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      className="directory-filter"
      aria-pressed={selected}
      title={title ?? label}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
