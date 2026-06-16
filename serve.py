import os, http.server, socketserver

os.chdir('/Users/imac/Desktop/app')
PORT = 3000

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args): pass

with socketserver.TCPServer(('', PORT), Handler) as httpd:
    httpd.serve_forever()
