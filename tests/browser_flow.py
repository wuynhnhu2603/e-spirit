"""Run the optional browser check with Node, Playwright and a local Chromium browser."""
from contextlib import contextmanager
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
from threading import Thread
import time

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["SECRET_KEY"] = secrets.token_hex(32)
from test_content import ContentAPITests, app


@contextmanager
def fixture_server():
    fixture = ContentAPITests()
    fixture.setUp()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("Test server did not start")
            yield f"http://127.0.0.1:{sock.getsockname()[1]}"
        finally:
            server.should_exit = True
            thread.join(10)
            fixture.tearDown()


if __name__ == "__main__":
    with fixture_server() as url:
        subprocess.run(["node", str(ROOT / "tests/browser_flow.cjs"), url], check=True)

