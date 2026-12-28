import io
import json
import threading
import unittest
import zipfile
from urllib.error import HTTPError
from urllib.request import urlopen

import pwa


class WebPackage(unittest.TestCase):
    def test_static_bundle_is_data_independent(self):
        files = pwa.assets()
        self.assertEqual(set(files), {'index.html', 'app.webmanifest', 'icon-180.png',
                         'icon-192.png', 'icon-512.png', 'demo.fpack', 'sw.js',
                         'LICENSE.txt', 'NOTICE.txt'})
        self.assertEqual(files, pwa.assets())
        manifest = json.loads(files['app.webmanifest'])
        self.assertEqual(manifest['display'], 'standalone')
        for icon in manifest['icons']:
            self.assertTrue(files[icon['src']].startswith(b'\x89PNG'))
        for pattern in (b'function liveInit', b'function installDrive', b'accounts.google.com',
                        b'projects.sqlite3', b'installed.fpack', b'http://127.0.0.1:8765'):
            self.assertNotIn(pattern, files['index.html'])
        with zipfile.ZipFile(io.BytesIO(files['demo.fpack'])) as z:
            self.assertEqual(set(z.namelist()), {'manifest.json', 'catalog.json'})
            demo = json.loads(z.read('catalog.json'))
            self.assertEqual(set(demo['item']), {'clay','tile','mosaic'})

    def test_browser_server_denies_desktop_and_local_files(self):
        with pwa.server(0) as http:
            threading.Thread(target=http.serve_forever, daemon=True).start()
            try:
                origin = f'http://127.0.0.1:{http.server_port}'
                for path in ['/state','/pack','/drive','/migration','/agent.py','/data/installed.fpack','/../data']:
                    with self.assertRaises(HTTPError) as exc:
                        urlopen(origin+path, timeout=5)
                    self.assertEqual(exc.exception.code, 404)
            finally:
                http.shutdown()
