"""Offline integrity check. No game files required."""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path
from PIL import Image

def check(ok, context):
    if not ok:
        raise ValueError(context)

def verify(path):
    with zipfile.ZipFile(path) as pack:
        meta = json.loads(pack.read('manifest.json'))
        db = json.loads(pack.read('catalog.json'))
        check(meta['schema']==1, 'schema')
        check(meta['counts']=={k:len(v) for k,v in db.items()}, 'counts')
        icons = set()
        for group,rows in db.items():
            for name,row in rows.items():
                check(row['name']==name,(group,name))
                if row.get('icon'):
                    icons.add(row['icon'])
                if group=='recipe':
                    for field in ('ingredients','results'):
                        for part in row.get(field,[]):
                            check(part['name'] in db[part.get('type','item')],(name,part))
        for key in icons:
            payload = pack.read('icons/'+key+'.png')
            check(hashlib.sha256(payload).hexdigest()==key,key)
            with Image.open(io.BytesIO(payload)) as im:
                im.load()
                check(im.format=='PNG' and im.size==(64,64),key)
        print('Verified',len(icons),'referenced icons and',len(db['recipe']),'recipes')
        check(len(icons)==meta['icons'], 'icon count')
        print('Missing icons:',meta['without_icon'])

if __name__=='__main__':
    verify(Path(sys.argv[1]))

