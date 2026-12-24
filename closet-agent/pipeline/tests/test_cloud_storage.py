"""Shrinking wardrobe photos and uploading them to Supabase Storage, with a fake HTTP transport (no real cloud)."""

import io
import json

import cloud_storage
import pytest
from PIL import Image


def _png(tmp_path, w, h, mode="RGBA"):
    path = tmp_path / f"{w}x{h}.png"
    Image.new(mode, (w, h), (10, 20, 30, 0) if mode == "RGBA" else (10, 20, 30)).save(path)
    return path


def test_shrink_large_photo_to_webp_1200_keeping_transparency(tmp_path):
    out = Image.open(io.BytesIO(cloud_storage.shrink_wardrobe_photo(_png(tmp_path, 4000, 2000))))
    assert (out.format, out.size, out.mode) == ("WEBP", (1200, 600), "RGBA")


def test_shrink_tall_photo_limits_the_longest_side(tmp_path):
    out = Image.open(io.BytesIO(cloud_storage.shrink_wardrobe_photo(_png(tmp_path, 1000, 3000))))
    assert out.size == (400, 1200)


def test_shrink_never_enlarges(tmp_path):
    for w, h in [(800, 600), (1200, 1199)]:
        out = Image.open(io.BytesIO(cloud_storage.shrink_wardrobe_photo(_png(tmp_path, w, h))))
        assert out.size == (w, h)


class FakePost:
    """Stands in for the HTTP POST: records each call and answers with `status`."""

    def __init__(self, status=200):
        self.status, self.calls = status, []

    def __call__(self, url, data, headers):
        self.calls.append({"url": url, "data": data, "headers": headers})
        return self.status, b"{}"


def test_upload_posts_to_the_closet_bucket_with_the_secret_key(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co/")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_x")
    post = FakePost()
    cloud_storage.upload("wardrobe/shoes/a b.png", b"webp", "image/webp", post=post)
    (call,) = post.calls
    assert call["url"] == "https://proj.supabase.co/storage/v1/object/closet/wardrobe/shoes/a%20b.png"
    assert call["headers"]["apikey"] == "sb_secret_x"
    assert "Authorization" not in call["headers"]  # sb_secret_ keys aren't JWTs: apikey header only
    assert call["headers"]["Content-Type"] == "image/webp"
    assert call["data"] == b"webp"


def test_upload_raises_when_the_cloud_refuses(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_x")
    with pytest.raises(cloud_storage.UploadError, match="500"):
        cloud_storage.upload("outfits/a.jpg", b"x", "image/jpeg", post=FakePost(500))


def test_upload_says_which_setting_is_missing():
    with pytest.raises(SystemExit, match="SUPABASE_URL"):
        cloud_storage.upload("outfits/a.jpg", b"x", "image/jpeg", post=FakePost())


class FakeSend:
    """Stands in for any HTTP call: records (method, url, body) and answers with `status` and `body`."""

    def __init__(self, status=200, body=b"{}"):
        self.status, self.body, self.calls = status, body, []

    def __call__(self, method, url, data, headers):
        self.calls.append({"method": method, "url": url, "data": data, "headers": headers})
        return self.status, self.body


def _cloud(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_x")


def test_wardrobe_key_is_the_flat_prefix_plus_the_name():
    assert cloud_storage.wardrobe_key("9A1A.png") == "wardrobe/9A1A.png"


def test_remove_deletes_the_object(monkeypatch):
    _cloud(monkeypatch)
    send = FakeSend()
    cloud_storage.remove("wardrobe/upper_body/coat/a b.png", send=send)
    (call,) = send.calls
    assert call["method"] == "DELETE"
    assert call["url"] == "https://proj.supabase.co/storage/v1/object/closet/wardrobe/upper_body/coat/a%20b.png"
    assert call["headers"] == {"apikey": "sb_secret_x"}


def test_remove_raises_when_the_cloud_refuses(monkeypatch):
    _cloud(monkeypatch)
    with pytest.raises(cloud_storage.UploadError, match="500"):
        cloud_storage.remove("wardrobe/a.png", send=FakeSend(500))


def test_list_keys_returns_files_under_a_prefix_not_folders(monkeypatch):
    _cloud(monkeypatch)
    body = b'[{"name": "a.png", "id": "1"}, {"name": "upper_body", "id": null}]'
    send = FakeSend(body=body)
    assert cloud_storage.list_keys("wardrobe", send=send) == ["wardrobe/a.png"]
    (call,) = send.calls
    assert call["method"] == "POST"
    assert call["url"] == "https://proj.supabase.co/storage/v1/object/list/closet"
    assert json.loads(call["data"]) == {"prefix": "wardrobe", "limit": 1000, "offset": 0}


def test_download_gets_the_object_bytes_read_only(monkeypatch):
    _cloud(monkeypatch)
    send = FakeSend(body=b"photo-bytes")
    assert cloud_storage.download("wardrobe/a b.png", send=send) == b"photo-bytes"
    (call,) = send.calls
    assert call["method"] == "GET" and call["data"] is None
    assert call["url"] == "https://proj.supabase.co/storage/v1/object/closet/wardrobe/a%20b.png"


def test_download_raises_when_the_cloud_refuses(monkeypatch):
    _cloud(monkeypatch)
    with pytest.raises(cloud_storage.UploadError, match="download wardrobe/a.png"):
        cloud_storage.download("wardrobe/a.png", send=FakeSend(404, b"not found"))
