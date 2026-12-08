# CAROM · 1인칭 당구

**[바로 플레이](https://jeon-stat.github.io/Carom-Game/)**

GitHub Pages만으로 실행하는 1인칭 캐롬 연습 게임입니다.
별도 물리 서버, Render, API 키, 계정 연결이 필요하지 않습니다.
Three.js도 저장소에 포함되어 있어 게임 실행 중 외부 CDN을 사용하지 않습니다.

## 조작

- 화면 드래그: 좌우 조준. 방향키 좌우로 미세 조정하고 Shift로 더 천천히 움직입니다.
- 작은 수구: 당점 선택. 중앙을 누르면 회전 없는 중앙 당점입니다.
- 타격 버튼을 **왼쪽으로 당겼다가 놓기**: 힘 조절과 타격. 오른쪽으로 밀어 놓으면 취소합니다.
- 버튼 클릭 또는 캔버스에 포커스를 둔 상태에서 Enter: 보통 힘으로 타격합니다.
- 배치 보기: 서서 확인하고 다시 눌러 조준 자세로 돌아갑니다. Space를 누르고 있어도 됩니다.
- 한 수 전: 직전 공 배치와 무늬 방향 복구. 새 배치: 초기화.

사람이나 손 모델은 표시하지 않습니다. 키 약 170cm인 사람을 기준으로 서 있을 때 눈높이는 바닥에서 1.59m이며,
조준할 때는 천 위 22cm로 숙입니다. 큐는 1.45m입니다. 쿠션에 걸리면 가능한 최소 각도로 자동으로 들립니다.

## 운영과 로컬 파일

소스의 기준은 GitHub의 `main`입니다. Push하면 자동 검증 후 Pages에 배포됩니다.
배포가 성공한 뒤에는 PC의 로컬 복제 폴더를 삭제해도 공개 게임은 계속 동작합니다.
브라우저가 게임 파일과 물리 계산을 모두 처리합니다. PC를 계속 켜 두거나 서버를 실행할 필요가 없습니다.
과거 Python 서버·Unity 프로토타입·Render 설정은 현재 소스에서 제거했으며 이전 버전은 Git 기록에 남아 있습니다.

## 구조

```text
index.html / styles.css   화면과 레이아웃
src/main.js               1인칭 장면과 조작
src/physics/              브라우저 물리 엔진과 Web Worker
assets/physics-profile.json  실제 치수와 내부 물성값
vendor/                   Three.js 고정 버전
licenses/                 사용한 오픈소스 라이선스
 tests/                   동작·물리 회귀 검사
 tools/reference/         CI에서만 쓰는 Python 수치 비교 도구
```

## 물리

테이블 2.84 × 1.42m, 공 지름 61.5mm·질량 210g, 쿠션 코 높이 37mm를 사용합니다.
[UMB 규격](https://files.umb-carom.org/Public/Rules/CAROM%20BILLIARD%20RULES.pdf)에 맞춘 기본 치수입니다.

브라우저 엔진은 pooltool 0.6.0의 Apache-2.0 계산식을 JavaScript로 이식했습니다.
각 변경 파일과 `THIRD_PARTY_NOTICES.md`에 출처·변경 사항을 표시했습니다.

- 큐 충격·당점·초기 방향 편향(squirt)
- 천 접촉점의 미끄럼 마찰, 구름 전환, 구름 저항과 회전 감쇠
- 공 사이 마찰·비탄성 충돌과 회전 전달
- Han (2005) 캐롬 쿠션 모델: 코 높이·마찰·반발·회전 반영
- 가속도를 반영한 연속 충돌 검출: 공 사이 4차식과 쿠션 도달 시각을 풀어 접촉 순간 처리

Web Worker가 궤적을 미리 계산하므로 계산 중 화면 조작을 막지 않습니다.
화면은 실제 충돌 시각과 각속도를 재생하고, 큐 끝이 공에 닿을 때 출발합니다.
프레임 속도에 따라 계산 결과가 달라지지 않습니다.

실제 테이블별 마찰·쿠션·큐 특성은 서로 다릅니다. 내부 물성은 실측 보정의 시작점이며 실제와 완전히 같은 결과를 보장하지 않습니다.
점프·피케·고각 마세·미스큐·경기 점수 판정은 지원하지 않습니다.

## 개발과 검증

플레이에는 개발 도구 설치가 필요하지 않습니다. 개발자만 Node.js 22 이상으로 다음을 실행하면 됩니다.

```sh
npm test
npm start
```

미리보기: `http://127.0.0.1:8021/`. 정적 배포 파일 생성: `node tools/build.mjs`.

Pages 배포 전에는 별도 Linux CI에서 Python pooltool과 **120개 수치 계산·8개 전체 타구**를 비교합니다.
쿠션은 양쪽 모두 Han (2005) 모델로 맞춥니다. 계산식은 1e-8 이내, 전체 타구의 최종 위치는 2mm 이내를 요구합니다.
Python은 이 검증에만 쓰이며 공개 게임에는 포함되지 않습니다. 서버도 배포하지 않습니다.

로컬에서 독립 비교를 재현하려면 선택적으로 다음을 실행합니다.

```sh
python -m pip install -r tools/reference/requirements.txt
python tools/reference/generate.py reference.json
node tools/reference/compare.mjs reference.json
```
