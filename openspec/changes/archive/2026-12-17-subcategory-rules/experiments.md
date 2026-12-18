# Experiments (throwaway prompts, nothing saved to the app)

Model claude-haiku-5-5. Test set: all 204 wardrobe photos (folder = right answer for subcategory) and the 119
hand-labeled photos (colors, pattern). Scripts and raw results were in the session scratchpad (not kept).

## Noise baseline, current prompt (2026-12-17)

Two runs, 119 labeled photos: totals identical. Subcategory, category, pattern: 0 photos changed. Main color: 4 photos
changed (3%), all borderline colors (orange/red, orange/yellow, white/brown).

## Subcategory rules

| Version | Subcategory /204 | Run 1 vs run 2 | What changed |
| --- | --- | --- | --- |
| current prompt | 200 | 0 differ | – |
| v1 | 200 | – | first rules; fixed fleece cardigan + work shoe, sent a fleece hoodie and sherpa coat to fleece |
| v2 | 198 | 0 differ | clearer fleece, sandal, jeans; fixed 5, broke 5 (denim shorts → jeans, brushed knit → fleece, parka → rainjacket, work jacket → shirts) |
| v3 | **204** | 0 differ | tighter wording + "short = shorts"; nothing broke. Colors/pattern within noise. |

Lesson: every rule has side effects; only testing on all photos shows them. Limit: rules were written while looking at
these photos, so new clothes are the real test.

Folder fixes the user made during the experiments (score changes from labels, not from Claude): sherpa coat → fleece;
mules stay in sandal (rule added); new photos for the fleece cardigan and white hoodie.

## Rules v3 (text appended to the tagger prompt)

```text
Choose the subcategory by these rules:

UPPER BODY - fabric or function first:
- down = down or puffer fill.
- fleece = synthetic fleece or sherpa fabric, even if cut like a cardigan or coat. Knitted items are sweaters, even if brushed or fuzzy.
- rainjacket = thin waterproof shell. A padded, insulated or wool parka is a coat.
- blazer = tailored suit jacket.
- sweater = knitted.
- A cotton or light sweatshirt-fabric hooded top is a hoodie, not fleece.
Only if none of these fit, use length:
- jacket = hip length or shorter. Includes shirt-style jackets (chore / work jackets with patch pockets) worn over other clothes.
- coat = longer than the hip.

UPPER BODY - other:
- tops = sleeveless camis, tank tops, tube tops, halter tops.
- vest = tailored waistcoat with buttons (not a tank top).
- shirts = woven, collar and buttons down the front, worn as the main top layer.
- t-shirt = knit, short sleeves, no collar.
- jersey = sports team shirt.

LOWER BODY:
- shorts = any trousers that end above the knee, whatever the fabric (denim shorts too).
- jeans = long denim trousers of any color (white or black denim too), usually five pockets and rivets.
- pants = all other long trousers.

SHOES - shape first:
- boots = cover the ankle.
- sandal = open toe or open back: slides, mules, backless clogs.
- running_shoes = athletic / running shoes.
- sneaker = casual canvas or leather sneakers.
- leather_shoes = any other low-cut, closed leather shoe (derbies, loafers, Mary Janes, slip-on flats).
```

## Outfit-photo check (task 4.1, claude-opus-5-5)

8 saved outfits, 32 confirmed items; counted items whose true type was among the detected pieces.

| Run | Without rules | With rules |
| --- | --- | --- |
| 1 | 32/32 | 30/32: chore jacket → coat, backpack missing |
| 2 | 32/32 | 31/32: backpack missing |

Jacket → coat in 1 of 2 runs: noise (the photo ends at the waist, so length can't be seen). The backpack (only its
straps visible) is missing in 2 of 2 runs with the rules: the longer prompt makes Claude list fewer borderline pieces.
The user accepted this (2026-12-17); the fix for partly visible accessories is issue #20, a separate change.
(The check ran 3 times in total, 48 calls: run 1 was run twice by mistake.)

## Eval with the shipped prompt (task 4.2)

`evaluate.py --refresh`, 119 labeled photos, $0.05: subcategory 98.3% → **100%**; main colour 86.6% → 87.4% (+1 photo,
within noise); pattern 95.0% → 95.0%.

## Re-tag of the cloud wardrobe (task 4.3)

204 items tagged again with the shipped prompt ($0.085): subcategory 204/204; same ids, paths and 32 outfit links.
