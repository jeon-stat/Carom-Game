# CAROM · 1인칭 당구

사람 모델 없이 큐대와 카메라로 구현한 1인칭 캐롬 연습 게임입니다.
브라우저는 화면과 입력을 담당하고, Python `pooltool-billiards==0.6.0`이 타구 전체를 계산합니다.

## 실행

Windows에 Python 3.10–3.13이 설치되어 있어야 합니다.

1. 처음 한 번 `setup_game.cmd`를 실행합니다. 프로젝트 안의 `.venv`에 의존성을 설치합니다.
2. `launch_game.cmd`를 실행합니다. 로컬 서버가 시작되고 브라우저가 열립니다.
3. 종료하려면 서버 창에서 Ctrl+C를 누릅니다.

직접 실행하려면:

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend/physics_server/requirements.txt
.venv\Scripts\python.exe launch_game.py
```

Three.js는 jsDelivr에서 읽으므로 최초 화면 로딩에는 인터넷 연결이 필요합니다.
엔진 라이브러리가 OS 정책에 의해 차단되면 타격을 활성화하지 않고 연결 오류를 표시합니다.
보안 정책을 변경하거나 차단을 우회하지 않습니다.

## 조작

- 화면 드래그: 좌우 조준. 화면을 보는 높이는 타격 각도를 바꾸지 않습니다.
- 작은 수구 아이콘: 당점 선택. 점선 원 안의 당점만 허용합니다.
- 타격 버튼을 누른 채 **왼쪽으로 당겼다가 놓기**: 힘 조절과 타격. 오른쪽으로 밀어 놓으면 취소합니다.
- 타격 버튼 클릭 또는 캔버스에 포커스를 둔 상태에서 Enter: 보통 힘으로 타격합니다.
- 방향키 좌우: 미세 조준. Shift를 함께 누르면 더 천천히 움직입니다.
- 배치 보기 또는 Space 누르기: 일어서서 배치 확인. 다시 누르거나 Space를 놓으면 조준 자세로 돌아갑니다.
- 당점 아이콘에서 방향키: 당점 이동. Home 또는 ‘중앙으로’: 중앙 당점.
- Esc: 당기는 중인 타격 취소. 한 수 전: 직전 공 배치와 회전 복구.

## 시점과 물리

공통 `physics-profile.json`에서 화면과 서버가 같은 치수를 읽습니다.
테이블 2.84 × 1.42 m, 공 지름 61.5 mm·질량 210 g, 쿠션 코 높이 37 mm를 사용합니다.
서 있는 눈높이는 바닥에서 1.59 m로, 키 약 170 cm인 사람을 기준으로 한 기본값입니다.
조준할 때는 천 위 22 cm까지 숙이고, 큐는 실제 1.45 m 길이로 표시합니다.

치수 기준: [UMB 캐롬 규칙](https://files.umb-carom.org/Public/Rules/CAROM%20BILLIARD%20RULES.pdf).
물리 모델: [pooltool modular physics](https://pooltool.readthedocs.io/en/latest/resources/custom_physics.html).

엔진을 새로 작성하는 대신 당구 전용 모델을 유지했습니다. 공 사이에는 마찰·비탄성 충돌,
쿠션에는 Stronge compliant 모델, 큐에는 instantaneous point와 squirt 모델을 사용합니다.
사용자의 전역 resolver 설정을 읽지 않고 고정된 모델을 명시적으로 구성합니다.
천의 미끄럼·구름·회전 마찰과 반발계수는 내부 프로필에 있으며 게임 설정 화면에는 노출하지 않습니다.
이 값들은 실측으로 보정된 특정 당구장의 값이 아니라 시작점입니다. 실제 테이블과 동일한 정확도를 보장하지 않습니다.

당점의 좌우는 pooltool의 a 부호로 한 번 변환하고 상하는 유지합니다.
표시되는 큐 접촉점에도 동일한 당점과 들림 회전을 적용합니다.
쿠션이나 다른 공에 큐가 닿는 경우 최소한의 들림 각도를 자동 계산합니다.
12도 안에서 큐가 통과하지 못하면 타격을 막습니다. 점프·피케·큰 각도의 마세·미스큐는 이 버전의 지원 범위 밖입니다.

서버는 모든 공이 멈출 때까지 계산하며, 60초 제한에 걸린 불완전한 결과를 적용하지 않습니다.
프런트엔드는 계산 완료 후 큐를 전진시키고 접촉 시점에 재생을 시작합니다.
충돌 시각을 궤적에 포함하고 각속도로 공 무늬를 회전시킵니다. 마지막 프레임에 최종 위치 변환을 다시 적용하지 않습니다.

현재는 흰 공·노란 공·빨간 공을 둔 자유 연습입니다. 점수·턴·3쿠션 경기 판정은 추가하지 않았습니다.
`UnityPort`는 이전 프로토타입이며 이번 웹 구현의 실행 경로에 포함되지 않습니다.

## 검증

연결·좌표·회전·간섭 회귀 검사:

```powershell
node --test tests/game.test.mjs
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

실제 엔진으로 직진·정면 충돌·쿠션·끌어치기·밀어치기·좌우 회전 7개 시나리오 검사:

```powershell
.venv\Scripts\python.exe backend/physics_server/validate_representative_shots.py --pretty
```

끌어치기와 밀어치기는 목적구 충돌 직후의 속도로 판정합니다. 정지 후의 속도만으로 통과시키지 않습니다.
모킹을 사용하는 어댑터 단위 검사는 실제 엔진 통합 검사를 대신하지 않습니다.
GitHub Actions의 `Checks`는 Linux에서 실제 엔진 검사도 수행하도록 구성돼 있습니다.

## 배포

권장 방식은 기존 `Dockerfile` / `render.yaml`로 FastAPI와 화면을 같은 서비스에 올리는 것입니다.
GitHub Pages는 정적 파일만 제공하므로 Python 물리 서버를 실행할 수 없습니다.
Pages를 사용하려면 저장소 변수 `CAROM_API_BASE`에 별도로 배포한 서버의 HTTPS origin을 설정합니다.
배포 워크플로가 `runtime-config.js`에 이 값을 넣습니다. 사용자에게 서버 설정 UI를 요구하지 않습니다.
서버가 없으면 재시도 가능한 연결 오류와 비활성 타격 버튼을 표시합니다.
