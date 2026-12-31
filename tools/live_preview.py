"""Local live game preview. Run python3 tools/live_preview.py from the checkout."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import os

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)


def revision():
    # Watch browser inputs, never Blender autosaves or intermediate exports.
    return {
        p.as_posix(): p.stat().st_mtime_ns // 1000000
        for p in [
            Path("preview.html"),
            Path("index.html"),
            *Path().glob("*.css"),
            *Path("js").rglob("*.js"),
            *Path("assets/void").glob("*.glb"),
            *Path("textures").glob("*"),
        ]
        if p.is_file()
    }


class Live(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_GET(self):
        name = urlsplit(self.path).path
        if name == "/__preview.json":
            body = json.dumps(revision(), sort_keys=True).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(ROOT) or any(part.startswith(".") for part in path.relative_to(ROOT).parts):
            return self.send_error(404)
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8871))
    print(f"http://127.0.0.1:{port}/preview.html", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Live).serve_forever()
