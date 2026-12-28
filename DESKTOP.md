# PC 연동과 개발 안내

## 설치본에서 팩 만들기

게임을 닫고 신뢰하는 모드 구성인지 확인한다. Python 소스 실행은 먼저 `python -m pip install -r requirements.txt`로 Pillow를 설치한다. Start-Live.cmd 또는 Windows 실행판을 열고 **설치본에서 팩 만들기 → 추출 시작**을 선택한다. 기본 경로는 Steam 기본 설치 폴더와 %APPDATA%/Factorio/mods다. 다른 경로는 실행 전에 PowerShell에서 다음과 같이 지정한다.

```powershell
$env:LOCALPEDIA_GAME = 'D:\Games\Factorio'
$env:LOCALPEDIA_MODS = 'D:\Profiles\Factorio\mods'
.\Start-Live.cmd
```

추출기는 임시 복사본에서 Factorio를 실행하고 이미지와 번역을 조합해 검증한다. 기존 팩이 없으면 data/installed.fpack으로 저장하고 새 팩 열기를 제공한다. 이미 있으면 data/LocalPedia-임의값.fpack으로 저장한다. 기존 팩과 DB는 그대로 유지된다. 파일 저장으로 내려받아 웹앱에서 열거나 해당 팩을 --pack 경로로 지정해 실행한다. 추출 중에는 서버를 종료하지 않는다.

## 다른 PC에서 시작하기

