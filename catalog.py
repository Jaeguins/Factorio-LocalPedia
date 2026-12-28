"""Read-only catalog API shared by the CLI and future UI."""
import hashlib
import json
import os
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

DEFAULT = Path(__file__).resolve().parent / 'data' / 'multiplanet.fpack'
DISPLAY = {'ko', 'en', 'icon', 'localised_name', 'order', 'subgroup'}


def pack_path(path=None):
    return Path(path or os.getenv('FACTORIO_PACK') or DEFAULT).expanduser()


def normalize(text):
    return ''.join(unicodedata.normalize('NFKC', text).casefold().split())


def summary(group, row):
    return dict(group=group, **{k: row[k] for k in ('name','ko','en','hidden') if k in row})


class Catalog:
    def __init__(self, path=None):
        with zipfile.ZipFile(pack_path(path)) as z:
            self.meta = json.loads(z.read('manifest.json'))
            if self.meta['schema'] != 1:
                raise ValueError('지원하지 않는 데이터팩 버전')
            raw = z.read('catalog.json')
        self.id = hashlib.sha256(raw).hexdigest()
        self.db = json.loads(raw)
        if self.meta['counts'] != {g: len(rows) for g, rows in self.db.items()}:
            raise ValueError('카탈로그 개수 불일치')
        self.links = {'produces': defaultdict(set), 'consumes': defaultdict(set)}
        for name, row in self.db['recipe'].items():
            for field, direction in [('ingredients','consumes'), ('results','produces')]:
                for part in row.get(field) or []:
                    self.links[direction][part.get('type','item'), part['name']].add(name)

    def rows(self, group):
        if group not in self.db:
            raise ValueError(f'알 수 없는 그룹 {group}')
        return self.db[group]

    def search(self, query, group=None, hidden=False):
        q = normalize(query)
        if not q:
            raise ValueError('검색어가 비어 있습니다')
        hits = []
        for g in ([group] if group else self.db):
            for name, row in self.rows(g).items():
                if not hidden and row.get('hidden'):
                    continue
                labels = [normalize(row[k]) for k in ('name','ko','en') if row.get(k)]
                rank = min(0 if q == t else 1 if t.startswith(q) else 2 if q in t else 3 for t in labels)
                if rank < 3:
                    hits.append((rank,g,name))
        return [summary(g,self.db[g][n]) for _,g,n in sorted(hits)]

    def recipes(self, direction, name, group=None, hidden=False):
        groups = [g for g in ('item','fluid') if name in self.db.get(g,{}) and group in (None,g)]
        if len(groups) != 1:
            raise ValueError('아이템 또는 유체 ID와 --group을 확인하세요')
        rows = self.db['recipe']
        return [summary('recipe',rows[n]) for n in sorted(self.links[direction].get((groups[0],name),()))
                if hidden or not rows[n].get('hidden')]

    def diff(self, other, group=None):
        changes = []
        for g in ([group] if group else sorted(self.db.keys() | other.db.keys())):
            if g not in self.db and g not in other.db:
                raise ValueError(f'알 수 없는 그룹 {g}')
            a,b = self.db.get(g,{}),other.db.get(g,{})
            for name in sorted(a.keys() | b.keys()):
                if name not in a or name not in b:
                    changes.append(dict(group=g,name=name,change='added' if name in b else 'removed'))
                elif a[name] != b[name]:
                    x,y = a[name],b[name]
                    fields = sorted(k for k in x.keys() | y.keys()
                                    if k not in x or k not in y or x[k] != y[k])
                    changes.append(dict(group=g,name=name,change='display' if DISPLAY.issuperset(fields)
                                        else 'data',fields=fields))
        return changes
