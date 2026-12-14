"""Photos in Supabase Storage (the cloud's only copy): shrink wardrobe photos and upload files.

Bucket "closet" (private), keys = the same relative paths the database stores, e.g. "wardrobe/shoes/x.png".
Settings: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, from the environment or closet-agent/.env.cloud.
HTTP with the standard library (urllib): no extra dependency for one POST.
"""

import io
import os
import urllib.error
import urllib.request
from collections.abc import Callable
from pathlib import Path
from urllib.parse import quote

from dotenv import load_dotenv
from PIL import Image, ImageOps
from vocab import CLOUD_ENV

BUCKET = "closet"
MAX_SIDE = 1200  # the app never shows or sends anything bigger (web/src/lib/photos.ts PHOTO_WIDTHS)

# (url, body, headers) -> (status, response body)
Post = Callable[[str, bytes, dict[str, str]], tuple[int, bytes]]


class UploadError(Exception):
    """The cloud refused an upload."""


def shrink_wardrobe_photo(path: Path) -> bytes:
    """WebP of the photo, longest side at most 1200 px (never enlarged), transparency kept.

    The bytes are WebP even when the key ends in .png: readers detect the format from the bytes."""
    img = ImageOps.exif_transpose(Image.open(path))
    img.thumbnail((MAX_SIDE, MAX_SIDE))  # keeps the aspect ratio, only shrinks
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "A" in img.getbands() or "transparency" in img.info else "RGB")
    out = io.BytesIO()
    img.save(out, "WEBP", quality=85)
    return out.getvalue()


def _http_post(url: str, data: bytes, headers: dict[str, str]) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def _setting(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"{name} missing: add it to closet-agent/.env.cloud (see DEPLOY.md)")
    return value


def upload(key: str, data: bytes, content_type: str, post: Post = _http_post) -> None:
    """Upload (or replace) one file. Raises UploadError if the cloud refuses it."""
    load_dotenv(CLOUD_ENV)
    url = f"{_setting('SUPABASE_URL').rstrip('/')}/storage/v1/object/{BUCKET}/{quote(key)}"
    service_key = _setting("SUPABASE_SERVICE_ROLE_KEY")
    headers = {
        "Authorization": f"Bearer {service_key}",
        "apikey": service_key,
        "Content-Type": content_type,
        "x-upsert": "true",
    }
    status, body = post(url, data, headers)
    if not 200 <= status < 300:
        raise UploadError(f"upload {key}: {status} {body[:200]!r}")
