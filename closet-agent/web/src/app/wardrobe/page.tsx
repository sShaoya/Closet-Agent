// /wardrobe                                       -> first category's subcategory tiles
// /wardrobe?category=accessories                  -> one tile per subcategory (random photo each), or the items
//                                                    directly if the category has no subcategories
// /wardrobe?category=accessories&subcategory=bags -> the items in that subcategory
import { Suspense } from "react";
import Wardrobe from "@/components/wardrobe/Wardrobe";

export default function WardrobePage({ searchParams }: PageProps<"/wardrobe">) {
  return (
    <Suspense fallback={<p className="p-4 text-neutral-500">Loading your wardrobe…</p>}>
      <Wardrobe searchParams={searchParams} />
    </Suspense>
  );
}
