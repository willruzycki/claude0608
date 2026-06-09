#!/usr/bin/env python3
"""Dead-simple static server for the built dist/ (no vite/esbuild in the path).

Serves the production bundle with correct MIME types for ES modules and a SPA
fallback. /api/holdings has no file here, so it falls back to index.html; the
client then transparently uses the bundled demo fixtures.
"""
import http.server
import socketserver
import socket
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")
PORT = 5173


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        "": "application/octet-stream",
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".map": "application/json",
        ".ico": "image/x-icon",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        full = os.path.join(ROOT, path.lstrip("/"))
        # SPA fallback: anything that isn't a real asset file -> index.html
        if path != "/" and not os.path.isfile(full):
            self.path = "/index.html"
        return super().do_GET()


class DualStackServer(socketserver.TCPServer):
    allow_reuse_address = True
    address_family = socket.AF_INET6

    def server_bind(self):
        # Accept both IPv4 and IPv6 (so localhost works whether it resolves to
        # 127.0.0.1 or ::1).
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


with DualStackServer(("::", PORT), Handler) as httpd:
    print(f"serving dist on http://localhost:{PORT}")
    httpd.serve_forever()
