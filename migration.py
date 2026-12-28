"""Compare saved production zones with another catalog and copy selected valid zones."""
import copy
import hashlib
import json
from collections import Counter
from agent import Store, require


def assess(source, target, selected=None, expected=None):
    require(source.dump != target.dump, '동일한 덤프입니다. 다른 팩을 선택하세요.')
    old, new = source.read(), target.read()
    token = hashlib.sha256(json.dumps([source.catalog.id,target.catalog.id,old['revision'],
                                       new['revision']]).encode()).hexdigest()
    changes = source.catalog.diff(target.catalog)
    index = {(r['group'],r['name']):r for r in changes}
    rows = []
    for i,z in enumerate(old['project']['zones']):
        refs = {(g,l[f]) for l in z['lines'] for g,f in [('recipe','recipe'),('machine','machine')]}
        refs.update(tuple(k.split(':',1)) for k in set(z['targets']) | set(z['policy']))
        row = dict(index=i,name=z['name'],changes=[index[k] for k in sorted(refs) if k in index],
                   missing=[g+':'+n for g,n in sorted(refs) if n not in target.db[g]])
        try:
            require(not row['missing'],'누락된 참조가 있습니다.')
            target.validate(dict(schema=1,active=0,dump=target.dump,zones=[z]))
            if z['lines']:
                row['after']=target.solve(z)['answer']['counts']
                row['before']=source.solve(z)['answer']['counts']
            elif z['targets']:
                raise ValueError('제작법이 없는 목표')
        except (ValueError,KeyError,TypeError) as e:
            row['error']=str(e)
        rows.append(row)
    report = dict(token=token,sourceRevision=old['revision'],targetRevision=new['revision'],
                  recipes=dict(Counter(r['change'] for r in changes if r['group']=='recipe')),zones=rows)
    if selected is not None:
        require(expected==token,'팩 또는 구역 변경 감지 · 다시 비교하세요.')
        require(selected and len(set(selected))==len(selected) and all(type(i) is int and
                0<=i<len(rows) and 'error' not in rows[i] for i in selected),'이전할 수 없는 구역입니다.')
        project=new['project']
        project['active']=len(project['zones'])
        names={z['name'] for z in project['zones']}
        for i in selected:
            z=copy.deepcopy(old['project']['zones'][i])
            base=z['name']
            j=1
            while z['name'] in names:
                z['name']=f'{base} (이전 {j})'
                j+=1
            names.add(z['name'])
            project['zones'].append(z)
        report['revision']=target.commit(new['revision'],project)
    return report
