from __future__ import annotations

import argparse
import socket
import sys
import time
import webbrowser
from pathlib import Path
from threading import Thread
from urllib.error import URLError
from urllib.request import urlopen

import uvicorn


REPO_ROOT = Path(__file__).resolve().parent
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8000


def wait_for_health(url: str, timeout_seconds: float = 30.0) -> None:
    deadline = time.monotonic() + timeout_seconds
    last_error: Exception | None = None

    while time.monotonic() < deadline:
        try:
            with urlopen(url, timeout=2.0) as response:
                if response.status == 200:
                    return
        except URLError as exc:
            last_error = exc
        except Exception as exc:  # pragma: no cover - startup path
            last_error = exc

        time.sleep(0.25)

    raise RuntimeError(f"Backend did not become ready within {timeout_seconds:.0f}s. Last error: {last_error}")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Launch the local Carom Game with pooltool backend.")
    parser.add_argument("--host", default=DEFAULT_HOST, help="Backend host to bind to.")
    parser.add_argument(
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help="Preferred backend port to bind to. If busy, a free port is chosen automatically.",
    )
    parser.add_argument("--no-browser", action="store_true", help="Do not open the browser automatically.")
    return parser.parse_args(argv)


def find_free_port(preferred_port: int, host: str = DEFAULT_HOST) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind((host, preferred_port))
        except OSError:
            probe.bind((host, 0))
            return int(probe.getsockname()[1])
        return preferred_port


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    bind_port = find_free_port(args.port, args.host)
    browser_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
    base_url = f"http://{browser_host}:{bind_port}"
    health_url = f"{base_url}/health"

    if bind_port != args.port:
        print(f"Port {args.port} is busy. Using {bind_port} instead.")

    config = uvicorn.Config(
        "backend.physics_server.main:app",
        host=args.host,
        port=bind_port,
        log_level="info",
        reload=False,
        factory=False,
    )
    server = uvicorn.Server(config)
    server_thread = Thread(target=server.run, daemon=True)
    server_thread.start()

    try:
        wait_for_health(health_url)
    except Exception as exc:
        server.should_exit = True
        server_thread.join(timeout=5.0)
        raise SystemExit(f"Failed to start local backend: {exc}") from exc

    if not args.no_browser:
        webbrowser.open(base_url, new=1, autoraise=True)

    print(f"Carom Game is running at {base_url}")
    print("Press Ctrl+C to stop.")

    try:
        while server_thread.is_alive():
            time.sleep(0.25)
    except KeyboardInterrupt:
        pass
    finally:
        server.should_exit = True
        server_thread.join(timeout=5.0)

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
