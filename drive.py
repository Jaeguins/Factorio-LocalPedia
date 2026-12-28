"""Per-browser Google Drive sessions. No OAuth credentials are written to disk."""
import base64
import hashlib
import json
import re
import secrets
import threading
import time
from urllib import request, parse, error

from agent import require

API = 'https://www.googleapis.com/drive/v3/'
SCOPE = 'https://www.googleapis.com/auth/drive.file'
FOLDER = 'application/vnd.google-apps.folder'
MARK = 'factorio-planets-v1'
LIMIT = 512 * 1024 * 1024


def encode(value):
    return json.dumps(value,ensure_ascii=False,allow_nan=False).encode()


def transport(url, method='GET', data=None, headers=None, limit=4_000_000):
    req=request.Request(url,data=data,method=method,headers=headers or {})
    try:
        with request.urlopen(req,timeout=180) as res:
            body=res.read(limit+1)
            require(len(body)<=limit,'전송 크기 제한을 초과했습니다.')
            return body,res.headers
    except error.HTTPError as exc:
        raise ValueError(f'Google 요청 실패 ({exc.code}) · 계정, 권한, Drive API 활성화 및 저장 공간을 확인하세요.') from None
    except OSError:
        raise ValueError('Google 연결 실패 · 인터넷 연결을 확인하세요.') from None


class Drive:
    def __init__(self,host,send=transport):
        self.redirect='http://'+host+'/oauth/callback'
        self.send=send
        self.pending={}
        self.sessions={}
        self.lock=threading.Lock()

    def begin(self,client):
        require(isinstance(client,dict) and re.fullmatch(r'[\w.-]+\.apps\.googleusercontent\.com',
                client.get('client_id','')),'데스크톱 앱 OAuth JSON을 선택하세요.')
        state=secrets.token_urlsafe(32)
        verifier=secrets.token_urlsafe(64)
        challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
        params=dict(client_id=client['client_id'],redirect_uri=self.redirect,response_type='code',
                    scope=SCOPE,state=state,code_challenge=challenge,code_challenge_method='S256',
                    prompt='select_account',access_type='online')
        with self.lock:
            self.pending={k:v for k,v in self.pending.items() if v[0]>time.time()}
            self.pending[state]=(time.time()+600,verifier,client)
        return {'url':'https://accounts.google.com/o/oauth2/v2/auth?'+parse.urlencode(params)}

    def callback(self,path):
        q=dict(parse.parse_qsl(parse.urlsplit(path).query))
        with self.lock:
            item=self.pending.pop(q.get('state',''),None)
        require(item and item[0]>time.time() and q.get('code'),'로그인이 취소되었거나 만료되었습니다.')
        _,verifier,client=item
        form=dict(client_id=client['client_id'],client_secret=client.get('client_secret',''),
                  redirect_uri=self.redirect,grant_type='authorization_code',code=q['code'],code_verifier=verifier)
        raw,_=self.send('https://oauth2.googleapis.com/token','POST',parse.urlencode(form).encode(),
                        {'Content-Type':'application/x-www-form-urlencoded'})
        token=json.loads(raw)
        require(SCOPE in token.get('scope',SCOPE).split(),'Drive 파일 권한이 필요합니다.')
        session=Account(token['access_token'],self.send)
        session.email=session.api('about?fields=user(emailAddress)')['user']['emailAddress']
        sid=secrets.token_urlsafe(32)
        with self.lock:
            self.sessions[sid]=(time.time()+int(token['expires_in'])-15,session)
        return sid

    def action(self,sid,req,server):
        op=req['op']
        if op=='login':
            return self.begin(req['client'])
        with self.lock:
            self.sessions={k:v for k,v in self.sessions.items() if v[0]>time.time()}
            if op=='disconnect':
                self.sessions.pop(sid,None)
                return {}
            pair=self.sessions.get(sid)
        if not pair and op=='status':
            return {}
        require(pair,'로그인이 만료되었습니다. 다시 연결하세요.')
        session=pair[1]
        with session.lock:
            return session.action(req,server)


