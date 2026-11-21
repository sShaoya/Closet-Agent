// Small pill button on the outfit review card.
export default function ReviewButton({
  children,
  onClick,
  isPrimary,
}: {
  children: React.ReactNode;
  onClick: () => void;
  isPrimary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${isPrimary ? "bg-neutral-900 text-white" : "border border-neutral-300 bg-white hover:bg-neutral-100"}`}
    >
      {children}
    </button>
  );
}
