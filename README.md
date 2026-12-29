# 준비하자 · 고양이 웨딩 투어

[웨딩 투어 열기](https://parkjunil7.github.io/junbihaja/)

모아보자 아이디와 비밀번호로 로그인하면 두 멤버가 같은 웨딩 후보를 보고 기록할 수 있습니다. 사진이나 링크로 후보를 담고, 방문 일지와 확정한 후보를 준비 항목별로 확인합니다. 방문일과 금액은 선택 사항입니다.

## 업체 비교

`#partners`에서 항목별로 업체를 선택하고 가격이나 예식장과의 거리순으로 정렬합니다. 상품 상세에서 촬영 옵션을 확인하고, 후보에 담기를 눌러 저장하면 방문 일지에도 나타납니다. 예약한 후보는 방문 달력과 비교표에 같은 일정으로 표시됩니다.

비교 전용 항목은 `wedding_candidates.details`에 `comparisonOnly`를 "1"로 저장합니다. 후보로 저장하면 이 표시를 지우고 같은 행을 계속 사용합니다. `partnerOrder`는 안내 순서이며 `routeInfo`는 매장 주소와 예식장 좌표를 담은 JSON 문자열입니다. 현재 주소와 일치할 때만 거리를 계산합니다. 제휴 안내문과 실제 예약 정보는 공개 저장소나 배포 파일에 포함하지 않습니다.

## 실행과 배포

Node.js 22.12 이상에서 `npm ci`, `npm run dev`를 실행합니다. `npm run build`는 타입과 배포 빌드를 검사합니다. GitHub Actions가 main 브랜치를 GitHub Pages에 배포합니다.

## 데이터

기존 모아보자 Supabase Auth의 member-login과 회원 권한을 사용합니다. 준비하자의 브라우저 로그인 세션은 별도 키로 관리합니다. 두 멤버만 wedding_candidates 테이블에서 후보와 축소 사진을 읽고 편집할 수 있습니다. 동시 수정 시 먼저 저장한 버전을 보호합니다.

브라우저에 포함된 Supabase publishable key는 공개용이며, 읽기·쓰기 권한은 DB의 RLS 정책이 결정합니다.

스키마 이력은 supabase/migrations에, 서버 함수 소스는 supabase/functions에 있습니다. 별도 Sites 버전에서 저장한 기록은 이 DB로 자동 동기화되지 않습니다.
