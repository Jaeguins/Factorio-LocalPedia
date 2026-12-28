# Factorio LocalPedia

**모드팩 전용 제작법 백과사전과 생산 계산기** · PC와 모바일에서 같은 데이터팩을 열고 오프라인으로 계산합니다.

Factorio LocalPedia is an unofficial, offline-first recipe browser and production planner for personal Factorio mod packs. The browser app runs without a game installation. The optional desktop companion provides export, CLI and MCP tools.

## 바로 사용하기 · Try it

**[LocalPedia 열기 · Open the web app](https://jaeguins.github.io/Factorio-LocalPedia/)**

브라우저에서 **예제로 시작**을 누르면 데이터팩 없이 생산 계산을 해볼 수 있습니다. 실제 게임과 모드의 데이터는 직접 준비한 `.fpack` 파일로 불러옵니다. 기본 저장소는 기기별 브라우저이며 Drive 백업은 직접 선택합니다. 브라우저 데이터를 지우기 전에 중요한 작업은 JSON으로 백업하세요.

Choose **예제로 시작** for the built-in demo or open a personal `.fpack`. The interface is in Korean. Packs and plans stay in your browser unless you explicitly back up or share them. Export project JSON before clearing site data. The hosted app has no access to the desktop agent or your PC's database.

## 유지보수 정책 · Maintenance policy

개인 용도로 만든 도구이며, 제가 필요할 때만 업데이트합니다. 버그 수정, 기능 요청, 기술 지원이나 새 버전과의 호환성을 보장하지 않습니다. 이슈와 풀 리퀘스트는 받지 않습니다. 필요한 변경은 MIT 라이선스에 따라 포크에서 자유롭게 진행해 주세요. 소프트웨어는 보증 없이 제공됩니다.

This is a personal project. I update it when I need a change. I do not accept issues or pull requests, and I make no commitments to fix bugs, add features, provide support, or maintain compatibility. Feel free to fork the project under the MIT license. The software is provided as is, without warranty.

## 로컬에서 실행하기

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
| 데이터 교환 | 파일 선택, JSON 저장, 공유, 개인 Drive 백업(설정 시) | 파일, Google Drive, 팩 이전 |
| 에이전트 편집과 실시간 반영 | 제공하지 않음 | CLI 및 MCP |
| 서버 종료 후 재실행 | 오프라인 준비 완료 후 가능 | 서버 실행 필요 |

[안드로이드·iOS 설치와 검증 범위](PWA.md) · [PC 구성과 CLI](DESKTOP.md) · [Drive](DRIVE.md) · [MCP 및 Windows 빌드](PORTABLE.md) · [설계](DESIGN.md)

## 내 모드팩으로 시작하기

- **웹앱 · 아이콘과 번역 포함 (Windows PC)** — **팩 만들기**에서 추출 스크립트를 내려받아 실행한 다음, 생성된 `%USERPROFILE%\LocalPedia-export\result` 폴더를 선택합니다. 아이콘과 한국어·영어 이름이 담긴 팩을 기기에서 직접 만듭니다. 게임 설치 경로가 기본값이 아니면 스크립트가 물어봅니다.
- **웹앱 · 경량 팩** — 같은 화면에서 `data-raw-dump.json`만 선택합니다. 게임 이미지와 번역이 없어 내부 ID로 표시합니다.
- **Windows · 아이콘과 번역 포함** — 소스 실행 시 아래 Pillow 설치 후 Start-Live.cmd를 열고 **설치본에서 팩 만들기 → 추출 시작**을 누릅니다. [설치 경로와 사용법](DESKTOP.md)을 참고하세요.
- **개인 Drive 백업** — [웹 OAuth 설정](DRIVE.md)이 완료된 환경에서는 계정 선택 후 팩과 생산구역을 각각 백업·복원할 수 있습니다. 운영자 웹 ID가 없으면 파일 저장과 가져오기를 사용합니다.

명령줄에서도 게임이 설치된 Windows PC에서 활성 모드를 확인하고 실행할 수 있습니다. 현재 프로필을 임시 폴더로 복사하므로 여유 공간이 필요합니다. 기존 파일을 덮어쓰지 않습니다.

```powershell
python -m pip install -r requirements.txt
python export_installed.py --out data/installed.fpack
```

PWA의 **내 기기 → 팩 가져오기**에서 .fpack을 선택합니다. PC와 휴대폰에서 같은 팩을 쓰려면 본인 기기로 파일을 옮긴 다음, 생산구역에서 JSON을 저장하고 다른 기기에서 불러옵니다. 같은 원본 덤프의 구역만 가져올 수 있습니다. 기기 간 변경은 자동 병합되지 않습니다.

계산기는 선택한 제작법으로 정상상태 물질수지를 풉니다. 확률 산출물은 기대값을 사용합니다. 모듈·연구 효과는 합산 보정값으로 직접 입력합니다. 온도, 품질, 부패, 행성 조건과 초기 투입량은 계산에서 제외됩니다.

## 소스와 데이터의 범위

원본 프로젝트 코드는 [MIT](LICENSE)입니다. 포함된 솔버에는 [별도 조건](THIRD_PARTY.md)이 적용됩니다. Factorio는 Wube Software의 게임이며 이 프로젝트는 비공식 도구입니다. 게임과 모드의 그래픽, 번역, 덤프와 사용자 백업은 이 프로젝트의 MIT 적용 대상에서 제외됩니다. [Factorio 이용 조건](https://factorio.com/terms-of-service) 및 개별 모드의 라이선스를 확인하세요.

[포크 개발 및 테스트 안내](CONTRIBUTING.md) · [모바일 설치 안내](PWA.md)
