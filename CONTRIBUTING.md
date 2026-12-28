# 포크 개발 및 테스트 · Working on a fork

이 저장소는 외부 기여를 받지 않습니다. 개인 포크를 위한 안내입니다.

Issues and pull requests are disabled. Please maintain your changes in your own fork.

## 개발

Python 3.11 이상에서 프로젝트 루트의 명령을 실행한다. 일반 테스트와 공용 PWA 빌드에는 Factorio 설치, 사용자 덤프, Google 인증이 필요 없다.

```sh
python -m unittest -v
node check_matrix.cjs
python pwa.py --build
```

브라우저 검증은 Chrome이 설치된 환경에서 다음 명령을 사용한다. Playwright 테스트 도구는 Git에서 제외한 build 아래에 설치된다.

```sh
npm install --prefix build/browser-tests --no-audit --no-fund playwright-core@1.66.1
node build/browser-tests/node_modules/playwright-core/cli.js install webkit
node check_pwa.cjs
node check_cloud.cjs
```

예제 팩으로 생산 계산과 오프라인 재시작을 검증한다. data/installed.fpack이 있다면 추가로 철 판 레시피가 있는 실제 프로필을 검사한다. PC 전용 check_live.py, check_viewer.py 및 check_portable.py는 개발용 데이터팩과 플랫폼별 환경이 필요하다. [PC 가이드](DESKTOP.md)를 참고한다.

## 포크에서 변경할 때

- 공용 기능은 viewer.html, district.js, plan_core.js, matrix.js에서 공유한다. PC 에이전트와 OAuth 코드는 공용 PWA에 포함하지 않는다.
- 오류를 재현할 때는 가능하면 내장 예제나 직접 작성한 작은 가상 레시피를 사용한다. 팩, 게임 이미지, 실명, 계정 정보, 저장 DB 및 OAuth 파일을 이슈나 커밋에 첨부하지 않는다.
- 변경 이유, 재현 절차, 테스트 결과 및 확인하지 못한 기기 환경을 기록한다. 기여하는 코드와 자료에 대한 권한을 확인하고 원본 프로젝트의 MIT 조건을 적용할 수 있는 자료만 제출한다.
- 외부 라이브러리를 추가할 때는 버전, 배포 출처, 고지 의무를 THIRD_PARTY.md에 기록한다.

## 소스 공개 전

1. 원본 공개 저장소의 main 브랜치에 푸시하면 테스트 통과 후 build/pwa만 GitHub Pages에 배포된다. 포크에서는 자동 배포되지 않는다. 로컬 빌드는 배포하거나 저장소 설정을 수정하지 않는다.
2. 현재 파일뿐 아니라 과거 커밋과 브랜치의 파일, 작성자 이름과 이메일, 이슈 및 첨부물 공개 범위도 확인한다. 비밀 값이 발견되면 먼저 무효화한다.
3. LICENSE, THIRD_PARTY.md와 package/LICENSE를 유지한다. 개별 모드와 게임 자료는 각 저작권자의 조건을 따른다. 명시적 권한이 없는 게임 리소스는 공개하지 않는다.
4. 새로 클론한 사본에서 데이터 없이 위 테스트를 실행한다. 네트워크를 끊고 다시 연 뒤 앱이 복원되는지 대상 실기기에서도 확인한다.
5. 정적 결과물은 build/pwa의 파일만 검토한다. 저장소 루트와 data, dist, 로컬 팩 내장 HTML은 호스팅하지 않는다. 공개용 바이너리는 별도 깨끗한 빌드와 의존성 고지 검토가 필요하다. 이전 개인용 Windows ZIP에 게임 자료가 들어 있을 수 있다.
