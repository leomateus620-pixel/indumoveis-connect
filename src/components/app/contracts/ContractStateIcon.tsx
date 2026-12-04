const marks = {
  elaboracao: "m9 16 1-3 6-6 2 2-6 6-3 1Zm6-8 2 2",
  emitido: "M8 13h10m-4-4 4 4-4 4",
  assinado: "m7.5 15 2.1-3.5c.6-1 1.6-1 1.5.2l-.1 2c-.1 1 .6 1.1 1.2.4l1.5-1.6 1.1 1.5H18M8 17h9",
  cancelado: "m9 10 6 6m0-6-6 6",
} as const;

/** The folded sheet stays recognisable across all four stages. */
export function ContractStateIcon({ state }: { state: keyof typeof marks }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M13 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-2M13 2v4h5l-5-4Z" />
      <path d={marks[state]} />
    </svg>
  );
}
