# Google Drive · 웹앱과 모바일

## 개인 백업

LocalPedia는 각 사용자가 선택한 Google 계정의 내 드라이브에 새 백업 파일을 만든다. 다른 기기에서도 같은 Google 계정과 같은 Google Cloud 프로젝트를 사용한다. Drive 창을 열거나 구역을 편집해도 자동으로 백업하거나 주기적으로 조회하지 않는다. 로그인 시 계정 확인, 목록 새로고침, 폴더 선택 및 각 파일 작업에는 요청이 발생한다. PC의 로컬 폴더를 선택한 경우 외부 동기화 프로그램은 자체 설정에 따라 동작한다.

1. **Drive → 계정 연결 준비 → Google 계정 선택**에서 로그인한다. 공용 클라이언트 ID 미설정 안내가 보이면 아래의 운영자 설정이 필요하다. 대신 다운로드한 .fpack을 기기에서 직접 열 수 있다.
2. 로그인 후 **목록 새로고침**을 눌러 기존 폴더와 백업을 조회한다. 표시된 이메일을 확인하고 **새 개인 폴더**로 전용 폴더를 만든다. 기존 전용 폴더도 선택할 수 있다. 앱이 만든 파일 중 본인 소유이고 공유되지 않은 파일만 표시한다.
3. 원하는 팩을 연 상태에서 **팩 백업**과 **구역 백업**을 각각 실행한다. 매번 새 백업이 생성된다. 팩은 최대 512 MiB, 구역 파일은 4 MB까지 지원한다. 모바일에서는 메모리 상황에 따라 더 작은 파일도 실패할 수 있다.
4. 다른 기기에서 **팩 열기** 후 같은 덤프의 **구역 추가**를 누른다. 구역은 기존 목록 뒤에 추가되며 반복하면 중복된다. 개별 백업은 다운로드하거나 확인 후 Drive 휴지통으로 옮길 수 있다.
5. 연결 해제는 로컬 로그인 상태를 지운다. 기기 자체의 저장소는 Google 계정별로 분리되지 않으므로 공용 기기에서는 별도 브라우저 프로필을 사용한다.

## 운영자 설정 · 웹 클라이언트

