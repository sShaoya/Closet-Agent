"""The throwaway test database (conftest.py) itself: database tests must not fail because of it."""

import psycopg


def test_back_to_back_connections_are_never_dropped(pg_server_url):
    # Bug: with PGlite's default of 1 connection, a new connection opened right after the last one closed was
    # sometimes dropped ("server closed the connection unexpectedly"), about 1 in 100, so random tests failed.
    failures = 0
    for _ in range(300):
        try:
            with psycopg.connect(pg_server_url, autocommit=True) as c:
                c.execute("SELECT 1")
        except psycopg.OperationalError:
            failures += 1
    assert failures == 0
