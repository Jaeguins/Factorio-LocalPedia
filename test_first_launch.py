import json
import tempfile
import threading
import unittest
import zipfile
from io import BytesIO
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from live import server


class FirstLaunch(unittest.TestCase):
    def test_install_once(self):
        buf = BytesIO()
        with zipfile.ZipFile(buf, 'w') as z:
            z.writestr('manifest.json', json.dumps(dict(schema=1, counts={'recipe':0}, dump_sha256='a'*64)))
            z.writestr('catalog.json', '{"recipe":{}}')
        with tempfile.TemporaryDirectory() as tmp:
            pack = Path(tmp)/'installed.fpack'
            with server(pack, Path(tmp)/'test.sqlite3', 0) as http:
                threading.Thread(target=http.serve_forever,daemon=True).start()
                try:
                    root = 'http://' + http.host
                    def install(body):
                        return urlopen(Request(root+'/install',data=body,headers={
                            'Content-Type':'application/octet-stream','Origin':root}),timeout=5)
                    with urlopen(root+'/pack') as r:
                        self.assertEqual(r.status,204)
                    with self.assertRaises(HTTPError):
                        install(b'not a pack')
                    self.assertFalse(pack.exists())
                    with install(buf.getvalue()) as r:
                        self.assertEqual(r.status,200)
                    with self.assertRaises(HTTPError):
                        install(buf.getvalue())
                    self.assertEqual(pack.read_bytes(),buf.getvalue())
                finally:
                    http.shutdown()