class Account:
    def __init__(self,token,send):
        self.token=token
        self.send=send
        self.lock=threading.Lock()
        self.email=''
        self.folder=None

    def raw(self,url,method='GET',body=None,headers=None,limit=4_000_000):
        return self.send(url,method,body,{'Authorization':'Bearer '+self.token,**(headers or {})},limit)

    def api(self,path,method='GET',obj=None):
        raw,_=self.raw(API+path,method,encode(obj) if obj is not None else None,
                       {'Content-Type':'application/json'})
        return json.loads(raw)

    def listing(self,folder=None):
        query="trashed = false and appProperties has { key='owner' and value='"+MARK+"' }"
        query+=(" and '"+folder+"' in parents" if folder else " and mimeType = '"+FOLDER+"'")
        args=dict(q=query,fields='nextPageToken,files(id,name,size,mimeType,modifiedTime,appProperties)',
                  pageSize=1000,orderBy='modifiedTime desc',spaces='drive')
        files={}
        while True:
            page=self.api('files?'+parse.urlencode(args))
            for f in page.get('files',[]):
                if not folder or f['appProperties'].get('kind') in ('pack','project'):
                    files[f['id']]=f
            if not page.get('nextPageToken'):
                return files
            args['pageToken']=page['nextPageToken']

    def upload(self,name,data,kind):
        require(len(data)<=LIMIT,'파일이 512 MiB를 초과합니다.')
        sha=hashlib.sha256(data).hexdigest()
        obj=dict(name=name,parents=[self.folder],appProperties=dict(owner=MARK,kind=kind,sha256=sha))
        url='https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,sha256Checksum'
        _,h=self.raw(url,'POST',encode(obj),{'Content-Type':'application/json; charset=UTF-8',
                     'X-Upload-Content-Length':str(len(data)),'X-Upload-Content-Type':'application/octet-stream'})
        dest=h['Location']
        require(parse.urlsplit(dest).scheme=='https' and parse.urlsplit(dest).hostname=='www.googleapis.com',
                '업로드 주소를 확인할 수 없습니다.')
        raw,_=self.raw(dest,'PUT',data,{'Content-Type':'application/octet-stream'})
        saved=json.loads(raw)
        require(int(saved['size'])==len(data) and saved.get('sha256Checksum',sha)==sha,'업로드 검증 실패')

    def action(self,r,server):
        op=r['op']
        folders=self.listing()
        if op=='create':
            name=r['name'].strip()
            require(0<len(name)<=100 and not any(f['name']==name for f in folders.values()),'다른 폴더 이름을 입력하세요.')
            f=self.api('files?fields=id,name','POST',dict(name=name,mimeType=FOLDER,appProperties={'owner':MARK}))
            folders[f['id']]=f
            self.folder=f['id']
        elif op=='select':
            require(r['folder'] in folders,'앱에서 만든 폴더를 선택하세요.')
            self.folder=r['folder']
        elif op!='status':
            require(self.folder and self.folder==r['folder'] and self.folder in folders,'폴더를 다시 선택하세요.')
            if op=='upload':
                kind=r['kind']
                require(kind in ('project','pack'),'유형 오류')
                if kind=='pack':
                    require(server.pack.stat().st_size<=LIMIT,'팩 용량 제한 초과')
                    data=server.pack.read_bytes()
                else:
                    state=server.store.read()
                    require(state['revision']==r['revision'],'변경된 생산구역을 확인한 뒤 다시 시도하세요.')
                    data=encode(state['project'])
                stamp=time.strftime('%Y%m%d-%H%M%S')
                suffix='fpack' if kind=='pack' else 'json'
                self.upload(f'FP-{server.store.dump[:12]}-{stamp}-{secrets.token_hex(3)}.{suffix}',data,kind)
            elif op in ('trash','download'):
                f=self.listing(self.folder)[r['id']]
                path='files/'+parse.quote(f['id'],safe='')
                if op=='trash':
                    self.api(path,'PATCH',{'trashed':True})
                else:
                    limit=LIMIT if f['appProperties']['kind']=='pack' else 4_000_000
                    require(int(f['size'])<=limit,'파일 크기 제한 초과')
                    data,_=self.raw(API+path+'?alt=media',limit=limit)
                    require(hashlib.sha256(data).hexdigest()==f['appProperties']['sha256'],'파일 무결성 검사 실패')
                    return data
            else:
                raise ValueError('알 수 없는 작업')
        if self.folder not in folders:
            self.folder=None
        return dict(email=self.email,folders=list(folders.values()),folder=self.folder,
                    files=list(self.listing(self.folder).values()) if self.folder else [])
