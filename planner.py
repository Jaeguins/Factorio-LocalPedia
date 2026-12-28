import argparse
import json
import sys
import zipfile
from collections import Counter
from catalog import Catalog


def main():
    p = argparse.ArgumentParser()
    options = argparse.ArgumentParser(add_help=False, argument_default=argparse.SUPPRESS)
    options.add_argument('--pack')
    options.add_argument('--json',action='store_true')
    p.add_argument('--pack')
    p.add_argument('--json',action='store_true')
    sub = p.add_subparsers(dest='cmd',required=True)
    sub.add_parser('info',parents=[options])
    get = sub.add_parser('get',parents=[options])
    get.add_argument('group')
    get.add_argument('name')
    page = argparse.ArgumentParser(add_help=False,parents=[options])
    page.add_argument('--group')
    page.add_argument('--limit',type=int,default=30)
    page.add_argument('--offset',type=int,default=0)
    diff = sub.add_parser('diff',parents=[page])
    diff.add_argument('other')
    page.add_argument('--hidden',action='store_true',help='숨김 항목도 포함')
    sub.add_parser('search',parents=[page]).add_argument('query')
    recipes = sub.add_parser('recipes',parents=[page])
    mode = recipes.add_mutually_exclusive_group(required=True)
    mode.add_argument('--produces')
    mode.add_argument('--consumes')
    a = p.parse_args()
    cat = Catalog(a.pack)
    out = dict(schema=1,catalog_sha256=cat.id,dump_sha256=cat.meta['dump_sha256'])
    if a.cmd == 'info':
        out['result'] = cat.meta
    elif a.cmd == 'get':
        out['result'] = cat.rows(a.group)[a.name]
    else:
        if a.limit < 1 or a.offset < 0:
            raise ValueError('limit >= 1, offset >= 0')
        if a.cmd == 'search':
            rows = cat.search(a.query,a.group,a.hidden)
        elif a.cmd == 'recipes':
            rows = cat.recipes('produces' if a.produces else 'consumes',
                               a.produces or a.consumes,a.group,a.hidden)
        else:
            other = Catalog(a.other)
            rows = cat.diff(other,a.group)
            out.update(other_catalog_sha256=other.id,other_dump_sha256=other.meta['dump_sha256'],
                       counts=dict(Counter(r['change'] for r in rows)))
        out.update(total=len(rows),offset=a.offset,result=rows[a.offset:a.offset+a.limit])
    if a.json or 'total' not in out:
        print(json.dumps(out,ensure_ascii=False,indent=None if a.json else 2))
    else:
        print(f"총 {out['total']}건",out.get('counts',''))
        for r in out['result']:
            print(r['group'],r['name'],r.get('ko') or r.get('en') or r.get('change',''),
                  ','.join(r.get('fields',[])),sep='\t')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    try:
        main()
    except (OSError,ValueError,KeyError,zipfile.BadZipFile) as e:
        print(json.dumps(dict(schema=1,error=str(e)),ensure_ascii=False))
        sys.exit(1)
