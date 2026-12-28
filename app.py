import sys
from pathlib import Path
import agent
import live
import mcp_server
import planner

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf8')
    try:
        cmd=sys.argv[1] if len(sys.argv)>1 else ''
        if cmd in ('mcp','agent','catalog'):
            sys.argv.pop(1)
            if cmd=='catalog' and '--pack' not in sys.argv:
                sys.argv[1:1]=['--pack',str(agent.ROOT/'data/installed.fpack')]
            fn={'agent':agent.main,'mcp':mcp_server.main,'catalog':planner.main}[cmd]
            result=fn()
            if cmd=='agent':
                print(agent.json.dumps(result,ensure_ascii=False,allow_nan=False))
        else:
            if cmd.lower().endswith('.fpack'):
                sys.argv.insert(1,'--pack')
            live.main()
    except Exception as e:
        print(agent.json.dumps(dict(error=str(e)),ensure_ascii=False),flush=True)
        if len(sys.argv)==1 and sys.stdin.isatty():
            input('Press Enter to exit')
        sys.exit(1)
