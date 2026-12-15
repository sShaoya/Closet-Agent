"""Shrinking wardrobe photos and uploading them to Supabase Storage, with a fake HTTP transport (no real cloud)."""

import io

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


def test_upload_posts_to_the_closet_bucket_with_the_service_key(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co/")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "svc")
    post = FakePost()
    cloud_storage.upload("wardrobe/shoes/a b.png", b"webp", "image/webp", post=post)
    (call,) = post.calls
    assert call["url"] == "https://proj.supabase.co/storage/v1/object/closet/wardrobe/shoes/a%20b.png"
    assert call["headers"]["Authorization"] == "Bearer svc"
    assert call["headers"]["apikey"] == "svc"
    assert call["headers"]["Content-Type"] == "image/webp"
    assert call["data"] == b"webp"


def test_upload_raises_when_the_cloud_refuses(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "svc")
    with pytest.raises(cloud_storage.UploadError, match="500"):
        cloud_storage.upload("outfits/a.jpg", b"x", "image/jpeg", post=FakePost(500))


def test_upload_says_which_setting_is_missing():
    with pytest.raises(SystemExit, match="SUPABASE_URL"):
        cloud_storage.upload("outfits/a.jpg", b"x", "image/jpeg", post=FakePost())
