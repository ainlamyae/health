"""Local server: python -m http.server, plus GitHub Pages' 404.html fallback.

A row's Edit address (nutrition/<name>/) has no file of its own; Pages
answers it with 404.html, and so does this. It also answers part requests (Range),
without which Safari plays no sound file. Usage: python script/serve.py [port]
"""
import http.server
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    # Nothing kept by the browser, so an edited file shows on the next reload.
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_head(self):
        # Never "not modified": another app served on this port leaves files of the same names.
        del self.headers['If-Modified-Since']
        asked = re.fullmatch(r'bytes=(\d+)-(\d*)', self.headers.get('Range', ''))
        path = self.translate_path(self.path)
        if not asked or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        first, last = int(asked[1]), min(int(asked[2] or size - 1), size - 1)
        if first > last:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None
        with open(path, 'rb') as f:
            f.seek(first)
            part = f.read(last - first + 1)
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', f'bytes {first}-{last}/{size}')
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(len(part)))
        self.end_headers()
        return io.BytesIO(part)

    def send_error(self, code, message=None, explain=None):
        if code != 404 or self.command != 'GET':
            return super().send_error(code, message, explain)
        with open(os.path.join(ROOT, '404.html'), 'rb') as f:
            body = f.read()
        self.send_response(404)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Server(http.server.ThreadingHTTPServer):
    # A page asks for some 50 files at once; the default queue of 5 refuses some.
    request_queue_size = 128


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    Server(('', port), Handler).serve_forever()
