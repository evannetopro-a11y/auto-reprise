#!/usr/bin/env python3
"""
AutoReprise Pro — Serveur local
Sert les fichiers statiques + proxifie les appels à l'API Anthropic.
"""
import json, os, ssl, http.server, socketserver, urllib.request, urllib.error, sys

os.chdir(os.path.dirname(os.path.abspath(__file__)))
PORT = 3737

class Handler(http.server.SimpleHTTPRequestHandler):

    def do_OPTIONS(self):
        self.send_response(200)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/api/plaque'):
            # Proxy vers l'API plaque d'immatriculation
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            immat = qs.get('immat', [''])[0]
            token = qs.get('token', [''])[0]
            url = ('https://api.apiplaqueimmatriculation.com/plaque'
                   f'?immatriculation={immat}&token={token}&pays=FR')
            req = urllib.request.Request(url, method='POST')
            ctx = ssl.create_default_context()
            try:
                with urllib.request.urlopen(req, context=ctx) as resp:
                    data, status = resp.read(), resp.status
            except urllib.error.HTTPError as e:
                data, status = e.read(), e.code
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self._cors()
            self.end_headers()
            self.wfile.write(data)
            return
        return super().do_GET()

    def do_POST(self):
        if self.path == '/api/messages':
            length = int(self.headers.get('Content-Length', 0))
            body   = self.rfile.read(length)
            api_key = self.headers.get('x-api-key', '')
            ant_ver = self.headers.get('anthropic-version', '2023-06-01')

            req = urllib.request.Request(
                'https://api.anthropic.com/v1/messages',
                data=body,
                headers={
                    'x-api-key': api_key,
                    'anthropic-version': ant_ver,
                    'content-type': 'application/json',
                },
                method='POST',
            )
            ctx = ssl.create_default_context()
            try:
                with urllib.request.urlopen(req, context=ctx) as resp:
                    data   = resp.read()
                    status = resp.status
            except urllib.error.HTTPError as e:
                data   = e.read()
                status = e.code

            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self._cors()
            self.end_headers()
            self.wfile.write(data)
        else:
            self.send_error(404)

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
        self.send_header('Access-Control-Allow-Headers',
                         'Content-Type,x-api-key,anthropic-version,anthropic-dangerous-direct-browser-calls')

    def log_message(self, fmt, *args):
        pass  # silence logs

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('', PORT), Handler) as httpd:
    print(f'✅  AutoReprise Pro disponible sur http://localhost:{PORT}')
    print('   Appuyez sur Ctrl+C pour arrêter.')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nArrêt du serveur.')
