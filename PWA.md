# PC와 모바일에서 공용 PWA 사용하기

**[공용 앱 열기](https://jaeguins.github.io/Factorio-LocalPedia/)** · 휴대폰에서도 이 주소를 사용한다. PC에서 직접 실행한 로컬 서버는 이 PC의 루프백 주소에만 연결된다. PWA 설치와 오프라인 캐시는 [서비스 워커를 사용할 수 있는 환경](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)에서 작동한다. 일반적인 사설망 HTTP 주소로 접속하는 것만으로는 충분하지 않다.

## PC

1. Start-PWA.cmd 또는 python pwa.py로 시작하고 http://localhost:8770/ 을 연다.
2. **내 기기**에서 ‘오프라인 사용 가능’을 확인한다. 설치 버튼이 나타나면 선택하거나 Chrome·Edge의 설치 메뉴를 이용한다.
3. 처음에는 **예제로 시작**을 선택하거나 .fpack 파일을 연다. 저장이 끝나면 PC의 PWA 서버를 종료하고 같은 주소나 설치한 앱을 열어 확인한다.

localhost와 127.0.0.1은 별도 저장소를 사용한다. 주소와 포트, 브라우저 프로필을 바꾸면 동일한 데이터가 보이지 않을 수 있다.

## Android

Chrome에서 공용 앱을 열고 메뉴의 앱 설치 또는 홈 화면 추가를 선택한다. 설치된 앱에서 내 기기를 열어 오프라인 준비 상태를 확인한 다음 팩을 가져온다.

### 선택 사항 · PC의 개발 버전을 USB로 시험하기

1. PC에서 PWA를 실행하고 USB 디버깅을 허용한 본인 기기를 연결한다. [Chrome 포트 전달 안내](https://developer.chrome.com/docs/devtools/remote-debugging/local-server)에 따라 PC Chrome의 `chrome://inspect/#devices`에서 Port forwarding을 연다.
2. 기기 포트 8770을 PC의 localhost:8770으로 연결한다. Android SDK 도구가 있다면 `adb reverse tcp:8770 tcp:8770`도 가능하다. 에이전트용 8765나 8766 포트는 전달하지 않는다.
3. 휴대폰 Chrome에서 http://localhost:8770/ 을 열고 메뉴의 앱 설치 또는 홈 화면 추가를 선택한다. 설치한 앱에서 ‘오프라인 사용 가능’을 확인한다.
4. 휴대폰에 옮긴 팩을 열고 생산구역 JSON을 불러온다. 파일 선택창에 Drive가 보이지 않으면 먼저 기기로 다운로드한다. 준비 후 포트 전달을 해제하고 연결을 끊어 재실행한다. ADB 사용 시 `adb reverse --remove tcp:8770`으로 정리한다. 테스트를 마치면 USB 디버깅을 끈다.

## iPhone 및 iPad

iPhone의 localhost는 PC의 서버를 가리키지 않는다. 위의 GitHub Pages HTTPS 주소를 사용한다.

1. 해당 주소를 Safari로 열고 [Apple 안내](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)에 따라 공유 → 홈 화면에 추가를 선택한다. ‘웹 앱으로 열기’가 보이면 활성화한다.
2. 홈 화면에서 앱을 실행한 뒤 파일 앱에 저장한 .fpack을 가져온다. 설치 전 Safari 탭의 데이터가 홈 화면 앱에도 보인다고 가정하지 않는다.
3. 구역을 수정한 뒤 JSON으로 저장한다. 공유가 지원되면 파일 앱이나 Drive로 보낼 수 있다. 비행기 모드에서 앱을 닫았다 열어 팩, 아이콘, 구역이 복원되는지 확인한다.

최신 Safari를 권장한다. IndexedDB, 서비스 워커와 DecompressionStream의 deflate-raw가 필요하다. 저장소는 [WebKit의 용량 및 제거 정책](https://webkit.org/blog/14403/updates-to-storage-policy/)을 따르며 보존이 보장되지 않는다. 중요한 작업은 반드시 JSON으로 내보낸다.

## 보관 및 교환

- 팩은 512 MiB까지 지원하며 기기 여유 공간과 메모리에 따라 실제 한도는 더 낮을 수 있다. 4 MiB 단위로 나누어 저장한다. ‘팩 제거’는 해당 기기의 팩 파일을 지우며 같은 덤프를 다시 불러오면 구역을 복원한다.
- 팩 변환과 일반 조회는 로컬에서 처리한다. Drive 백업을 선택하면 해당 자료를 본인 Google Drive에 보낸다. 파일 선택과 시스템 공유는 사용자가 지정한 앱이나 클라우드 제공자가 처리한다. 웹용 Google OAuth가 설정된 경우 [개인 Drive 백업](DRIVE.md)을 선택할 수 있다. 동기화 폴더 API 및 에이전트는 PC 연동 모드 전용이다.
- 새 버전은 네트워크에 연결한 상태에서 같은 주소의 앱을 열어 받는다. 새 서비스 워커가 대기 중이면 기존 창을 모두 닫고 다시 연다.

## 검증 범위

Windows용 Chrome의 데스크톱·모바일 화면과 Playwright WebKit의 모바일 화면에서 시험한다. 테스트는 예제 생산 체인, 사용자 팩이 있을 때 한글 검색·아이콘 표시, 구역 저장, 로컬 서버 종료 후 재실행을 포함한다. Android Chrome과 iOS Safari 실기기에서 설치, 시스템 파일 선택기, 공유 및 메모리 압박은 별도 확인이 필요하다.
