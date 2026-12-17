"""Test setup: pipeline modules importable by plain name, and a throwaway Postgres for database tests.

The Postgres is PGlite's socket server (in memory, from web/node_modules), started once per test run on a free port.
Tests never reach the cloud database: `pg_url` overrides DATABASE_URL.
"""

import socket
import subprocess
import sys
import time
from pathlib import Path

import psycopg
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

CLOSET_AGENT = Path(__file__).resolve().parents[2]
NODE = CLOSET_AGENT / ".tools" / "node" / "bin" / "node"
PGLITE_SERVER = CLOSET_AGENT / "web" / "node_modules" / "@electric-sql" / "pglite-socket" / "dist" / "scripts" / "server.js"


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="session")
def pg_server_url():
    port = _free_port()
    # --max-connections: with the default (1), a connection opened right after the last one closed was sometimes
    # dropped, because the server hadn't freed its only slot yet (tests/test_test_database.py).
    proc = subprocess.Popen(
        [str(NODE), str(PGLITE_SERVER), f"--port={port}", "--max-connections=5"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    url = f"postgresql://postgres@127.0.0.1:{port}/postgres?sslmode=disable"
    for _ in range(100):
        try:
            psycopg.connect(url).close()
            break
        except psycopg.OperationalError:
            time.sleep(0.1)
    else:
        proc.kill()
        raise RuntimeError("PGlite socket server did not start")
    yield url
    proc.terminate()
    proc.wait(timeout=10)


@pytest.fixture
def pg_url(pg_server_url, monkeypatch):
    """An empty database (tables dropped) for one test; DATABASE_URL points at it."""
    with psycopg.connect(pg_server_url, autocommit=True) as c:
        c.execute("DROP TABLE IF EXISTS outfit_items, outfits, items")
    monkeypatch.setenv("DATABASE_URL", pg_server_url)
    return pg_server_url


@pytest.fixture(autouse=True)
def no_cloud_keys(monkeypatch, tmp_path):
    """Every test: the real closet-agent/.env.cloud is never read and no cloud setting is set,
    so nothing can reach the real Supabase database or storage."""
    import cloud_storage
    import db

    for module in (db, cloud_storage):
        monkeypatch.setattr(module, "CLOUD_ENV", tmp_path / "no.env.cloud")
    for key in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"):
        monkeypatch.delenv(key, raising=False)
