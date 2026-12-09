"""Optional local data API for an administrator-managed installation.

The public GitHub Pages site does not run this module. Keep private data in
runtime_data/, outside the published website.
"""

import hmac
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DATA_FILE = Path(__file__).parent / "runtime_data" / "user_data.json"
ADMIN_TOKEN = os.environ.get("R2P_ADMIN_TOKEN", "")


class Handler(BaseHTTPRequestHandler):
    def _authorized(self):
        supplied = self.headers.get("Authorization", "")
        expected = f"Bearer {ADMIN_TOKEN}"
        return bool(ADMIN_TOKEN) and hmac.compare_digest(supplied, expected)

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/api/get_user_data":
            return self._json(404, {"error": "not found"})
        if not self._authorized():
            return self._json(403, {"error": "administrator permission required"})
        if not DATA_FILE.exists():
            return self._json(200, {"users": []})
        return self._json(200, json.loads(DATA_FILE.read_text(encoding="utf-8")))

    def do_POST(self):
        if self.path != "/api/update_user_data":
            return self._json(404, {"error": "not found"})
        if not self._authorized():
            return self._json(403, {"error": "administrator permission required"})
        length = int(self.headers.get("Content-Length", "0"))
        if length < 1 or length > 1_000_000:
            return self._json(413, {"error": "invalid request size"})
        try:
            data = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            return self._json(400, {"error": "invalid JSON"})
        DATA_FILE.parent.mkdir(exist_ok=True)
        DATA_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return self._json(200, {"success": True})


if __name__ == "__main__":
    if not ADMIN_TOKEN:
        raise SystemExit("Set R2P_ADMIN_TOKEN before starting the private data API")
    ThreadingHTTPServer(("127.0.0.1", 8002), Handler).serve_forever()
