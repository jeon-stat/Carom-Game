# CAROM · 1인칭 4구 연습

**[바로 플레이](https://jeon-stat.github.io/Carom-Game/)**

GitHub Pages만으로 실행하는 3D 한국식 4구 연습 게임입니다. 공은 흰색·노란색·빨간색 2개입니다.
물리 계산은 브라우저 Web Worker에서 수행합니다. Render·별도 서버·API 키·외부 CDN이 필요하지 않습니다.
배포 후 로컬 복제 폴더를 삭제하거나 PC를 꺼도 공개 게임은 계속 실행됩니다.

## 조작

- 화면 드래그: 좌우 조준. 방향키 좌우로 미세 조정하고 Shift로 더 천천히 움직입니다.
- 작은 수구: 당점 선택. 어두운 영역은 현재 각도에서 불가, 황색은 미스큐 위험 영역입니다.
- 큐 각도: 일반 샷부터 고각도 샷까지 조절합니다. 쿠션·손·도달 범위에 맞는 최소 각도는 자동 적용합니다.
- 타격 버튼을 왼쪽으로 당겼다가 놓기: 힘과 타격. 오른쪽으로 밀면 취소합니다. 클릭/Enter는 보통 힘입니다.
- 오른손/왼손: 손뿐 아니라 몸·눈·그립·도달 범위까지 바뀝니다. 브리지는 자동 선택됩니다.
- 배치 보기 또는 Space: 일어서서 확인. A/D로 테이블 주변 이동, S/W 또는 뒤로 한 걸음 버튼으로 앞뒤 이동, 드래그로 고개를 돌립니다.
- 한 수 전: 직전 배치와 무늬 복구. 새 배치: 초기화.
- 연습: 20개 테스트 배치, 공 좌표 편집, 오픈/클로즈드 선택, 타격음, 기하·물리 진단.

손과 큐만 표시하며 전신 캐릭터는 없습니다. 신장 170cm, 서 있을 때 눈높이 1.59m를 기준으로,
발은 당구대 바깥에 두고 양팔이 닿고 손을 지지할 수 있는 자세를 탐색합니다. 도달 범위와 힘은 추정 모델입니다.
타격 후에는 그 자리에서 손을 치우고 일어서며 공을 따라 이동하지 않습니다. 다시 조준 자세를 선택하면 다음 위치로 걸어갑니다.

## 구현과 한계

기존 pooltool 호환 계산식과 연속 충돌 검출을 유지하고, 자동 브리지·큐 전체 이동 공간·자세별 당점/각도/힘 제한을 추가했습니다.
3차원 속도·각속도, 중력과 천 충돌을 계산하며 스워브·맛세이는 접촉점 마찰에서 발생합니다. 미리 정한 곡선을 재생하지 않습니다.

일반/쿠션/높은/근접/맛세이 손은 절차적으로 만든 관절 모델입니다. 사진 수준의 손 모델은 아닙니다.
니꾸·밀어치기·미스큐는 **추정 모델**이며, 특히 니꾸 판정은 재접촉 충격량을 공 궤적에 되먹임하지 않습니다.
실제 테이블/인체 실측 보정과 정확한 유한 접촉 물리, 공식 4구 경기 점수·턴 판정은 남은 과제입니다.
지원되지 않거나 검증되지 않은 기능을 실제와 동일하다고 보장하지 않습니다.

## 문서

- [ARCHITECTURE.md](ARCHITECTURE.md): 기존 코드·참고 프로젝트 분석과 구조
- [PHYSICS.md](PHYSICS.md): 계산식, 공간 운동, 접촉 추정과 한계
- [SHOT_CONSTRAINTS.md](SHOT_CONSTRAINTS.md): 사람·손·큐의 결합 제약
- [TEST_RESULTS.md](TEST_RESULTS.md): 실제 검증 결과
- [PROGRESS.md](PROGRESS.md): 단계별 구현과 남은 작업
- [AGENTS.md](AGENTS.md): 유지보수 원칙
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md): 출처와 라이선스

## 개발과 배포

플레이에는 설치가 필요하지 않습니다. 개발자는 Node.js 22 이상에서 다음을 실행합니다.

```sh
npm test
npm start
node tools/build.mjs
```

개발 미리보기는 `http://127.0.0.1:8021/`입니다. `_site`에는 정적 게임만 복사합니다.
소스 기준은 GitHub `main`이며 push하면 검증 성공 후 자동으로 Pages에 배포됩니다.
CI는 Python pooltool을 설치해 120개 계산과 12개 전체 **평면** 타구, 별도 끌어치기 구간을 독립 비교합니다.
Python은 검증에만 쓰이며 공개 게임에는 포함되지 않습니다. 공간 운동과 접촉 모델의 검증 범위는 PHYSICS.md에 구분되어 있습니다.

```sh
python -m pip install -r tools/reference/requirements.txt
python tools/reference/generate.py reference.json
node tools/reference/compare.mjs reference.json
```

실제 물성은 `assets/physics-profile.json`, 인체/힘 추정치는 `assets/player-profile.json`에서 관리합니다.
Three.js 0.179.1은 MIT, 이식·참고한 pooltool 계산식은 Apache-2.0입니다.
