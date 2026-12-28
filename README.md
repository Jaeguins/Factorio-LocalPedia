# Factorio LocalPedia

**모드팩 전용 제작법 백과사전과 생산 계산기** · PC와 모바일에서 같은 데이터팩을 열고 오프라인으로 계산합니다.

Factorio LocalPedia is an unofficial, offline-first recipe browser and production planner for personal Factorio mod packs. The browser app runs without a game installation. The optional desktop companion provides export, CLI and MCP tools.

## 1분 체험

Python 3.11 이상으로 아래 명령을 실행합니다. PWA에는 외부 패키지나 게임 설치가 필요하지 않습니다.

```sh
git clone https://github.com/Jaeguins/Factorio-LocalPedia.git
cd Factorio-LocalPedia
python pwa.py
```

Windows에서는 **Start-PWA.cmd**를 더블클릭해도 됩니다. [로컬 앱](http://localhost:8770/)에서 **예제로 시작**을 누르세요. 예제는 게임 자료를 사용하지 않는 작은 도예 공장입니다.

1. **생산구역 → 제작법 찾기**에서 모자이크를 선택해 구역에 추가합니다.
2. 외부 공급의 타일 옆 **구역에서 생산**을 선택합니다.
3. 분당 모자이크 60개를 만들려면 타일 180개와 점토 360개가 필요한지 확인합니다.

## 어떤 방식으로 실행할까요?

| 기능 | 공용 PWA | PC 연동 모드 |
|---|---|---|
| 실행 | `Start-PWA.cmd` 또는 `python pwa.py` | `Start-Live.cmd` 또는 `python live.py` |
| 기본 주소 | [localhost:8770](http://localhost:8770/) | [127.0.0.1:8765](http://127.0.0.1:8765/) |
| 제작법 탐색, 설비 수, 순환·부산물 계산 | 지원 | 지원 |
| 작업 저장 | 기기별 IndexedDB | 팩별 로컬 SQLite |
| 데이터 교환 | 파일 선택, JSON 저장, 지원 기기의 공유 메뉴 | 파일, Google Drive, 팩 이전 |
| 에이전트 편집과 실시간 반영 | 제공하지 않음 | CLI 및 MCP |
| 서버 종료 후 재실행 | 오프라인 준비 완료 후 가능 | 서버 실행 필요 |

[안드로이드·iOS 설치와 검증 범위](PWA.md) · [PC 구성과 CLI](DESKTOP.md) · [Drive](DRIVE.md) · [MCP 및 Windows 빌드](PORTABLE.md) · [설계](DESIGN.md)

## 내 모드팩으로 시작하기

게임이 설치된 Windows PC에서 활성 모드를 확인하고 실행합니다. 현재 프로필을 임시 폴더로 복사하므로 여유 공간이 필요합니다. 기존 파일을 덮어쓰지 않습니다.

```powershell
python -m pip install -r requirements.txt
python export_installed.py --out data/installed.fpack
```

PWA의 **내 기기 → 팩 가져오기**에서 .fpack을 선택합니다. PC와 휴대폰에서 같은 팩을 쓰려면 본인 기기로 파일을 옮긴 다음, 생산구역에서 JSON을 저장하고 다른 기기에서 불러옵니다. 같은 원본 덤프의 구역만 가져올 수 있습니다. 기기 간 변경은 자동 병합되지 않습니다.

계산기는 선택한 제작법으로 정상상태 물질수지를 풉니다. 확률 산출물은 기대값을 사용합니다. 모듈·연구 효과는 합산 보정값으로 직접 입력합니다. 온도, 품질, 부패, 행성 조건과 초기 투입량은 계산에서 제외됩니다.

## 소스와 데이터의 범위

원본 프로젝트 코드는 [MIT](LICENSE)입니다. 포함된 솔버에는 [별도 조건](THIRD_PARTY.md)이 적용됩니다. Factorio는 Wube Software의 게임이며 이 프로젝트는 비공식 도구입니다. 게임과 모드의 그래픽, 번역, 덤프와 사용자 백업은 이 프로젝트의 MIT 적용 대상에서 제외됩니다. [Factorio 이용 조건](https://factorio.com/terms-of-service) 및 개별 모드의 라이선스를 확인하세요.

현재 공개 호스팅 주소와 공식 앱스토어 배포본은 없습니다. [기여 및 공개 전 점검](CONTRIBUTING.md)을 참고하세요.
