"""Photos in Supabase Storage (the cloud's only copy): shrink wardrobe photos and upload files.

Bucket "closet" (private), keys = the same relative paths the database stores, e.g. "wardrobe/shoes/x.png".
Settings: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, from the environment or closet-agent/.env.cloud.
HTTP with the standard library (urllib): no extra dependency for one POST.
"""

import io
import json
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


# (method, url, body or None, headers) -> (status, response body)
Send = Callable[[str, str, bytes | None, dict[str, str]], tuple[int, bytes]]
WARDROBE_PREFIX = "wardrobe"


def wardrobe_key(name: str) -> str:
    """Where an item's photo sits in the cloud: one flat prefix plus the file name (no folders)."""
    return f"{WARDROBE_PREFIX}/{name}"


def _http(method: str, url: str, data: bytes | None, headers: dict[str, str]) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def _base_and_auth() -> tuple[str, dict[str, str]]:
    load_dotenv(CLOUD_ENV)
    service_key = _setting("SUPABASE_SERVICE_ROLE_KEY")
    return _setting("SUPABASE_URL").rstrip("/"), {"Authorization": f"Bearer {service_key}", "apikey": service_key}


def remove(key: str, send: Send = _http) -> None:
    """Delete one file. Raises UploadError if the cloud refuses (a missing file is not an error)."""
    base, auth = _base_and_auth()
    status, body = send("DELETE", f"{base}/storage/v1/object/{BUCKET}/{quote(key)}", None, auth)
    if not (200 <= status < 300 or status in (400, 404) and b"not found" in body.lower()):
        raise UploadError(f"remove {key}: {status} {body[:200]!r}")


def download(key: str, send: Send = _http) -> bytes:
    """The bytes of one file (a read: changes nothing). Raises UploadError if the cloud refuses."""
    base, auth = _base_and_auth()
    status, body = send("GET", f"{base}/storage/v1/object/{BUCKET}/{quote(key)}", None, auth)
    if not 200 <= status < 300:
        raise UploadError(f"download {key}: {status} {body[:200]!r}")
    return body


def list_keys(prefix: str, send: Send = _http) -> list[str]:
    """Keys of the files directly under `prefix` (folders left out), e.g. ["wardrobe/a.png"]. 1000 per request."""
    base, auth = _base_and_auth()
    keys, offset = [], 0
    while True:
        body = json.dumps({"prefix": prefix, "limit": 1000, "offset": offset}).encode()
        status, res = send("POST", f"{base}/storage/v1/object/list/{BUCKET}", body, {**auth, "Content-Type": "application/json"})
        if not 200 <= status < 300:
            raise UploadError(f"list {prefix}: {status} {res[:200]!r}")
        entries = json.loads(res)
        keys += [f"{prefix}/{e['name']}" for e in entries if e.get("id") is not None]  # folders have no id
        if len(entries) < 1000:
            return sorted(keys)
        offset += 1000
