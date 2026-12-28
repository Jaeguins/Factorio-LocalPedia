"""Shared local project store and agent commands."""
import argparse
import json
import math
import sqlite3
import subprocess
import sys
from contextlib import closing
from pathlib import Path

from catalog import Catalog

ASSETS = Path(__file__).resolve().parent
FROZEN = getattr(sys, 'frozen', False)
ROOT = Path(sys.executable).parent if FROZEN else ASSETS


def require(ok, message):
    if not ok:
        raise ValueError(message)


def line(recipe):
    return dict(recipe=recipe, machine='', speed=0, productivity=0, fixed=None)


def zone(name):
    return dict(name=name, lines=[], targets={}, policy={}, unit=60, surplus=True)


class Store:
    def __init__(self, pack, path):
        self.path = path
        self.catalog = Catalog(pack)
        self.db = self.catalog.db
        self.dump = self.catalog.meta['dump_sha256']
        first = zone('첫 생산구역')
        with closing(sqlite3.connect(path)) as c, c:
            c.execute('CREATE TABLE IF NOT EXISTS revisions (pack TEXT, rev INTEGER, body TEXT, PRIMARY KEY(pack,rev))')
            p = dict(schema=1, dump=self.dump, active=0, zones=[first])
            c.execute('INSERT OR IGNORE INTO revisions VALUES(?,?,?)', (self.dump, 0, json.dumps(p)))

    def read(self, since=None):
        with closing(sqlite3.connect(self.path)) as c:
            rev, body = c.execute('SELECT rev,body FROM revisions WHERE pack=? ORDER BY rev DESC LIMIT 1',
                                  (self.dump,)).fetchone()
        return dict(revision=rev, project=None if since == rev else json.loads(body))

    def validate(self, p):
        def num(v):
            return type(v) in (float, int) and math.isfinite(v) and v >= 0
        require(p['schema']==1 and p['dump']==self.dump, '데이터팩 불일치')
        require(isinstance(p['zones'], list) and type(p['active']) is int and
                0 <= p['active'] < len(p['zones']), '활성 구역 오류')
        for z in p['zones']:
            require(isinstance(z['name'], str) and z['name'].strip() and z['unit'] in (1,60)
                    and type(z['surplus']) is bool, '구역 설정 오류')
            for k in set(z['targets']) | set(z['policy']):
                group, _, name = k.partition(':')
                require(group in ('item','fluid') and name in self.db[group], '알 수 없는 물질 '+k)
            require(all(num(x) for x in z['targets'].values()) and all(x in
                    ('auto','internal','import','exact') for x in z['policy'].values()), '목표량 또는 정책 오류')
            require(isinstance(z['lines'],list), '제작법 목록 오류')
            for l in z['lines']:
                r = self.db['recipe'][l['recipe']]
                m = l['machine']
                if m:
                    machine = self.db['machine'][m]
                    require(set(r.get('categories') or [r.get('category','crafting')]).intersection(
                        machine.get('crafting_categories',[])), '설비 분류 불일치')
                require(type(m) is str and type(l['speed']) in (float,int) and math.isfinite(l['speed'])
                        and l['speed'] > -100 and num(l['productivity']) and
                        (l['fixed'] is None or num(l['fixed'])), '설비 설정 오류')

    def commit(self, rev, project):
        self.validate(project)
        body = json.dumps(project, ensure_ascii=False, allow_nan=False)
        require(len(body.encode()) < 4_000_000, '프로젝트 크기 초과')
        with closing(sqlite3.connect(self.path)) as c, c:
            c.execute('BEGIN IMMEDIATE')
            current = c.execute('SELECT max(rev) FROM revisions WHERE pack=?',(self.dump,)).fetchone()[0]
            require(current == rev, '변경 충돌 · 최신 리비전 '+str(current))
            c.execute('INSERT INTO revisions VALUES(?,?,?)',(self.dump,rev+1,body))
        return rev+1

    def solve(self, z):
        require(z['lines'], '제작법을 추가하세요')
        recipes = {l['recipe']:self.db['recipe'][l['recipe']] for l in z['lines']}
        payload = dict(zone=z,db=dict(recipe=recipes,machine=self.db['machine']))
        if FROZEN:
            import quickjs
            ctx = quickjs.Context()
            ctx.set_time_limit(15)
            ctx.set_memory_limit(128*1024**2)
            for f in ('package/dist/solver.global.js','matrix.js','plan_core.js'):
                ctx.eval((ASSETS/f).read_text(encoding='utf8'))
            ctx.set('payload',json.dumps(payload))
            try:
                return json.loads(ctx.eval("""
                  const {db,zone:request}=JSON.parse(payload)
                  const entries=Object.values,title=r=>r.ko||r.name
                  const categories=r=>r.categories||[r.category||'crafting']
                  for(const l of request.lines)if(!l.machine)l.machine=makeLine(l.recipe).machine
                  JSON.stringify({zone:request,answer:calculate(request)})
                """))
            except quickjs.JSException as e:
                raise ValueError(str(e).splitlines()[0]) from e
        proc = subprocess.run(['node', str(ROOT/'solve.cjs')], input=json.dumps(payload).encode(),
                              capture_output=True, timeout=25, check=True)
        result = json.loads(proc.stdout)
        if 'error' in result:
            raise ValueError(result['error'])
        return result