공용 앱에는 운영자가 한 번만 등록한 공개 웹 클라이언트 ID를 넣는다. 이용자 개개인이 프로젝트를 만들 필요는 없다. [Google Identity Services 토큰 모델](https://developers.google.com/identity/oauth2/web/guides/use-token-model)을 사용한다.

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 사용할 프로젝트를 선택하고 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)의 약관과 비용 조건을 확인한 후 활성화한다.
2. Google Auth Platform의 브랜딩과 대상에서 앱 이름, 지원 이메일, 외부 사용자 설정 및 개인정보 안내를 구성한다. 테스트 상태라면 테스트 사용자를 추가한다. 일반 공개 전에는 게시 상태와 Google이 요구하는 검증을 확인한다.
3. 데이터 액세스에서 필요한 [drive.file 범위](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)만 선택한다. 전체 드라이브 읽기나 수정 권한은 요청하지 않는다.
4. [클라이언트](https://console.cloud.google.com/auth/clients)에서 **웹 애플리케이션**을 만든다. 승인된 JavaScript 원본은 `https://jaeguins.github.io`이다. 프로젝트 경로를 붙이지 않는다. 로컬 테스트를 허용하려면 `http://localhost:8770`도 추가한다. 데스크톱 앱 클라이언트와 혼용하지 않는다.
5. [저장소 Actions 변수](https://github.com/Jaeguins/Factorio-LocalPedia/settings/variables/actions)에 `GOOGLE_WEB_CLIENT_ID` 이름으로 공개 ID만 저장한다. GitHub Actions에서 Test and publish LocalPedia를 수동 실행하거나 main에 푸시한다. 로컬은 같은 이름의 환경 변수를 지정하고 python pwa.py를 실행한다. 빌드에 넣는 값은 누구나 볼 수 있다. 클라이언트 시크릿, 토큰, OAuth JSON은 절대 넣지 않는다.
6. 배포 후 기존 창을 모두 닫았다 다시 열어 갱신하고, 별도 계정으로 저장·복원·휴지통 이동을 확인한다. 공용 ID가 없는 경우 사용자가 자기 웹 클라이언트 ID를 해당 세션에만 입력할 수도 있다.

## 웹앱의 Google 데이터 처리

계정 연결을 요청할 때 Google 로그인 스크립트를 불러온다. 이메일은 연결 계정 표시와 백업 확인에 사용한다. 토큰은 탭 메모리에만 두고 갱신 토큰은 저장하지 않는다. 앱은 사용자 요청으로 팩과 구역 JSON을 Google Drive에 직접 전송하고 백업 파일의 이름, 크기, 수정일, 해시를 확인한다. 운영자 서버로 백업을 중계하지 않는다. 기기 저장소에는 사용자가 연 팩과 생산구역이 남는다. 기기 자료는 브라우저 사이트 데이터 설정에서 삭제하며 이때 다른 로컬 작업도 제거될 수 있다. Drive에 남은 파일은 앱 또는 Drive에서 별도로 관리한다. [Google 계정 연결 관리](https://myaccount.google.com/connections)에서 권한을 철회할 수 있다.

# PC 연동 모드 · 데스크톱 클라이언트

연동 GUI 상단의 Drive를 사용한다. 자동 동기화 대신 선택한 시점의 현재 팩 또는 전체 생산구역을 새 파일로 저장한다. 계정과 대상 폴더를 확인한 다음 저장한다. 연결하지 않으면 Google에 요청하지 않는다.

### Google 계정 방식

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트를 하나 만들고 [Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)를 활성화한다.
2. Google Auth Platform에서 브랜딩과 대상을 설정한다. 외부 테스트 앱이라면 사용할 계정을 테스트 사용자에 넣는다. 데이터 액세스 범위는 https://www.googleapis.com/auth/drive.file 이다.
3. [클라이언트](https://console.cloud.google.com/auth/clients)에서 데스크톱 앱 OAuth 클라이언트를 만들고 JSON을 다운로드한다. JSON은 개인 PC에만 보관한다. 여러 PC 간에 사용할 경우 같은 Cloud 프로젝트를 사용한다.
4. Chrome으로 로컬 앱을 열고 Drive → Google 계정 연결에서 JSON을 고른다. Google 로그인 열기를 누르고 계정과 권한을 확인한다. 완료 후 기존 앱의 Drive 창에서 새로고침을 누른다. 세션 만료 또는 서버 종료 후에는 다시 연결한다.
5. 폴더 만들기로 내 드라이브에 전용 폴더를 생성한다. 이 앱이 만든 폴더와 백업 파일만 목록에 나타난다. 다른 기존 폴더는 아래 동기화 폴더 방식을 사용한다. 휴지통은 Drive의 휴지통으로 이동한다. 연결 해제는 로컬 세션을 닫는다. Google의 동의 자체를 해제하려면 https://myaccount.google.com/connections 에서 관리한다.

### 로컬 폴더 방식

Chrome 또는 Edge에서 Drive → 동기화 폴더 선택으로 컴퓨터에 연결된 Google Drive 폴더를 고른다. 클라우드 전송은 Drive 데스크톱 앱이 담당한다. 일반 로컬 폴더를 지정하면 해당 PC에만 저장된다. 새로고침 후 폴더를 다시 선택한다. 휴지통은 해당 폴더의 FP-Trash 하위 폴더에 복사한 다음 원본을 제거하는 방식이다.

### 복원

데이터팩 백업은 게임 모드 ZIP 원본이 아닌 .fpack이다. 다운로드 후 data 폴더로 옮겨 팩을 지정해 실행한다. 생산구역 백업은 전체 프로젝트 JSON이며 같은 원본 덤프에서 구역 추가를 누르면 현재 목록 뒤에 추가한다. 다른 팩에 반영하려면 원래 팩에 먼저 복원한 뒤 팩 이전을 사용한다. 같은 파일을 반복 추가하면 구역이 중복된다. 원격 백업을 지워도 로컬 DB는 유지된다.
