// One piece the user wants to wear: the matching clothes as pictures to click. Once the outfit is being made, only the
// chosen one is left.
import ItemTile from "@/components/shared/ItemTile";
import type { PieceRow as Row } from "@/lib/types";

export default function PieceRow({
  row,
  isEditable,
  pick,
  remove,
}: {
  row: Row;
  isEditable: boolean;
  pick: (itemId: number) => void;
  remove?: () => void; // not given for the only piece
}) {
  const options = isEditable ? row.options : row.options.filter((o) => o.id === row.pickedId);

  return (
    <section aria-label={row.name}>
      <div className="mb-1 flex items-center justify-between text-sm">
        <h3 className="font-medium">{row.name}</h3>
        {isEditable && remove && (
          <button
            onClick={remove}
            aria-label={`Leave out ${row.name}`}
            className="min-h-11 px-2 text-xs text-neutral-500 underline"
          >
            Leave out
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 items-start gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => pick(o.id)}
            disabled={!isEditable}
            aria-pressed={o.id === row.pickedId}
            className="group text-left"
          >
            <ItemTile
              photoUrl={o.photoUrl}
              name={o.itemType}
              className={o.id === row.pickedId ? "ring-2 ring-neutral-900" : "group-enabled:group-hover:border-neutral-900"}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
