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
      className={`rounded-full px-2.5 py-1 text-xs ${isPrimary ? "bg-neutral-900 text-white" : "border border-neutral-300 bg-white hover:bg-neutral-100"}`}
    >
      {children}
    </button>
  );
}
