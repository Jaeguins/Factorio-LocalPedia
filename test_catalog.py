import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch
from catalog import Catalog


class Tests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)/'내 드라이브 테스트.fpack'
        self.db = {'item':{'iron':dict(name='iron',ko='철 판',en='Iron plate')},
                   'recipe':{'make':dict(name='make',results=[dict(name='iron')]),
                             'use':dict(name='use',ingredients=[dict(name='iron')],hidden=True)}}
        self.cat = self.load()

    def load(self):
        with zipfile.ZipFile(self.path,'w') as z:
            z.writestr('manifest.json',json.dumps(dict(schema=1,counts={k:len(v) for k,v in self.db.items()})))
            z.writestr('catalog.json',json.dumps(self.db))
        with patch.dict(os.environ,FACTORIO_PACK=str(self.path)):
            return Catalog()

    def test_search(self):
        for q in ('철판','Iron Plate','iron'):
            self.assertEqual(self.cat.search(q)[0]['name'],'iron')
        self.assertFalse(self.cat.search('use'))

    def test_links(self):
        self.assertEqual(self.cat.recipes('produces','iron')[0]['name'],'make')
        self.assertFalse(self.cat.recipes('consumes','iron'))
        self.assertEqual(self.cat.recipes('consumes','iron',hidden=True)[0]['name'],'use')

    def test_diff(self):
        self.assertFalse(self.cat.diff(self.load()))
        self.db['item']['iron']['ko']='철판'
        self.db['recipe']['make']['energy_required']=5
        del self.db['recipe']['use']
        self.db['recipe']['new']=dict(name='new')
        self.assertEqual([r['change'] for r in self.cat.diff(self.load())],
                         ['display','data','added','removed'])
