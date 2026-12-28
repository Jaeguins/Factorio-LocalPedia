import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit,parse_qs
from drive import Drive,encode,FOLDER


class MockGoogle:
    def __init__(self):
        self.items={}
        self.data={}

    def __call__(self,url,method,body,headers,limit=4_000_000):
        path=urlsplit(url).path
        if path=='/token':
            assert 'code_verifier' in parse_qs(body.decode())
            return encode(dict(access_token='test',expires_in=3600)),{}
        assert headers['Authorization']=='Bearer test'
        if path.endswith('/about'):
            return encode(dict(user=dict(emailAddress='fake@example.invalid'))),{}
        if path.startswith('/upload/'):
            self.meta=json.loads(body)
            return b'',{'Location':'https://www.googleapis.com/session'}
        if path=='/session':
            fid=str(len(self.items)+1)
            self.items[fid]=dict(self.meta,id=fid,size=len(body))
            self.data[fid]=body
            return encode(dict(size=len(body))),{}
        if path.endswith('/files') and method=='POST':
            self.items['1']=dict(json.loads(body),id='1')
            return encode(self.items['1']),{}
        if path.endswith('/files'):
            q=parse_qs(urlsplit(url).query)['q'][0]
            assert 'trashed = false' in q and 'appProperties' in q
            return encode(dict(files=[v for v in self.items.values()
                          if (v.get('mimeType')==FOLDER)==(FOLDER in q)])),{}
        fid=path.split('/')[-1]
        if method=='PATCH':
            assert json.loads(body)=={'trashed':True}
            self.items.pop(fid)
            return b'{}',{}
        return self.data[fid],{}


class DriveTests(unittest.TestCase):
    def setUp(self):
        self.mock=MockGoogle()
        self.d=Drive('127.0.0.1:8765',self.mock)
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        pack=Path(self.temp.name)/'test.fpack'
        pack.write_bytes(b'mock bytes')
        self.server=SimpleNamespace(pack=pack,store=SimpleNamespace(dump='a'*64,
            read=lambda:dict(revision=1,project={'name':'기어'})))
        url=self.d.begin(dict(client_id='test.apps.googleusercontent.com'))['url']
        query=parse_qs(urlsplit(url).query)
        self.assertEqual(query['code_challenge_method'],['S256'])
        self.cb='/oauth/callback?state='+query['state'][0]+'&code=example'
        self.sid=self.d.callback(self.cb)

    def action(self,op,**args):
        return self.d.action(self.sid,dict(op=op,**args),self.server)

    def test_backup(self):
        self.action('create',name='팩토리오')
        for kind,payload in [('project',encode({'name':'기어'})),('pack',b'mock bytes')]:
            r=self.action('upload',kind=kind,folder='1',revision=1)
            fid=r['files'][0]['id']
            self.assertEqual(self.action('download',id=fid,folder='1'),payload)
            self.mock.data[fid]=b'wrong'
            with self.assertRaises(ValueError):
                self.action('download',id=fid,folder='1')
            self.assertFalse(self.action('trash',id=fid,folder='1')['files'])

    def test_bounds(self):
        with self.assertRaises(ValueError):
            self.d.callback(self.cb)
        self.action('create',name='Test')
        with self.assertRaises(ValueError):
            self.action('upload',kind='project',folder='1',revision=0)
        with self.assertRaises(ValueError):
            self.action('trash',id='1',folder='other')
        with self.assertRaises(KeyError):
            self.action('trash',id='outside',folder='1')
        self.action('disconnect')
        self.assertEqual(self.action('status'),{})
