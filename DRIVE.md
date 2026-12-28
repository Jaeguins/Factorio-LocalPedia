## 10단계 · Google Drive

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