def options(parser):
    parser.add_argument('--pack',type=Path,default=ROOT/'data/installed.fpack')
    parser.add_argument('--store',type=Path,default=ROOT/'data/projects.sqlite3')


def main():
    parser = argparse.ArgumentParser(description='생산구역 조회·생성·수정·계산 (JSON)')
    options(parser)
    sub = parser.add_subparsers(dest='cmd',required=True)
    sub.add_parser('list')
    for cmd in ['create','edit','solve','get']:
        p = sub.add_parser(cmd)
        p.add_argument('zone',help='새 이름 또는 기존 구역 번호(0부터 시작)')
        if cmd in ('solve','get'):
            continue
        p.add_argument('--add',action='append',default=[],metavar='RECIPE')
        p.add_argument('--target',action='append',default=[],metavar='item:ID=분당수량')
        p.add_argument('--file',type=Path,help='전체 구역 JSON으로 교체, - 는 표준 입력')
        p.add_argument('--dry-run',action='store_true')
        p.add_argument('--revision',type=int,required=cmd=='edit')
        p.add_argument('--name')
        p.add_argument('--line',type=int)
        p.add_argument('--machine')
        p.add_argument('--speed',type=float)
        p.add_argument('--productivity',type=float)
        p.add_argument('--fixed',help='대수 또는 auto')
        p.add_argument('--remove',type=int)
        p.add_argument('--surplus',choices=['yes','no'])
    a = parser.parse_args()
    store = Store(a.pack,a.store)
    state = store.read()
    project = state['project']
    rev = state['revision']
    result = dict(revision=rev,dump=store.dump)
    zones = project['zones']
    if a.cmd=='list':
        return dict(result,active=project['active'],zones=[z['name'] for z in zones])
    if a.cmd=='create':
        idx = len(zones)
        zones.append(zone(a.zone))
    else:
        idx = int(a.zone)
        require(0<=idx<len(zones),'구역 번호 오류')
    z = zones[idx]
    if a.cmd=='get':
        return dict(result,index=idx,zone=z)
    if a.cmd=='solve':
        return dict(result,index=idx,**store.solve(z))
    require(a.revision is None or a.revision==rev, '변경 충돌 · 최신 리비전 '+str(rev))
    if a.file:
        z = json.loads(sys.stdin.buffer.read() if str(a.file)=='-' else a.file.read_bytes())
        zones[idx] = z
    project['active'] = idx
    if a.name:
        z['name'] = a.name
    if a.surplus:
        z['surplus'] = a.surplus=='yes'
    if a.remove is not None:
        require(0<=a.remove<len(z['lines']),'삭제 행 번호 오류')
        z['lines'].pop(a.remove)
    z['lines'].extend(line(n) for n in a.add)
    for target in a.target:
        k,v = target.rsplit('=',1)
        if v=='remove':
            z['targets'].pop(k)
        else:
            z['targets'][k] = float(v)/60
    if any(x is not None for x in (a.machine,a.speed,a.productivity,a.fixed)):
        require(a.line is not None and 0<=a.line<len(z['lines']),'--line 행 번호 필요')
        l = z['lines'][a.line]
        for field in ('machine','speed','productivity'):
            if getattr(a,field) is not None:
                l[field] = getattr(a,field)
        if a.fixed is not None:
            l['fixed'] = None if a.fixed=='auto' else float(a.fixed)
    store.validate(project)
    if z['lines']:
        solved = store.solve(z)
        zones[idx] = solved['zone']
        result.update(solved)
    else:
        require(not z['targets'],'목표에 맞는 제작법이 필요합니다')
        result.update(zone=z,answer=None)
    if not a.dry_run:
        result['revision'] = store.commit(rev, project)
    return dict(result,index=idx,dry_run=a.dry_run)


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf8')
    try:
        print(json.dumps(main(),ensure_ascii=False,allow_nan=False))
    except (ValueError,TypeError,KeyError,AttributeError,OSError,sqlite3.Error,subprocess.SubprocessError) as e:
        print(json.dumps(dict(error=str(e)),ensure_ascii=False))
        sys.exit(1)
