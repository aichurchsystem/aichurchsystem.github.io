"""시험용 정적 서버 — 물음표 뒤(?go=snote)를 그대로 둔다.
   파이썬 기본 서버는 폴더 주소를 /journal/ 로 301 돌리며 쿼리를 버려서
   실제 GitHub Pages 와 다른 결과가 나온다."""
import os, json, threading, mimetypes
import http.server
import socketserver

ROOT = '/workspace/work/Church'


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        from urllib.parse import urlsplit, unquote
        u = urlsplit(self.path)
        p = unquote(u.path)
        fp = os.path.join(ROOT, p.lstrip('/'))
        if p.endswith('/') or os.path.isdir(fp):
            fp = os.path.join(fp, 'index.html')
        if not os.path.isfile(fp):
            self.send_error(404)
            return
        data = open(fp, 'rb').read()
        ctype = mimetypes.guess_type(fp)[0] or 'application/octet-stream'
        if fp.endswith('.js'):
            ctype = 'application/javascript; charset=utf-8'
        elif fp.endswith('.json'):
            ctype = 'application/json; charset=utf-8'
        elif fp.endswith('.html'):
            ctype = 'text/html; charset=utf-8'
        elif fp.endswith('.css'):
            ctype = 'text/css; charset=utf-8'
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', 0), Handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{httpd.server_address[1]}'
