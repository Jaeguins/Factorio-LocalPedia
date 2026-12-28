# Factorio Planets · Windows x64

ZIP 전체를 쓰기 가능한 폴더에 풀고 FactorioPlanets.exe를 실행한다. 기본 브라우저에서 http://127.0.0.1:8766/ 이 열린다. 종료하려면 콘솔 창에서 Ctrl+C를 누른다. Python, Node.js, 게임 설치는 필요 없다. EXE와 _internal, data를 함께 보관한다. 새 ZIP에는 개인 팩을 넣지 않는다. 첫 실행 시 설치본에서 팩 만들기로 직접 추출하거나 파일 선택 또는 Drive에서 본인 데이터팩을 가져온다. 기존 실행 폴더에 덮어쓰지 말고 새 폴더에서 실행한다.

## 팩 이전

기본 팩은 data/installed.fpack이다. 기존 저장소를 복사할 때 서버 종료 후 data/projects.sqlite3를 백업한다. 이 배포 ZIP에는 사용자 DB가 없다. 기존 단일 HTML 작업은 원본과 같은 팩에서 JSON 불러오기를 먼저 사용한다.

새 팩 파일을 data에 다른 이름으로 넣고 EXE 위로 끌어 놓으면 새 팩으로 실행된다. 기존 서버를 먼저 종료한다. 팩 이전에서 원본 팩을 선택하고 비교한다. 새 팩에서 계산 가능한 구역에 체크하고 복사한다. 원본은 유지된다. 이후 같은 새 팩을 지정해야 해당 구역이 보인다. 같은 덤프 해시는 프로젝트 하나를 공유한다.

## CLI와 MCP

PowerShell에서 다음 명령을 사용한다. 기본 팩과 다른 경우 각 하위 명령 다음에 --pack과 팩 경로를 넣는다.

```powershell
.\FactorioPlanets.exe catalog search 철판
.\FactorioPlanets.exe agent list
.\FactorioPlanets.exe agent create 기어 --add iron-gear-wheel --target item:iron-gear-wheel=300
.\FactorioPlanets.exe agent solve 1
.\FactorioPlanets.exe mcp
```

MCP 클라이언트의 stdio 서버 설정 예시다. 실제 압축 해제 위치를 사용한다.

```json
{"mcpServers":{"factorio-planets":{"command":"C:\\FactorioPlanets\\FactorioPlanets.exe","args":["mcp"]}}}
```

project로 dump와 revision을 조회한 뒤 create_zone 또는 replace_zone에 전달한다. dry_run을 true로 지정하면 계산만 수행한다. create_zone은 분당 목표, replace_zone은 기존 구역과 같은 초당 목표를 사용한다. GUI와 MCP가 같은 폴더의 팩과 DB를 사용하면 변경이 연동된다.

합산 생산성·속도 보정은 수동이다. 온도, 품질, 행성, 부패 조건은 별도로 확인한다. 이전 검증은 현재 계산 모델에서 확인할 수 있는 조건만 다룬다.
## Google Drive 백업과 복원
[계정 연결 및 동기화 폴더 사용법](DRIVE.md)
