// The wardrobe page's content (server component, rendered at request time inside the page's <Suspense>).
import { connection } from "next/server";
import CategoryTabs from "@/components/wardrobe/CategoryTabs";
import ItemList from "@/components/wardrobe/ItemList";
import SubcategoryTiles from "@/components/wardrobe/SubcategoryTiles";
import { listItems } from "@/lib/db/items";
import { wearStats } from "@/lib/db/stats";
import type { CategoryGroup } from "@/lib/types";
import { groupItems, isFlatCategory, pickCovers } from "@/lib/wardrobe";
import { taxonomy } from "@/lib/vocab";

export default async function Wardrobe({ searchParams }: { searchParams: PageProps<"/wardrobe">["searchParams"] }) {
  const { category, subcategory } = await searchParams;
  await connection(); // request-time: current database, today's date, random covers
  const tax = await taxonomy();
  const groups = groupItems(await listItems(), tax);
  if (groups.length === 0) {
    return (
      <p className="p-4">
        No items yet. Run <code>import_wardrobe.py</code> in <code>pipeline/</code>.
      </p>
    );
  }
  const group = groups.find((g) => g.category === category) ?? groups[0];
  const sub = group.subcategories.find((s) => s.subcategory === subcategory);
  const isFlat = isFlatCategory(group, tax); // e.g. dress: the taxonomy file lists no subcategories, so no subcategory level

  return (
    <div className="pb-10">
      <CategoryTabs groups={groups} active={group.category} />
      {sub || isFlat ? (
        <ItemList
          group={group}
          items={(sub ?? group.subcategories[0]).items}
          title={sub?.subcategory}
          hasBackLink={!isFlat}
          stats={await wearStats()}
        />
      ) : (
        <SubcategoryTiles group={group} covers={await randomCovers(group)} />
      )}
    </div>
  );
}

// A different cover photo per subcategory on each visit (random values must be picked at request time).
async function randomCovers(group: CategoryGroup) {
  await connection();
  return pickCovers(group);
}
