"""Local JSON-RPC stdio MCP tools. No arbitrary paths accepted in tool calls."""
import argparse
import json
import sys
from agent import options,Store,require,line,zone

def tool(name,desc,props=None,required=()):
    return dict(name=name,description=desc,inputSchema=dict(type='object',properties=props or {},
                required=list(required),additionalProperties=False))

S={'type':'string'}
I={'type':'integer','minimum':0}
TOOLS=[
    tool('search','Search by Korean/English name or ID.',dict(query=S,group=S),['query']),
    tool('lookup','Read one catalog record.',dict(group=S,name=S),['group','name']),
    tool('recipes','Find recipes producing or consuming an item or fluid.',
         dict(direction=dict(enum=['produces','consumes']),name=S,group=S),['direction','name']),
    tool('project','Read current project, pack digest, revision and zero-based zone indices.'),
    tool('solve','Calculate one zone. Rates and flows are per second.',dict(index=I),['index']),
    tool('create_zone','Create from recipe IDs and targets per minute (item:ID or fluid:ID).',
         dict(name=S,recipes=dict(type='array',items=S),per_minute=dict(type='object',additionalProperties={'type':'number'}),
              revision=I,dump=S,dry_run={'type':'boolean'}),['name','recipes','per_minute','revision','dump']),
    tool('replace_zone','Replace one zone from project. Internal targets per second. Check revision first.',
         dict(index=I,zone={'type':'object'},revision=I,dump=S,dry_run={'type':'boolean'}),
         ['index','zone','revision','dump'])
]


def call(store,name,a):
    spec=next(t['inputSchema'] for t in TOOLS if t['name']==name)
    require(set(spec['required'])<=a.keys()<=spec['properties'].keys(),'Invalid arguments')
    for k,v in a.items():
        field=spec['properties'][k]
        if 'enum' in field:
            require(v in field['enum'],k)
        else:
            require(type(v)==dict(string=str,object=dict,array=list,integer=int,boolean=bool)[field['type']],k)
            if type(v)==int:
                require(v>=0,k)
    cat=store.catalog
    if name=='search':
        return cat.search(a['query'],a.get('group'))[:50]
    if name=='lookup':
        return cat.rows(a['group'])[a['name']]
    if name=='recipes':
        return cat.recipes(a['direction'],a['name'],a.get('group'))
    state=store.read()
    if name=='project':
        return state
    p=state['project']
    zones=p['zones']
    if name=='solve':
        return dict(revision=state['revision'],**store.solve(zones[a['index']]))
    require(a['dump']==store.dump and a['revision']==state['revision'],'Reload project before editing')
    if name=='create_zone':
        z=zone(a['name'])
        z['lines']=[line(n) for n in a['recipes']]
        z['targets']={k:v/60 for k,v in a['per_minute'].items()}
        p['active']=len(zones)
        zones.append(z)
    else:
        p['active']=a['index']
        z=a['zone']
        zones[p['active']]=z
    store.validate(p)
    result=store.solve(z)
    zones[p['active']]=result['zone']
    rev=state['revision'] if a.get('dry_run') else store.commit(state['revision'],p)
    return dict(index=p['active'],revision=rev,dry_run=a.get('dry_run',False),**result)


def main():
    parser=argparse.ArgumentParser()
    options(parser)
    a=parser.parse_args()
    store=Store(a.pack,a.store)
    for raw in sys.stdin.buffer:
        response=dict(jsonrpc='2.0',id=None)
        try:
            req=json.loads(raw)
            if 'id' not in req:
                continue
            response['id']=req['id']
            m=req['method']
            args=req.get('params',{})
            if m=='initialize':
                v=args.get('protocolVersion')
                supported=['2024-11-05','2025-03-26','2025-06-18','2025-11-25']
                result=dict(protocolVersion=v if v in supported else supported[-1],
                            capabilities=dict(tools={}),serverInfo=dict(name='factorio-planets',version='0.9.0'))
            elif m=='ping':
                result={}
            elif m=='tools/list':
                result=dict(tools=TOOLS)
            elif m=='tools/call':
                try:
                    value=call(store,args['name'],args.get('arguments',{}))
                    result=dict(content=[dict(type='text',text=json.dumps(value,ensure_ascii=False,allow_nan=False))])
                except Exception as e:
                    result=dict(isError=True,content=[dict(type='text',text=str(e) or 'Invalid tool')])
            else:
                response['error']=dict(code=-32601,message='Method not found')
            if 'error' not in response:
                response['result']=result
        except Exception as e:
            response['error']=dict(code=-32700,message=str(e))
        print(json.dumps(response),flush=True)

if __name__=='__main__':
    main()
