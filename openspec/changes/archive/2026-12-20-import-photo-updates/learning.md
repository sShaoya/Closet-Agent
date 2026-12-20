# Learning: import photo updates

Focus: system architecture. Interview on 2026-12-20; answers from memory, then compared with the code.

| Question                                                                                                                        | The user's answer                                                                                                                                  | Gap fixed in the follow-ups                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. You replace a photo but keep its name. Where can the old photo still show, and how does the checksum make each place notice? | The server and the browser cache photos by name; a new name makes them miss the old copy. The chat card, saved on the phone, can't get a new name. | The checksum goes into the web address (`?v=`) and the server copy's name (`138-<v>-480.webp`), not the cloud file, which is replaced under the same key. The cloud itself (the old import skipped the photo) and Claude's matching (uses the server copy) are places too. |
| 2. Why keep the item id instead of deleting and importing again?                                                                | The outfits linked to the item break.                                                                                                              | `outfit_items` uses `ON DELETE CASCADE`: the links are deleted silently. Calendar loses the piece, Stats restarts at 0, eval labels point at nothing.                                                                                                                      |
| 3. Why a SHA-256 checksum, not the "last changed" date?                                                                         | Putting back an older photo: the date says "not newer", so it is skipped.                                                                          | The opposite also happens: a copy or move changes the date but not the content, which would re-upload and re-tag for nothing.                                                                                                                                              |

Principles

- If a name changes whenever the content changes, caches never need to be told anything (content-addressed names).
  A copy saved somewhere that never asks for a fresh name (the chat card) needs a time limit instead.
- Keep identity (the id) apart from content (the photo): other data points at the identity.
- Compare the content itself, not facts about the file.

Files: `closet-agent/pipeline/import_wardrobe.py` (`import_all`), `closet-agent/web/src/lib/wardrobe.ts`
(`photoVersion`, `photoUrl`), `closet-agent/web/src/app/api/photos/[id]/route.ts`.