Windows에서 Chrome 또는 Edge를 사용합니다. Start-Live.cmd가 Python 3.11 이상을 찾지 못하면 설치 방법을 안내합니다. Y를 입력하면 [공식 다운로드 페이지](https://www.python.org/downloads/windows/)가 열립니다. 설치 후 창을 닫고 Start-Live.cmd를 다시 실행하세요. 웹 화면과 Drive 복원에는 추가 패키지가 필요 없습니다. CLI 또는 MCP에서 생산량까지 계산하려면 Node.js도 설치합니다.

```powershell
git clone https://github.com/Jaeguins/Factorio-LocalPedia.git
cd Factorio-LocalPedia
.\Start-Live.cmd
```

1. 원래 PC에서 **Drive → 데이터팩 저장**과 **전체 생산구역 저장**을 각각 실행해 두세요.
2. 새 PC의 첫 실행 화면에서 **Drive**를 누릅니다. 같은 Google Cloud 프로젝트의 데스크톱 OAuth JSON과 동일한 Google 계정을 사용하거나 동기화된 로컬 폴더를 선택합니다. [연결 안내](DRIVE.md)
3. 백업한 데이터팩 옆 **이 팩으로 시작**을 누릅니다. 이미 내려받은 파일은 첫 화면의 **파일 선택**으로 열 수 있습니다. 처음 가져온 팩은 `data/installed.fpack`에 저장됩니다.
4. 화면이 다시 열리면 **Drive → 구역 추가**로 같은 팩의 생산구역 JSON을 복원합니다. 기존 구역은 유지됩니다. 로컬 JSON은 **생산구역 → 불러오기**를 사용합니다.

서버 주소는 [127.0.0.1:8765](http://127.0.0.1:8765/)입니다. 실행 중에는 콘솔을 유지하고 종료할 때 Ctrl+C를 누르세요. 저장소에 게임 리소스, 데이터팩, 생산구역 DB, OAuth 인증 정보 및 빌드 결과물은 포함하지 않습니다.

[설계 문서](DESIGN.md) · [Windows 배포 및 MCP](PORTABLE.md)

## 단일 HTML 생성

데이터팩을 준비한 뒤 `python make_viewer.py`를 실행합니다. 아래의 단일 HTML은 Drive 및 AI 연동 없이 사용하는 별도 실행 방식입니다.
## 백과사전 실행

FactorioPlanets.html을 Chrome 또는 Edge에서 연다. 이 파일 하나를 다른 PC로 복사해도 된다. 서버와 Python이 필요 없다. / 키로 검색창에 이동하고 Enter로 첫 결과를 연다. 아이템에서 생산·소비 제작법을 고르고 재료나 설비를 클릭해 이동한다. 즐겨찾기는 브라우저의 로컬 저장소를 사용하며 파일 위치나 브라우저에 따라 유지되지 않을 수 있다.

팩 열기는 현재 탭에 적용된다. 내장 팩을 갱신하려면 프로젝트에서 `python make_viewer.py data/installed.fpack`을 실행한다. 작은 viewer.html은 개발 템플릿이다. 생산 설비 목록은 제작 분류만 대조하며 모든 배치·유체 조건을 검증하지 않는다. 생산구역 사용법은 아래에 있다.

## 개발 및 추출

Windows PowerShell에서 프로젝트 루트를 연다. 추출 및 검사에는 Python 3.11 이상과 Pillow가 필요하다.

```powershell
python -m pip install -r requirements.txt
python build_pack.py
python verify_pack.py data/multiplanet.fpack
```

경로 변경은 `python build_pack.py --help` 참고. 기본 입력은 다음과 같다.

- 제작법과 수치는 `../FactorioWIthMods/dump/data-raw-dump.json`에서만 읽는다.
- 이미지와 번역은 같은 모드 이름이면 Steam 기본 설치 경로의 data, 인접 저장소의 extracted, %APPDATA%/Factorio/mods 순으로 우선한다. 다른 프로필은 --base, --extracted, --mods 경로를 각각 지정한다. 신뢰하는 로컬 파일만 사용한다.
- 출력은 `data/multiplanet.fpack`이다. 이 파일 하나에 카탈로그와 PNG가 들어간다. 옆의 issues.json은 추출 중 실패한 이미지 사양별 오류 집계로 열람에 필요하지 않다. 원본 게임 및 모드 리소스가 포함되므로 개인용으로 관리한다.

## 형식 v1

ZIP 안의 manifest.json은 스키마 번호, 덤프 SHA-256, 리소스 후보 버전, 그룹별 건수 및 아이콘 누락 수를 담는다. asset_sources는 활성 모드 목록이 아니다. catalog.json은 그룹 → 내부 이름 → 속성 구조다. item은 아이템 하위 유형을 통합하며 type에는 원래 유형을 유지한다. machine은 조립 기계, 용광로, 로켓 격납고 유형를 모은다. recipe의 ingredients/results는 원본 수량과 확률 등을 유지한다. 생략된 기본값은 아직 정규화하지 않는다.

icon 값이 있으면 icons/<값>.png를 읽는다. 없으면 UI에서 기본 이미지를 사용한다. ko와 en은 정적 번역 후보이고 미등록 이름은 내부 ID를 쓴다. 동적 번역식, 모드 로드 순서에 따른 번역 덮어쓰기, 레이어 배율과 색상은 게임과 다를 수 있다. 원본 덤프와 설치본 버전 일치는 자동 보장하지 않는다.

## 설치본 내보내기와 CLI (2단계)

Python 3.11에서 실행한다. 조회에는 별도 패키지가 필요 없다. 설치본 내보내기에는 Pillow와 로컬 Factorio Windows 설치본이 필요하다.

```powershell
python export_installed.py --out data/installed-next.fpack
python planner.py --pack data/installed.fpack info --json
python planner.py search 철판 --group item
python planner.py recipes --produces iron-plate --json
python planner.py recipes --consumes water --group fluid --hidden --limit 10 --offset 0
python planner.py get recipe iron-plate --json
python planner.py diff data/installed.fpack --group recipe --json
python -m unittest -v
```

설치본 내보내기는 --game 설치 루트와 --mods 모드 폴더를 받는다. 작업 폴더에 모드 전체를 복사할 여유 공간이 필요하다. 임시 설정으로 게임의 --dump-data를 실행하므로 신뢰하는 모드만 사용한다. 설치본의 활성 목록, 게임 버전, 설정 파일 해시는 manifest.profile에 기록한다. 설정 파일 해시는 의미상 동일한 설정도 파일 내용에 따라 달라질 수 있다. 새 이름으로 출력하고 기존 팩을 덮어쓰지 않는다. 번역과 아이콘은 모드 폴더의 리소스 후보에서 읽으므로 여러 버전이 함께 있으면 실제 로드 순서와 다를 수 있다.

조회 팩 우선순위는 --pack, 환경 변수 FACTORIO_PACK, 기본 data/multiplanet.fpack 순이다. 검색은 공백과 대소문자를 무시한다. recipes는 내부 ID로 조회한다. --hidden은 숨김 항목을 포함하고 diff는 항상 전체를 비교한다. 목록 기본값은 30개이며 total은 전체 건수다. get은 숨김 여부와 관계없이 상세 레코드를 반환한다. JSON은 UTF-8이다.

diff는 선택한 팩에서 인수로 준 팩으로 바뀐 내용을 표시한다. added, removed, display(표시 필드만 변경), data(그 외 변경 포함)로 구분한다. 스키마에 수록된 필드만 비교한다. 두 팩에서 get으로 상세 수치를 대조할 수 있다. catalog_sha256은 표시 정보가 포함된 카탈로그의 식별자다. dump_sha256은 원본 덤프의 식별자다.

### 10단계 예정 · 로컬 동기화 폴더

아래 경로는 예시다. Google Drive 등의 데스크톱 동기화 프로그램에서 해당 파일을 오프라인에도 사용할 수 있게 설정한 뒤 실제 경로를 지정한다.

```powershell
$env:FACTORIO_PACK = 'G:\내 드라이브\Factorio\installed.fpack'
python planner.py search 철판
Remove-Item Env:FACTORIO_PACK
```

인증이나 업로드는 동기화 프로그램이 맡는다. PC별로 새 파일명을 쓰고 동기화가 끝난 뒤 팩을 전환한다. 읽기 전용 조회는 원본을 수정하지 않는다. 편집 가능한 프로젝트의 다중 PC 충돌 병합은 아직 지원하지 않는다.


## 생산구역 사용법 (4~6단계 실행판)

1. FactorioPlanets.html을 열고 상단 생산구역을 선택한다. 처음에는 전자 회로 분당 60개 예제가 열린다.
2. 새 구역을 만들고 이름을 입력한다. 제작법 찾기를 누르고 원하는 제작법을 검색한 다음 상세에서 생산구역에 추가한다. 첫 산출물의 기본 목표는 초당 1개다.
3. 목표량, 초당·분당 단위 및 설비를 변경한다. 입력을 마치고 다른 곳을 클릭하면 다시 계산한다. 외부 공급 목록에서 원하는 제작법을 고른 뒤 구역에서 생산을 눌러 중간재를 연결한다.
4. 고정 대수는 해당 대수를 전부 가동하는 제약이다. 빈칸으로 두면 솔버가 정한다. 속도 +50%는 50으로 입력한다. 설치 대수는 각 행의 필요 대수를 올림한다. 잉여 허용을 끄면 모든 부산물을 소비하거나 목표로 지정해야 한다.
5. 물질별 자동 공급은 선택한 제작법에서 순생산되지 않는 물질에만 허용한다. 공급 허용으로 중간재 외부 유입도 허용할 수 있다. 목표물 자체의 공급은 금지한다. 완전 균형은 해당 물질의 공급 및 잉여를 모두 막는다.
6. 브라우저 저장은 파일 위치와 브라우저 설정에 영향을 받는다. JSON 저장으로 전체 구역을 백업한다. 불러오기는 같은 원본 덤프의 구역을 기존 목록 뒤에 추가한다.

검증 명령은 node check_matrix.cjs, python check_viewer.py, python -m unittest다. 브라우저 검사는 Chrome 설치 경로를 사용한다.

## 7단계 · AI 실시간 연동

Start-Live.cmd를 실행하고 http://127.0.0.1:8765/ 에서 생산구역을 연다. 서버 창에서 Ctrl+C로 종료한다. Python 3.11과 AI 계산용 Node.js가 필요하다. 단일 HTML의 브라우저 저장소는 연동 모드와 독립적이다. 기존 작업은 HTML에서 JSON 저장 후 연동 화면에서 불러온다. 같은 덤프만 허용하며 기존 구역 뒤에 추가한다.

기본 팩은 data/installed.fpack, 공유 DB는 data/projects.sqlite3이다. 다른 팩이나 DB를 쓰려면 live.py와 agent.py 양쪽에서 --pack 및 --store를 같은 값으로 지정한다. 저장소는 원본 덤프 SHA-256별로 구분한다. 일반 검색용 planner.py는 기본 팩이 다르므로 연동 자료를 찾을 때 --pack data/installed.fpack을 지정한다.

```powershell
python agent.py list
python agent.py create "기어" --add iron-gear-wheel --add iron-plate --target item:iron-gear-wheel=300 --dry-run
python agent.py create "기어" --add iron-gear-wheel --add iron-plate --target item:iron-gear-wheel=300
python agent.py get 1
python agent.py edit 1 --revision 1 --target item:iron-gear-wheel=600 --line 0 --speed 50
python agent.py solve 1
python check_live.py
```

구역 및 행 번호는 0부터 시작한다. 위 숫자는 예시다. get 또는 list에서 현재 revision과 구역 번호를 읽고 edit에 반영한다. 충돌 오류가 나면 다시 조회하여 변경 내용을 검토한다. --target은 분당 단위이고 =remove로 제거한다. --remove는 행 번호, --fixed는 대수 또는 auto, --surplus는 yes/no이다. --file은 get 응답의 zone 객체만 담은 UTF-8 JSON 경로 또는 표준 입력(-)을 받는다. 내부 targets 및 계산 결과 rates/flows는 초당 값이다. counts는 각 행의 필요 대수다. 편집 시 계산이 불가능하면 CLI는 저장하지 않는다. solve는 읽기 전용이다. create와 edit의 성공 시 해당 구역이 활성화된다.

GUI는 약 0.65초 간격으로 조회한다. 입력 중에는 포커스를 옮긴 뒤 적용한다. 충돌 시 로컬 편집본을 JSON으로 보존하고 새로고침한다. 전체 리비전이 DB에 누적되며 자동 정리되지 않는다. 로컬 사용자 전용이며 포트 외부 공개를 전제로 하지 않는다.
## 8단계 · 팩 이전

연동 화면에서 팩 이전을 연다. 현재 실행 중인 팩이 대상이다. 같은 폴더에 둔 원본 .fpack을 선택하면 제작법 차이, 참조 누락, 설비 변경, 구역별 재계산 결과를 표시한다. 원본 구역과 대상의 기존 구역을 유지하고 선택한 구역을 새 리비전에 추가한다. 비교 후 양쪽 리비전이나 카탈로그가 바뀌면 다시 비교한다. 원본 프로젝트가 HTML에만 있다면 그 팩으로 연동 서버를 시작하고 JSON을 불러와 같은 DB에 저장해 둔다. 새 설치본을 내보낼 때 기존 팩을 유지하고 새 이름으로 저장한다.

## 9단계 · Windows 실행판과 MCP

[실행 및 MCP 설정](PORTABLE.md)을 참고한다. 개발 폴더의 GUI와 같은 DB를 사용할 때는 MCP command에 python.exe의 절대 경로, args에는 mcp_server.py의 절대 경로를 넣는다. 배포 EXE의 mcp 명령 기본 DB는 배포 폴더 안에 있다. 다른 경로는 --store로 명시한다. 연결할 클라이언트 설정은 자동으로 변경하지 않는다.

빌드 환경은 Windows x64 Python 3.11이다. python -m pip install --target .builddeps pyinstaller==6.22.3 quickjs-ng==0.18.0.2 실행 후 python build_portable.py로 빌드한다. 실제 사용자 DB가 들어 있는 폴더와 빌드 폴더는 분리한다. python check_portable.py로 PATH에서 Python과 Node.js를 제외한 자식 프로세스에서 MCP, 재계산, 이전, 중복 적용 거부를 확인한다. python check_live.py는 브라우저의 무채색 테마 및 팩 비교와 양방향 동기화를 검사한다.
## 10단계 · Google Drive
[연결과 복원 절차](DRIVE.md) · 연동 모드 및 Windows 실행판에서 지원한다.
