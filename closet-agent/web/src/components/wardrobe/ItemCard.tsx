// One wardrobe item: tile + colour dots, warmth, and how often / when it was last worn.
import { Thermometer } from "lucide-react";
import ItemTile from "@/components/shared/ItemTile";
import { shortDate } from "@/lib/dates";
import type { Item, WearStat } from "@/lib/types";
import { photoUrl } from "@/lib/wardrobe";

// Dot colours for the tag colour families (COLOR_FAMILIES in lib/wardrobe.ts).
const SWATCH: Record<string, string> = {
  black: "#111",
  white: "#fff",
  grey: "#9ca3af",
  brown: "#8b5e3c",
  blue: "#2563eb",
  green: "#4d7c0f",
  red: "#b91c1c",
  pink: "#f472b6",
  purple: "#8b5cf6",
  yellow: "#facc15",
  orange: "#f97316",
  metallic: "linear-gradient(135deg,#d4d4d4,#a3a3a3 50%,#fde68a)",
  multicolor: "conic-gradient(#ef4444,#facc15,#22c55e,#3b82f6,#a855f7,#ef4444)",
};

export default function ItemCard({ item, stat }: { item: Item; stat?: WearStat }) {
  const t = item.tags;
  return (
    <ItemTile photoUrl={photoUrl(item, 320)} photoUrl2x={photoUrl(item, 800)} name={t.item_type} title={t.description}>
      <div className="mt-1 flex items-center gap-1">
        {t.colors.map((c) => (
          <span
            key={c}
            title={c}
            className="h-3 w-3 rounded-full border border-neutral-300"
            style={{ background: SWATCH[c] ?? "#ddd" }}
          />
        ))}
        <span className="ml-auto flex items-center text-[10px] text-neutral-400" title="warmth 0–5">
          <Thermometer size={11} />
          {t.warmth}
        </span>
      </div>
      <p className={`mt-1 text-[11px] ${stat ? "text-neutral-600" : "text-neutral-400"}`}>
        {stat?.lastWorn ? `Worn ${stat.count}× · last ${shortDate(stat.lastWorn)}` : "Not worn yet"}
      </p>
    </ItemTile>
  );
}
