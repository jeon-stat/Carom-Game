# Latest verification — 2026-12-09

## 한국식 당구장 환경

- 약 6×5m 고정 실내와 어두운 천장, 회색 바닥·벽, 주황색 천장 조명, 큐대 거치대, 초크, 점수판, 시계, 테이블·높은 의자를 추가했다. 당구대와 물리·조준 코드는 변경하지 않았다.
- PC Chrome에서 조준·일어서기·외곽 이동 화면을 확인했다. 벽/가구는 일반 발 위치 바깥에 배치했다. 전체 경로의 카메라 충돌과 실제 모바일 GPU 성능은 측정하지 않았다. 임시 검토 전용 카메라로 전체 배치도 확인했으며 이 카메라는 게임에 포함하지 않았다.
- 외부 이미지 에셋 대신 로컬 Canvas 절차적 재질과 정적 메시를 사용했다. 광원 메시에는 발광 재질을 사용하며, 실제 면광원 및 사진 수준의 표면 디테일은 아니다.

## 일반 자세와 시선 전환

- 낮은 큐 각도의 후보 점수에 몸통 굽힘, 목의 지나친 하향 각도, 머리와 수구의 지나치게 짧은 수평 거리를 반영한다. 후보는 기존 발 고정·팔·목·머리·손 충돌 제약을 통과해야 한다. 전방/측면 확장은 유지되며 실제 사람 전원의 자세를 증명하는 모델은 아니다.
- 시선 전환은 발·몸·큐·당점을 변경하지 않고 목 범위 안에서 시선만 변경한다. 시선 모드에서는 타격과 당점/각도/손잡이 변경을 비활성화한다. 복귀 시 기존 시점으로 보간한다.
- PC Chrome에서 시선 전환·드래그·복귀 및 타격 비활성화를 확인했다. Chrome iPhone 16 가로 터치 에뮬레이션에서 일어서기, 이동, 조준 전환, 시선 이동·복귀, 당점, 타격을 확인했다. 실제 휴대전화는 검증하지 않았다.
- lookFocus 단위 검사는 입력 좌표와 큐 방향/당점 불변을 확인하며, 실제 타격 전후 물리 방향을 실측한 검사는 아니다.

## 2인 4구 경기

- 브라우저에서 두 차례 실제 타격하여 무득점, 흰색→노란색→흰색 수구 전환을 확인했다. 재현 배치에서 빡 -1, 득점 +1·연속 공격 및 목표 1점 승리를 확인했다.
- 경기 규칙 단위 검사는 빡 우선, 음수 점수, 적구 직접 접촉, 턴 전환, 목표점 종료와 공 이탈을 검사한다. 물리 엔진 코드는 변경하지 않았다.
- `case=match-score`, `case=match-foul`, `case=match-miss`는 연습실에도 표시되는 재현 배치이며 `target=1`로 승리 검증이 가능하다.
- 기존 타격 입력은 버튼을 당겼다 놓고 계산된 스트로크를 재생하는 방식이며, 완전 수동 큐 스트로크가 아니다. 기타 공식 대회 반칙 및 공 재배치는 구현하지 않았다. 공 이탈은 경기를 잠그고 새 배치를 요구한다.

## 클로즈드 브리지 전체 감싸기 형태 보정

- 검지 시작 관절의 큐 둘레 위치를 변경해 첫 마디가 수평에 가깝게 큐를 가로지르고 끝마디가 아래로 감기도록 했다. 손바닥 기울기와 엄지 접합도 함께 오프라인으로 보정했다. 카메라·신체·조작·물리·성능 코드는 변경하지 않았다.
- 일반 5° 클로즈드가 유지되며 기존 충돌 기준에서 백스윙·팔로우스루 공간을 확보했다. 해당 손 표면/패드와 장애물 검사 2건 통과. 데이터 크기와 일반 저각도 클로즈드 영역 밖의 포즈는 동일하다.
- 실제 화면: [전체](docs/screenshots/closed-reference/closed-wrap-front.png), [손 부분 자르기](docs/screenshots/closed-reference/closed-wrap-detail.png). 손 형태를 수정했으며 피부 세부 형상이 사진과 완전히 동일하다는 검증은 아니다.

## 클로즈드 브리지 손등 아치 재보정

- 일반 클로즈드 포즈의 손바닥 롤과 중지·약지·소지의 말단 방향을 오프라인으로 수정했다. 검지 고리만 솟던 형태에서 다른 굽힌 관절과 손등이 함께 높아지는 형태로 보정했다. 검지 지지점·손 크기·메시 수·데이터 크기는 유지했다.
- 손/엄지 패드·스트로크 중 정적 표면, 장애물 실제 스킨·큐 여유의 대상 검사 2건 및 정적 빌드 통과. 카메라·신체·도달·물리·성능 코드는 변경하지 않았다.

## 첨부 사진 기준 일반 클로즈드 브리지 보정

- 오프라인 저각도 클로즈드 포즈만 수정: 손목/손바닥 회전, 접힌 중지·약지·소지, 기존 검지/엄지 지지 유지. 손·큐 크기와 손목 페이드는 유지했다.
- `hand-only asset` 대상 검사와 정적 빌드 통과. 전체 테스트를 로컬에서 반복하지 않았고 직접 타격하지 않았다. 카메라·신체·도달 범위·물리·성능 코드는 수정하지 않았다.
- 기존 장애물 테스트의 특정 브리지 이름/길이 단정을 실제 스킨·큐 전체 이동 공간의 충돌 검사로 교체했다.
- 실제 게임 1인칭·측면 캡처: [1인칭](docs/screenshots/closed-reference/first-person.png), [측면](docs/screenshots/closed-reference/side.png). 기존 에셋의 손등 볼륨·관절 주름과 사진의 차이는 남아 있다.

## 2026-12-09 가상 신체·측면 조준 개선

- 몸통 링크·어깨 전진·골반/목 회전으로 일반/전방/측면 자세를 계산하고, 실제 가상 눈과 큐 방향을 분리했다. 발 고정과 기존 물리 엔진은 유지했다.
- 저각도 클로즈드, 높은 각도/맛세이 오픈 지지, 코너 천 위 변형을 수정했다. 정적 손·손목 페이드 유지, 팔/전완 없음.
- `npm test`: 76/76 통과. 고정 발 세 자세·단쿠션 깊은 수구·목/머리 여유·카메라 독립적인 접촉/속도/스트로크·스킨 지지를 검사했다.
- 실제 Windows Chrome에서 세 자세 각각 1인칭/측면/상단 9장과 단쿠션/맛세이 1인칭을 확인했다. 직접 타격은 수행하지 않았다.
- 동일 브라우저 비교 최종 FPS: 정지 58.01, 조준 56.63, 기울기 55.25. 기존 2회는 각각 58.38–58.62 / 56.00–56.99 / 57.13–58.13. 기울기는 소폭 낮아 성능 완전 동등·안정 60FPS라고 주장하지 않는다.
- 모델의 신체 치수는 추정값이며 실제 관절/균형/연부조직의 실험 검증은 아니다. 실사 손 형태와 원시 마우스 수동 스트로크는 남은 한계다.
- 자세 규칙·실제 캡처·원본 성능 수치·재현 절차: [BODY_POSTURE.md](BODY_POSTURE.md).

- `npm test`: 71 passing tests, including all existing planar/spatial physics, fixed stance and cue-contact geometry regressions. Added hand-only asset, closed thumb/index pads, frozen skin during stroke and bounded worker-queue tests.
- Actual browser: original and improved implementations, hand ON/OFF, idle/aim/elevation/shot. Identical 1280×720/DPR 1.5 setup, 8-second windows. Final improved hand ON averages approximately 60 FPS in every case; p99 18.0–19.4ms and maximum 19.8–20.8ms in that final sequence. Repeated runs and the OFF sequence also had larger scheduling gaps; these are recorded rather than omitted.
- Real shot generation/playback: 977 trajectory frames; final standing observation and controls restored. No 50ms+ frame in the final improved comparison windows. Post-shot posture work occurs on the worker and does not freeze the frame callback.
- Visual review: 68 genuine screenshots, 20 layouts in both hands, seven representative families from side/top as well as the player's eye. Real mouse aim, standing movement and returning to aim were checked. Physics accuracy was not reduced.
- Full results, before/after images, methodology and limitations: [BRIDGE_PERFORMANCE.md](BRIDGE_PERFORMANCE.md), [raw benchmark JSON](docs/performance/bridge-benchmarks.json).

The historical verification records follow. Their earlier test counts and forearm descriptions are not the current implementation.

# Verification record — 2026-12-08

## Automated behavior and geometry

`npm test`: 57 tests. Coverage includes original cue sign/rotation/playback regressions; quartic CCD; draw/follow and spin; energy and bounded motion; ground feet and two-arm reach; handed eye/stance changes; compact/rail/raised/massé supports; full tapered cue sweep; exact chosen tip speed at contact; constrained stroke length; all 20 reproducible four-ball layouts; right-hand blocked/left-hand possible layout; thin legal close cut vs estimated double contact; spatial ballistic/slate/rail/sphere motion, mirrored massé, angle/power effects, miscue onset and finite four-ball spatial trajectories.

Test fixtures are initial conditions. The scenarios call the real solver; they do not substitute prerecorded trajectories. Assertions about reach are relative to the configured model. Contact tests assert the explicit estimated report, not a calibrated foul verdict.

## Independent numerical regression

The last successful production reference artifact ([run 48005226277](https://github.com/jeon-stat/Carom-Game/actions/runs/48005226277)) was downloaded and rerun against the updated planar solver. Only the request profile identifier was updated to the new profile name; numerical inputs and expected outputs were unchanged.

- 120 kernel comparisons: maximum component error 4.973799150320701e-14.
- 8 complete planar shots: maximum endpoint error 0.0000145171064016236 m (about 0.015 mm).
- Exact draw first 0.5 s: maximum component error 0.0000010000000010279564.

Fresh independent comparison on [run 48013301967](https://github.com/jeon-stat/Carom-Game/actions/runs/48013301967) passed before deployment of code commit `94b4021`:

- 120 kernel comparisons, including cue angles up to 80°: maximum component error below 1.6e-13.
- 12 complete planar shots, including four added high-angle projections: maximum endpoint error 0.0000145171064016236 m.
- Exact draw segment: maximum component error 0.0000010000000010279564.

These are planar reference comparisons, not validation of spatial flight or double-hit forces. Pages CI regenerates the reference and requires it to pass for every deployed code revision.

## Browser observations

The actual local game was run in the browser with the real module worker:

- Four visible balls; normal shot starts at cue contact and returns controls after stopping.
- Hand switching walks the stance along the ground perimeter and changes hand/eye positions.
- Rail preset uses a supported rail bridge, with a raised minimum angle and bounded input.
- 70° massé preset shows a massé hand, constrained maximum power and moving balls after a real shot.
- High-angle eye clearance was corrected after visual inspection found the cue too near the eye.
- Observation rises from the shot stance rather than following the cue ball. Deliberate backward steps expand the view.
- 390 × 844 responsive view was inspected again after tightening the control row; tip, hand, view and shooting controls fit on one row. The angle control stays above it.
- Right-hand blocked/left-hand allowed preset was exercised through UI controls.
- Browser console had no errors during these observed shots, including the enabled geometry overlay. The final backswing/forward-stroke cycle was exercised.

## Limits of these results

No measured real-table data has been fitted. Ballistic/slate/airborne behavior is tested against equations and invariants, not a complete independent spatial simulator. The original release used a procedural hand. The current release uses a licensed anatomical mesh, with remaining high-angle skin/visibility limits described in FIRST_PERSON.md. Ni-kkŭ/push detection does not apply secondary impulses; actual post-foul dynamics and exact rule adjudication remain unverified. A model passing these tests is not identical to real billiards.

## Public Pages verification

The deployed [game](https://jeon-stat.github.io/Carom-Game/) was opened independently of the local preview. A real opening shot moved all simulated ball states through the worker/playback, returned controls when stopped and remained in observation mode. Backward stepping worked. The console contained no errors. Local preview is not needed by this public page.

During this check, an available very short backswing was omitted from the angle map because the fast map used a 4 mm minimum while the actual solver used 2 mm. Both now use 2 mm. Added tests check every playable preset and the next shot after the real opening sequence for consistency between the chosen angle and its displayed range. This is a display/feasibility boundary correction; the independent ball impulse/cloth kernels are unchanged.

Closed-bridge selection and rejection of out-of-table coordinate edits were additionally exercised through the practice UI. The remaining physical and visual limitations above still apply.

The massé bypass preset now aims directly at the obstacle on the initial straight line. Its regression requires the actual computed cue-ball path to clear the obstacle, travel beyond its depth and have no collision with that obstacle and stay within the sticking-contact chalk limit (no estimated miscue). This prevents a diagonally aimed straight shot from being mislabeled as a massé bypass example.

## First-person revision · 2026-12-08

Added regressions independently check rounded tip/ball tangency across seven elevations and three yaws, selected offsets within the finite leather cap, sagittal eye alignment, bounded head position, lower-foreground bridge projection, exact shaft/channel collinearity, both hands and the actual deformed skin against cloth/rail/balls/cue in all playable presets. Closed bridge is required to remain a closed bridge, not silently become a compact open pose. Representative maximum backswing/follow-through skin positions are also checked. A low pose near a rail now requires 5° instead of 4° to clear the forearm; the regression asserts the lower pose is rejected.

The new checks are geometric and numerical invariants, not experimental human/skin validation. They sample skin vertices; no claim is made that all triangles and all intermediate arbitrary poses are collision-free. Existing ball motion kernels and physics-profile.json are unchanged.

Browser observations at 1280 × 720: open/closed both hands; top/bottom/left/right offsets; rail support; cue ball frozen to both long and short rails; raised support; rear obstacle; 60° and 70° massé; left-handed 60°; a real worker-driven shot followed by standing observation. [18 JPEGs and reference comparison notes](docs/VISUAL_REVIEW.md) are retained. No warning/error entries were reported in the observed local browser session.

Remaining: forearm-end visibility forces cue-only rendering in some rail/high cases; 60° massé skin folds remain visibly angular. The eye stays fixed to the first-person rig in these cases. No measured real-table or anthropometric calibration has been added.

Local final verification: **60/60 Node tests passed**, static build succeeded, `git diff --check` passed. Fresh independent pooltool comparisons remain part of the Pages deployment workflow.

## AimFrame 통합 검증

카메라 주시점과 큐 축의 수평 방향 분리를 제거했습니다. 자세 선택의 화면/FOV 의존 점수를 제거하고, 물리 초기 속도와 실제 카메라 방향을 개발자 좌표 도식으로 비교합니다. 신규 yaw/초기 진행/FOV 독립성 회귀와 브라우저의 9개 실행 캡처는 [AIM_SYSTEM.md](AIM_SYSTEM.md)에 있습니다. 기존 물리 엔진 파일과 물성 계수는 변경하지 않았습니다. 각도/당점 맵은 취소 가능한 Worker에서 계산합니다.

## 이전 릴리스: 시선과 조준 조작 통합 (아래 분리 방식으로 대체)

일어서기와 조준하기에서 화면 드래그가 같은 조준 방향을 변경합니다. 일어선 상태에서 방향을 바꾸면 해당 자세를 찾아 외곽을 따라 이동하며, 타격 직후에는 사용자가 방향을 바꾸기 전까지 발 위치를 유지합니다. 테이블 외관은 파란 천, 짙은 레일 및 둥근 프레임으로 수정했습니다. 물리 충돌 규격은 변경하지 않았습니다.

## 일어서기 이동 / 고정 발 조준 분리 · 2026-12-08

일어서기 드래그는 외곽 경로의 발 위치만 이동하고, 조준 드래그는 고정된 발에서 yaw만 조절합니다. 자세 솔버·각도/당점 Worker 모두 같은 `fixedFeet`를 받습니다. 몸과 양팔/그립·브리지·큐 충돌 조건으로 연결된 가능한 범위의 경계를 찾으며, 자동 보행·드래그 중 자동 큐 각도 상승은 제거했습니다. 같은 당점·큐 각도에서 눈높이·수구 거리와 FOV를 유지합니다. 신규 조작 키는 없습니다. 물리 엔진/계수는 변경하지 않았습니다.

- Node 회귀 66/66 통과. 신규 검사는 고정 발 보존, 내부/과도한 도달 거부, 물리 경계에서 정지 및 역방향 복귀, 눈높이/거리 보존, 같은 발에서 양손 경계 차이, 16cm 이동한 새 자리의 자세 재계산을 포함합니다.
- 실제 브라우저 1280×720: 20px 드래그 시 yaw 1.2900→1.2780 rad, 눈높이 0.2073m와 FOV 58° 유지. 발 (-1.705, -0.75, -0.5312)m 고정.
- 일어서기 40px 드래그 후 발 z=-0.6912m로 16cm 이동. 서 있는 눈의 지상 높이 1.59m. 그 자리에서 다시 숙이고 오른손/왼손을 바꿔도 발 위치 유지.
- 왼손으로 큰 드래그 시 요청 yaw 약 0.654rad 대신 실제 가능 경계 0.7484rad에서 멈춤. 발·눈높이·FOV 유지.
- 실제 Worker 샷 뒤에도 같은 발에서 기립. 이동한 수구에 닿지 않는 자리에서는 조준 전환을 거부하고 자리 이동 안내. 관찰한 콘솔 오류/경고 없음.
- 정적 빌드 성공. 원시 좌표 기록은 [fixed-stance-measurements.json](docs/fixed-stance-measurements.json), 화면과 규칙은 [AIM_SYSTEM.md](AIM_SYSTEM.md).

인체 범위는 설정 치수와 자세 후보에 근거한 추정이며 실측 검증은 아닙니다. 0.25° 이하 샘플과 이분 탐색은 모든 미세한 불연속 충돌 구간의 수학적 증명을 뜻하지 않습니다. 기존 고각 손 피부/전완 가시성 제한은 유지됩니다.

## 브리지 7종 개선 · 2026-12-09

전완 끝면을 이유로 손을 숨기던 처리를 제거하고 클로즈드를 기본으로 변경했습니다. 같은 해부학 모델의 연속 관절 포즈, 지지면별 손끝 높이, 손목/벌림 후보, 회전된 손바닥, 실제 스킨 6,768개 정점 및 머리/팔 간격을 후보 선택에 반영했습니다. 시선은 큐/눈의 상대 관계로 유도합니다. 공 운동 커널과 물성 계수는 변경하지 않았습니다.

신규 검사는 20개 브리지 배치·양손의 실제 스킨/공/천/큐 간격, 축 일치, 손가락 링크 길이, 경계각 연속성, 엄지/검지의 실제 눈 시야 포함 및 스트로크 중 뼈 고정을 확인합니다. 일반 선택/포즈 검사는 불필요한 전체 각도 열거를 생략하도록 테스트를 정리했고, 모든 배치의 전체 각도 범위 검사와 독립 물리 회귀는 그대로 유지합니다.

같은 1280×720에서 120개 실행 프레임과 추가 스트로크 프레임을 캡처했습니다. 40개 UI 수치 기록은 모두 유효, FOV 58°, 수구와 손 간격 최솟값 약 7mm입니다. 실제 Worker 샷 후 같은 발에서 기립했으며 일반 조준 드래그에서 발/눈높이/FOV를 유지했습니다. 브라우저 경고/오류는 관찰하지 않았습니다. [비교 이미지와 수치](docs/BRIDGE_REVIEW.md), [구조·한계](BRIDGE_SYSTEM.md).

남음: 일부 30–60° 전완 끝면, 극단 관절 피부 접힘, 실측 인체/테이블 보정과 연속 접촉 반작용. 현재 저장소에 완전 수동 마우스 속도 기반 스트로크는 없으며 기존 당기기/놓기 타격을 유지했습니다.

최종 로컬 검증: **69/69 Node 테스트 통과**, 정적 빌드 성공, `git diff --check` 통과. 선택한 샷만 확인하는 검사와 실제 전체 각도 열거 검사를 분리하여 중복 계산을 줄였고 전체 각도 회귀는 유지했습니다. 후보 탐색의 비음수 하한으로 결과를 바꾸지 않는 조기 종료를 추가했습니다.

## 스틱맨 전신 시제품 보정 · 2026-12-10

백그라운드 Chrome의 1280×720 일반/전방/쿠션/고각 장면 및 일반 자세의 정면·측면·후면을 촬영해 확인했다. 일반 1인칭 수정 전후 이미지는 픽셀이 동일했다. 실제 타격은 하지 않았다. 전신 검토는 정면에서 당구대가 다리를 가릴 수 있고, 단순 구간 샘플링은 메시 전체 충돌이나 모든 신체 자세의 타격 가능성을 입증하지 않는다. 테스트는 관절의 구간 길이와 정적인 천/레일 샘플만 검증하며 실측 사람 자세, 머리·다리 충돌 및 모든 특수 자세의 자연스러움은 검증하지 못했다.

## CC0 리깅 마네킹 적용 시제품 · 2026-12-10

백그라운드 Chrome 1280×720에서 일반 조준과 서 있는 모델을 촬영했다. 기존 1인칭 캡처와 새 1인칭 캡처는 동일했다. 일반 조준에서 스킨 메시가 렌더링되는 것을 확인했으나 완전한 큐 지지, 자세 전환, 전신 관통 및 양손 정확도는 검증하지 못했다. 에셋은 각진 로우폴리이며 사용자가 요청한 매끄러운 졸라맨 형태에 완전히 부합하는지 추가 검토가 필요하다. 타격 테스트는 하지 않았다.

## PolyOne 리깅 에셋 교체 · 2026-12-10

원본 GLB와 저장된 파일의 SHA-256이 동일하다. 백그라운드 Chrome에서 서기·일반 조준 화면을 확인했고 1280×720 일반 1인칭 비교 이미지는 픽셀이 동일했다. 실제 타격은 하지 않았다. 두 자세의 시각적 자연스러움과 손·큐 접촉, 도달 불가능한 배치에서의 처리, 발 및 몸체의 모든 충돌은 검증 완료되지 않았다.

## 1인칭 스틱맨 손 교체 · 2026-12-10

백그라운드 Chrome 일반 조준에서 오른손/왼손 표시와 전신 화면을 캡처했다. 반대 손 장면에서는 브리지 팔이 화면 가장자리에서 부분적으로만 보인다. 샷 타격과 다른 브리지 배치의 접촉은 확인하지 않았다. 메시 인덱스 선택을 검증하는 단위 테스트를 추가했다.

## 캐릭터 크기와 1인칭 팔 두께 조정 · 2026-12-10

백그라운드 Chrome 일반 배치에서 1인칭 팔과 3인칭 모델의 크기를 시각적으로 비교했다. 축 방향 길이를 유지하며 전완 단면이 줄어드는 단위 검사를 추가했다. 실제 타격과 모든 자세·양손의 접촉은 검사하지 않았다.

## 160cm 표시 크기와 조준 팔 · 2026-12-10

백그라운드 Chrome의 일반 조준 1인칭·3인칭 화면을 확인했다. 1인칭 팔이 지지점 근처에 보이지만, 모든 각도에서 큐와 피부의 비관통 접촉 및 걸음·특수 자세는 검증되지 않았다. 실제 타격은 하지 않았다.

## 1인칭 손끝 접촉과 팔 연결 · 2026-12-10

백그라운드 Chrome에서 일반 조준 오른손·왼손 화면을 확인했다. 두 화면에서 팔이 화면 아래로 이어지고 손끝이 큐에 가깝게 보인다. 맛세이·쿠션·스트로크에서의 메시 관통, 성능 및 실제 접촉은 검증하지 않았다. 공을 타격하지 않았다.

## 조준 팔 안정화와 샷 후 이동 · 2026-12-10

백그라운드 Chrome에서 일반 조준 화면을 열고 타격 없이 마우스 드래그 후 화면을 확인했다. 실제 GLB 골격에 대해 작은 조준 방향 변화를 연속 적용하며 동일 손끝 정점, 관절 회전 변화 및 큐 지지점과의 오차를 자동 검사했다. 자동 이동은 네 쿠션, 경로 외곽, 짧은 둘레 방향, 부드러운 시작·정지와 가상의 마지막 궤적 프레임 이후 다음 선수 수구 선택을 검사했다. 사용자의 이전 요청에 따라 실제로 큐를 타격하지 않았으므로 완전한 실전 샷 사이클의 시각 검증은 하지 않았다.

## 일반 조준 정렬과 자세 연속성 · 2026-12-10

앱 내 브라우저에서 일반·장쿠션·코너·먼 수구 조준 화면을 확인하고 일반 및 먼 수구에서 드래그를 왕복했다. 일반 프리셋은 시선과 큐의 수평 각도 차이가 약 10.75도에서 0도에 가까워졌다. 깊은 도달과 코너에서는 여전히 측면 시점이 나타날 수 있다. 일곱 배치의 작은 왕복 조준에서 지지점의 불연속과 브리지 전환을 자동 검사했다. 연속 영상이나 실제 타격을 통한 전 배치의 떨림 검증은 하지 못했다.

## 가까운 수구 조준 진입 및 표시 일관성 · 2026-12-10

앱 내 브라우저에서 가까운 수구(body-near-entry)를 열어 수정 전처럼 위에서 내려다보는 화면을 확인하고, 일어서기→조준하기 후 수구 너머 두 빨간 공이 보이는 화면을 확인했다. 작은 왕복과 큰 왕복 드래그, 정지 후 재입력을 실행했고 장쿠션 프리셋에서도 왕복 입력 후 화면을 확인했다. 도구는 드래그 속도/연속 영상을 제공하지 않아 정확한 느린/빠른 속도의 모든 중간 프레임은 검증하지 못했다. 일반↔쿠션 브리지의 실제 전환 경계를 통과하는 연속 영상 검증도 남아 있다. 모든 상황에서 떨림이 제거됐다고 보장하지 않는다. 작은 이동 후 발 고정 및 연속 입력 작업 결과 게시를 회귀 검사한다.

## 실제 영상 비교를 통한 로컬 수정 · 2026-12-10

변경 전/후 영상: review-evidence/before.webm, after.webm. 두 영상은 body-near-entry 배치를 열고 일어서기→조준하기를 거친 뒤, 마우스 10px 드래그 12회와 반대 방향 12회를 실행해 기록했다. 30fps로 캡처를 요청했지만 실제 브라우저 프레임 간격은 일정하지 않다. comparison.gif는 두 영상의 첫 8초를 10fps로 나란히 배치한 비교 자료다(왼쪽 전, 오른쪽 후). 4fps로 뽑은 프레임 모음도 검토했다. 변경 전에는 팔 표면이 큐 양옆으로 반복 교체되고 변경 후 해당 패턴은 보이지 않는다. 원래 관절 좌표는 변경 전에도 거의 일정했으므로, 관절 좌표 연속성 검사만으로 화면 문제를 해결됐다고 판단한 이전 결론은 불충분했다.

카메라/눈/발/큐 방향/물리 브리지/신체 선택 및 세 팔 관절 좌표를 before-trace.json, after-trace.json에 보관했다. 쿠션 배치의 추가 왕복 영상은 after-rail.webm이다. 배포판 21곳의 조준 진입 시도(거부 포함)와 로컬 추가 이동·진입을 실행했으나 모든 지점의 최종 정착 자세를 일대일 좌표로 대응하는 완전한 전후 행렬은 작성하지 못했다. UI 전환이 끝나기 전 촬영된 지점도 있다. 다양한 배치 전체에 대한 완료 기준이 충족됐다고 단정하지 않는다.

브라우저 입력 도구는 누른 채 천천히 이동하는 지속 시간 지정이나 임의 마우스 이동 경로를 제공하지 않는다. 실제 UI의 짧은 드래그 반복을 녹화한 결과이며, 사람이 수행하는 단일 연속 저속 드래그 전체와 동일하다고 주장하지 않는다. 일반↔쿠션 경계 전환, 모든 특수 자세, 실제 타격 후 전환의 영상 검증은 남아 있다. 자동 테스트는 보조 검사로 94개 통과했고 정적 빌드를 완료했다. 외부 배포는 하지 않았다.

## 조준 중 버튼 깜빡임과 시야 비교 · 2026-12-10

배포판 조준 중 실제 드래그와 병행하여 연속 캡처했다. 타격, 시선 전환, 일어서기 버튼이 함께 어두워졌다 밝아지는 화면을 확인했다. 원인은 sync의 posturePending→disabled→CSS opacity 연결이었다. 수정 후 같은 방식의 PC 연속 캡처에서는 해당 밝기 전환이 보이지 않았다. 짧은 드래그 왕복 입력이며 입력 지속 시간을 지정하는 실제 저속/고속 단일 드래그 전체와 동일한 검증은 아니다.

body-normal의 같은 발 위치에서 수직 FOV 45/50/55/60도의 서 있는 화면을 확인했다. 55도를 선택했다. 배포판의 같은 프리셋에서 서 있는 화면과 비교했다. 배포판에서는 외곽을 한 바퀴 넘게 이동하며 넓은 FOV에 의한 주변부 늘어짐을 확인했다. 수정 후 전체 외곽 이동을 묶어 실행한 검사는 도구 시간 초과로 완주 여부를 보장하지 못했으며 네 모서리 전체의 일대일 비교는 남아 있다.

브라우저 viewport 설정은 실제 크기에 반영되지 않아 이를 검증 결과로 세지 않았다. 대신 tools/responsive-review.html의 정확한 iframe 크기로 844×390, 390×844 화면을 확인하고 입력했다. 390×844에서 canvas CSS 크기 390×844, 렌더 버퍼 585×1266을 확인해 종횡비가 같음을 검사했다. 세로 화면의 버튼/당점 및 상태문/점수판 겹침을 수정 후 전체 페이지 캡처로 확인했다. 모바일 가로의 동시 드래그/캡처는 시간 초과되어 순차 입력/화면 확인으로 대체했다. 실물 모바일 기기의 터치 검증과 장시간 연속 동작은 미검증이다. handed 프리셋의 스트로크 공간 부족 상태에서 타격 버튼이 비활성화되고 사유가 표시되는 것도 직접 확인했다. 보조 자동 테스트 94개 통과.

## 쿠션 근접 시야 실제 플레이 · 2026-12-10

대표 자동 배치의 기존 눈–공 거리는 장/단쿠션 근접 약 73cm, 밀착 약 68cm, 코너 근접 약 23cm였다. near plane은 1.5cm로 공 표면까지의 거리보다 작아, 코너 사례의 주원인은 near clipping보다 신체 후보 선택이다. 수정 및 조준 재진입 후 여섯 배치의 최소 눈 거리/축 측면 오차를 회귀 검사했다. 95개 검사와 정적 빌드가 통과했다.

앱 내 브라우저에서 코너 근접, 장쿠션 근접/밀착, 단쿠션 근접/밀착, 코너 밀착을 열어 조준 진입과 대표적인 작은 좌우 드래그 및 타격 입력을 실행했다. 코너 근접과 장쿠션 근접에서는 무득점/턴 전환까지 확인했다. 다른 배치에서는 타구 계산/타격 단계 진입을 확인했으나 모든 샷의 정지 후 결과를 끝까지 확인하지는 않았다. 초기 단쿠션 밀착 화면이 측면으로 보이는 문제를 발견하여 측면 오차 기준을 보완하고 같은 배치에 재진입/재타격했다. 밀착구의 아래 부분이 쿠션에 가려지는 물리적 가림은 near clipping과 구분해야 한다.

도구의 짧은 대기 제한으로 일부 모드 전환을 다시 누른 경우가 있다. 모든 배치의 넓은 조준 방향, 연속 영상 및 실물 모바일에서의 실제 타격은 미검증이다. 손 안정화 코드는 변경하지 않았으나 장시간 떨림 재발 검사를 별도로 수행한 것은 아니다. 실제 검증 범위를 넘어 전 방향에서 해결됐다고 보장하지 않는다.


## 자동 큐 각도 · 2026-12-10

보조 검사 98개와 정적 빌드 통과. 기본값 3도 유지, 고정 발 장애물 방향 왕복 시 자동 상승과 복귀, 30도 수동 설정 유지, 같은 입력/다른 이전 자세에서도 같은 최소 적용 각도, 밀착 쿠션의 실제 큐 스윕, 불가능한 당점 차단을 검사했다. 종전 손/브리지 연속성 검사도 통과했다. 초기 가상 목 변경을 모든 경로에 적용했을 때 기존 깊은 도달 연속성 검사가 실패하여 자동 각도 경로에만 적용하도록 수정 후 전체 재실행했다.

실제 앱 내 브라우저에서 b-auto-obstacle의 큰 드래그 및 12px 왕복 드래그를 반복했다. 최종 작은 드래그 기록에서는 3도 기본값을 유지하면서 10.3→10.5→10.8도, 반대로 10.5→10.3→10.0→9.8도로 바뀌고 큰 복귀 드래그 후 3도로 돌아왔다. 손/팔을 관찰하고 canvas 영상을 기록했으며 연속 프레임 시트도 확인했다. 자동 상승 시 머리가 큐 아래에 남아 팔이 시야를 가리는 초기 화면은 실패 사례로 남겼고 목 높이 연동 후 수구와 큐팁이 보이는 화면을 다시 확인했다. 자동 적용 25.5도에서 Enter 타격 입력 후 공 이동, 무득점, 노란 수구로 턴 전환까지 확인했다. 장쿠션 밀착에서 낮은 기본값 5도/실제 약23도 상태로 왕복하고, 수동35도 지정 후 드래그해35도가 유지되는 것을 확인했다.

## 일어서기 수구 시야 · 2026-12-10

수정 전 단쿠션 밀착 배치에서 흰 수구가 화면 아래로 사라지는 것을 직접 확인했다. 수정 후 장쿠션/단쿠션/코너 완전 밀착 배치에서 일어서기 및 둘레 양방향 이동을 실행하고 수구가 화면 안에 유지되는 것을 확인했다. 가까운 수구를 보려고 더 아래를 향하되 FOV나 눈 위치를 바꾸지 않는다. 여러 화면 비율의 투영 검사에서는 수구 중심이 화면 안에 있고 FOV/눈 위치가 유지되는 것을 검사했다. 물리적인 쿠션 가림을 제거하거나 공을 다른 레이어에 그리지는 않는다. 모든 둘레 위치/배치/모바일 실기기를 전부 확인한 것은 아니다.

최종 드래그 영상의 UI DOM 샘플에서 타격/시선/일어서기 버튼 각각의 위치·크기·불투명도·배경색 조합은 한 가지였다. 화면에서 반복적인 점멸은 관찰하지 못했다. 이 기록은 짧은 실제 마우스 드래그를 연속 실행한 것이며 사람이 일정한 저속으로 한 번 길게 끄는 동작과 같다고 주장하지 않는다. 백그라운드 브라우저는 RAF를 정지해 검토 서버에서만 타이머 기반 프레임 구동을 사용했다. 생산 게임의 렌더 루프에는 이 우회가 들어가지 않으며 이 영상으로 실제 기기의 FPS를 주장하지 않는다. 전체 최대 각도 경계/모든 특수 자세와 장시간 실물 모바일 검증은 남아 있다.


## Worker 초기 로딩 회귀 · 2026-12-10

배포 주소의 기본 배치에서 일어서기를 반복 클릭해도 모드가 바뀌지 않고 각도 범위 계산 중 상태가 계속되는 것을 직접 확인했다. 연습 메뉴는 열려 DOM 클릭 자체와 구분했다. 손 포즈 데이터의 top-level await보다 메시지 수신기 등록이 늦었던 것을 수정했다. 80ms 지연 의존성을 사용하는 실행 검사에서 의존성 로딩 전에 수신기가 등록되고 첫 요청 결과가 반환되는 것을 확인했다. 수정한 로컬 기본 배치에서 일어서기, 둘레 드래그, 조준 진입, 시선 전환/복귀, 타격 입력에 대한 상태 변화를 확인했다.


## 드래그 성능 · 2026-12-10

최종 npm test 104개 및 node tools/build.mjs 통과. 새 검사는 유효 자세 재사용 시 원래 최대 스트로크/스윕 유지, 양손, 최소 스트로크 후보 검사, 오래된 요청 취소 및 최종 방향의 중복 계산 방지를 다룬다. 테스트 개수를 실제 조작감 검증의 대체로 삼지 않았다.

원래 RAF를 사용하는 앱 내 Chromium 단일 탭에서 동일 입력을 측정했다. 조준 FPS60→60, 프레임p99 18.0→17.8ms, 입력 처리→렌더 제출p95 1,225.2→21.1ms. 서서 이동 프레임p99 24.2→18.3ms, 8초 입력 적용193→481회, 이동 중 샷 Worker78→0회. 개선된 모바일844×390/touch 공통 입력 에뮬레이션은59.93FPS/p99 17.9ms/최대32.3ms였다. 실기기나 실제 터치 하드웨어 결과는 아니다.

실제 네이티브 마우스로 작은 반복 드래그, 빠른 큰 왕복, 멈춤 후 재개, 서서 이동 및 쿠션 근접을 조작했다. 자동 각도 상승/복귀, 브리지 표시 전환, 실제 타격 후 공 이동과 턴 전환을 확인했다. 연속 녹화와 프레임 시트에서 눈에 띄는 팔 튐은 관찰하지 못했다. 쿠션 드래그 UI 샘플에서 타격/시선/모드 버튼의 위치·크기·투명도·색상·disabled 조합은 각각 한 가지였다. 일반 영상의 모드 버튼은 의도적인 서기 전환을 포함하여 두 상태다. 전체 가능한 배치, 일정한 저속의 인간 드래그, 장시간 모바일 검증은 남아 있다. 상세 조건과 원본 경로는 DRAG_PERFORMANCE.md 참조. 이번 변경은 로컬 검증본이다.


## 국내식 중대와 모서리 · 2026-12-10

109개 전체 검사 및 정적 빌드 통과. 기존 미터값의 대대/61.5mm 검사는 별도 명시 프로필로 유지하고, 새 중대의 실제 메시 bounds·공 규격·포인트20개/간격306mm·지지 높이·큐 스윕·배치 비중첩·밀착구 유효 자세·두 쿠션 연속 반사를 추가 검사했다. 실제 게임의 장/단쿠션 밀착과 코너밀착에서 조준 및 마우스 버튼 드래그 타격을 실행했다. 원래 RAF 녹화와 접촉 프레임을 확인했으며 모든 충돌을 1인칭 화면 안에서 육안 확인했다고 주장하지 않는다. 코너의 양방향 조준에서18→18.3→18도 자동 각도 연동도 확인했다. 드래그8초 측정(891×881/DPR1.5)은60FPS, 프레임p99 17.8ms, 입력 처리→렌더제출p95 22.1ms였다. 실물 테이블 궤적 보정과 실제 고무 단면의 제작 공차는 미검증. 상세 표·이미지·영상·남은 되돌리기 문제는 TABLE_AUDIT.md에 기록했다.


배포 CI에서 새 중대/65.5mm의 정면 완주 샘플이 Pooltool 자체의 동일 시각 위치 점프 검사를 실패했다. 완주 비교의 중앙/팔로우 샘플에15mm의 얇은 두께를 두어 기존 참조 라이브러리의 퇴화된 재충돌 경로를 피한다. 정면 초기0.5초 독립 비교와 게임 엔진의 전체 정면 위치 연속성 검사는 유지하며 허용 오차나 불연속 검사를 완화하지 않았다.


## 조준 자세 연속성 · 2026-12-10

112개 검사와 정적 빌드 통과. 기존 충돌/규격/경기 규칙 검사도 유지했다. 추가 검사는 동일 입력8회 반복의 눈·각도·브리지 길이 불변, 머리 구체의 레일 경계 연속 높이, 실제 Worker의 네 배치 왕복/경계 제한·발 고정·큐 스윕을 다룬다. 전역 후보 교체 없이 실제 yaw가 이동함을 검사했다. 일부 요청은 연속 가능한 해가 없어 제한되며, 이를 통과한 방향의 동일 범위 성능 개선으로 주장하지 않는다.

앱 내 브라우저에서 배포판 문제를 재현하고 수정 후 일반·장애물·쿠션·코너에서 실제 마우스로 왕복/정지/재개를 실행했다. 일반5→6→5도, 코너18→19.3→18도 복귀를 확인했다. 장애물/일반의 연속 녹화와 프레임 시트를 확인했다. 짧은 코너 녹화의 프레임 수는 연속성 단독 증거로 부족하다. 별도8초 재현 입력 측정은60FPS/p99 17.3ms/입력→렌더p95 20.7ms였다. 실제 모바일과 모든 자세/방향의 장시간 검증은 미완료다. 자세한 조건과 남은 보수적 범위 제한은 AIM_CONTINUITY.md 참조.

## PC FPS controls · 2026-12-11
- Native Chrome observed: fullscreen + Pointer Lock, WASD movement, Space aim, Shift+D cue yaw, Ctrl+D tip, independent head look, aim micro movement / elevation key, forward left-drag contact, actual ball playback and score +1 / continuation; Escape. Native trusted key events lacked `code`, so an explicit key fallback was required and verified.
- In-app browser input replay (explicitly not real Pointer Lock): standing movement, aim entry, head-only cue/tip/feet/bridge/direction invariant exact, RMB-return path, Shift yaw/elevation, Ctrl tip, aim micro movement, practice reversal, contact/follow-through, miss/turn switch. Contact 1.17 m/s; first replay median 16.7 ms, p95 16.8 ms. Evidence: ignored review-evidence/fps-replay.json and fps-native-result.txt.
- Native long holds, Ctrl+W browser shortcut capture itself, repeated rail/obstacle stress and broad hardware performance remain unverified. Foreground checks stopped when user input was detected. Worker contact-to-playback latency and subsequent-contact estimation remain documented limitations. Full automated suite/build results recorded after the final checks below.

- Final local validation: `npm test` 120/120 passed; `node tools/build.mjs` passed; `git diff --check` clean. Local replay canvas recording: `review-evidence/fps-input-replay.webm` (explicit input replay, not native Pointer Lock recording).

## FPS HUD · 2026-12-11
- Actual game visuals captured in background in-app browser: standing and aiming at 1920×1080, 2560×1440 and 3440×1440; screenshots in ignored `review-evidence/hud-{standing,aim}-{1920,2560,3440}.png`. Side HUD opacity .78, transparent backgrounds, no enclosing borders. Ultrawide anchors use a centred 2560px safe area.
- F1 press hid and restored the guide. Final turn transition rendered yellow cue-ball graphic and active yellow player. Normal gameplay has no bottom action buttons, strength/bridge diagnostics or permanent centre prompt.
- Existing controller/pose/physics input replay (not native Pointer Lock): head-only invariant held; contact and turn completion occurred. HUD root replacement false and max bounding-box drift within each posture 0px. Guide becomes compact on explicit stance changes, with unchanged layout during continuous input. Evidence `hud-motion-check.json`.
- 1920×1080 native-RAF profiler, 8s each: idle 59.98FPS, aim 60.00FPS, elevation 59.91FPS. HUD mean update 0.070 / 0.044 / 0.082ms, p95 0.2 / 0.1 / 0.2ms respectively. Overall frame p99 24.9 / 22.4 / 25.4ms; elevation max39.4ms; no >50ms frames or long tasks. Evidence `hud-performance.json`. These are local automated profiling figures, not broad hardware guarantees.
- New focused tests cover changed-only DOM writes, gameplay-state immutability, automatic angle/current cue colour/tip, guide state during posture search, finalized score/foul/nickname rendering, and F1 repeat handling. Full `npm test`: 124/124 passed. `node tools/build.mjs` and `git diff --check` passed. Native Pointer Lock input was not re-tested this HUD-only turn.


## Input/state recovery · 2026-12-11
- **Reproduced before fix in the actual browser renderer:** localhost `?stabilityReview=before` drives the existing controller, posture worker and renderer. Long Shift+D, reversal, Shift+W/S, rapid cue/tip/body changes and Space transitions caused `Cannot read properties of undefined (reading x)` at the cue-axis read in `update()`. The same replay then had five readiness timeouts, a frozen eye and no shot. Evidence: ignored `review-evidence/stability-before.json`.
- **Same replay after fix:** no uncaught errors or readiness timeouts; recovery state ready=true/pending=false, manual shot and standing result completed. Evidence: `stability-after.json`. This is explicit input replay, not native Pointer Lock input.
- **Extended real-browser replay:** seven layouts (normal, near long/short rail, frozen long/short rail, frozen corner, automatic obstacle angle), repeated opposing yaw/tip/body inputs and standing/move/reentry; 6,885 replay frames, no JS errors. An obstacle reentry was physically rejected and stayed standing with pending=false; the original harness incorrectly waited for an aiming-only readiness flag there (one harness timeout), subsequently corrected to accept a stable standing state. It was not a game deadlock. Evidence: `stability-suite.json`.
- The first suite's isolated single-event forward movements did not generate a sufficient contact speed and were not counted as successful shots. Replaced that test input with multi-frame back/forward motion. `stability-matches.json`: five actual physics-worker shots, including foul (-1, yellow turn), miss (yellow turn), and three separate target=1 wins/restarts; all returned to phase=aim, standing=true, pending=false. 1,321 replay frames / 1,344 rendered frames; no JS errors. Stronger earlier score-layout shots correctly ended as fouls; the final gentle strokes scored. No outcomes were forced.
- **Native Windows Chrome:** actual Pointer Lock, trusted WASD taps, Space, Shift yaw/elevation, Ctrl tip (including Ctrl+Shift arbitration), aim micro movement, left-held mouse forward drag, score+1/continuation, Esc unlock and reentry were exercised. Released-key readouts were empty. Further native settings checks stopped when Windows accessibility capture became unavailable; no claim of native long-hold stress or three manually completed full games. Long holds/rapid held-channel switches and three short matches above are browser replay through the same controller, not OS key holds.
- **Focused regressions:** incomplete/blocked pose rejection; cancelled same-key reply isolation; stalled worker timeout/restart/new-input acceptance; focus-loss queued-input discard and single stroke release. These fault paths were tested with mock worker/focus state, not claimed as naturally observed browser failures.
- Final checks: 128/128 Node tests passed, static build passed, diff whitespace check passed. No changes to physics algorithms, rules, room, character appearance or HUD design in this stability task. Evidence is local and ignored by Git; not deployed.


## Manual stroke and aiming movement · 2026-12-11
- Verification was entirely in a hidden ChatGPT in-app browser, without using or focusing the user's native Chrome window. The developer replay feeds timed mouse displacement into the production FPS controller, body solver, real physics worker and renderer. It is not native Pointer Lock input or a subjective hardware mouse-feel test.
- Before/after used the same b-closed pose (5 degrees, back 9.6cm, forward 10cm, maximum 3.123m/s) and constant pixel rates. 250px/s: before no valid shot (0.1625m/s below the existing 0.25 minimum), after 0.45m/s. 900px/s: 0.585 -> 1.62m/s. 2400px/s: 1.56 -> 3.123m/s, capped at the unchanged pose maximum. Actual cue request speeds equalled the measured contact speeds. Evidence: ignored review-evidence/stroke-before.json and stroke-after.json.
- The baseline short reversal delivered ~1.412m/s despite 2.08m/s incoming mouse mapping, because its backward samples entered the 40ms average. Contact-through-small-forward-stop clipping is separately covered by a 2mm regression. New event-segment velocity preserves incoming speed before clipping and is invariant across constant-speed 60/125/1000Hz sample streams. The changed input gain is a displacement conversion, not a physics force multiplier.
- Actual background game cases also included frozen rail (back 12cm, forward 0.8cm) and corner (back 18cm, forward 1.6cm), both 3.24m/s after tuning. Their limited forward ranges were retained, not widened by ignoring obstacles. Inspected legacy skin follow limits were larger than these ranges; arm/cue clearance remained limiting, so hand/collision code was not changed.
- Advanced replay verified repeated rehearsal, short quick advance with immediate withdrawal, a long forward stroke, smooth acceleration and a long backswing. The short withdrawal had ~2.3cm maximum follow in one run; long follow reached the certified 10cm stop. Smooth acceleration produced ~1.44-1.54m/s depending on the discrete contact sample. The final forward-leg distance and input-duration metadata excluded earlier rehearsals; the contact-report reconstruction retains its explicit constant-acceleration estimate. At 60 degrees with UI tip x=+0.35, the request used elevation=60 and kernel tip x=-0.35, speed=1.72974m/s; direction remained the solved cue axis. The separate attempted +0.2/+0.15 offset on a constrained normal pose was rejected and retained the valid central tip; it was not counted as successful off-centre selection. Evidence: stroke-advanced.json.
- Aim movement: 12 trials (W/S/A/D over normal/long-rail/frozen-corner layouts). Valid backward/side steps exceeded the former 18cm fence (~22cm in .6s plus the last frame). Some forward directions stopped sooner and two corner directions had zero travel under real geometric limits; other directions still worked and pending=false throughout. Desired rate is exactly 0.345m/s; actual distance is clipped by posture/table feasibility. Evidence: stroke-movement.json. A separate unit comparison establishes exactly 30% of unblocked standing travel.
- The new stroke HUD was visually inspected in the real game while holding: back/front labels, yellow contact plane, white position marker, gap/current speed, and room-to-move guidance. It was hidden after release; same-mode roots/layout are reused, not remounted. Added a stronger small text shadow after inspecting the HUD against the white arm. No FOV/room/avatar/rule/physics-kernel changes.
- Local browser before/after frame median 16.7ms; p95 17.2 -> 17.1ms, p99 17.3 -> 17.4ms. Advanced replay median16.7/p9517.1/p9917.3ms on the first run. These are replay frame samples on this environment, not a broad performance or input-latency guarantee. All replay reports had no uncaught JS errors.
- Remaining limits: native mouse hardware/Pointer Lock feel was not tested because the user explicitly requested background-only work. Full cue inertia/force/shaft flex, accurate sustained tip interaction and real secondary impulses require additional physical modeling. The existing after-contact estimate does not re-simulate the complete mouse trajectory. After separation, follow-through adds no ball energy or spin.
- Final Node suite: 138/138 passed. Static build and whitespace checks passed. Local only; not deployed.

- Final metadata check also rebuilds the contact estimate endTime after changing hitTime, keeping a positive, consistent nominal forward interval. This estimate does not drive live manual cue rendering. The added regression verifies finite nominal follow distance.

- Additional actual browser finding: an intentional review hold left ~36 seconds in the measured forward-leg interval. Idle gaps >120ms are now excluded using the recent mouse packet period, with enough active time to respect the existing speed cap. This is an estimated onset after silence, independent of render FPS, not a hardware measurement. A 2s paused replay still produced 0.45m/s and inputDuration ~0.214s. A focused regression covers an idle flick; 100ms gently spaced input stays subminimum and rests at contact.
- The estimated contact report must satisfy strokeAt(hitTime).offset=0 and speed=the measured impact. Its nominal hitTime is therefore 2*finalBack/impactSpeed, while measured final-leg inputDuration is stored separately. Nominal endTime is recomputed, and the zero-back case has a finite contact pose. Live manual rendering still uses the actual user offset and never this reconstructed pre-contact path.


## 2026-12-11 · Aim movement basis and extended local arm
- Standing movement retains head yaw. Aim movement now uses the accepted cue frame yaw, independent of head turns; 30% standing speed and modifier arbitration remain unchanged.
- The old local arm ignored virtual shoulders. A whole-arm rotation trial extrapolated the asset's shorter shoulder-hand reach above the head; rejected after actual browser inspection. The final arm uses a bounded two-link pose toward the virtual shoulder/hand with downward elbow, preserving original bone lengths and the fixed distal hand vertex. An analytic head-to-arm clearance blend retains the proven baked pose when the 160cm asset and 170cm virtual body's reach differ. Camera/eye/FOV are not moved and meshes are not hidden. Identical inputs reuse the pose; no candidate/vertex re-selection.
- Background in-app browser: inspected near entry, normal, forward extension, long-cushion deep and short-cushion deep layouts. The forward trial elbow changed from y=.348 (eye .246) to y=.098; screenshots then showed the arm below the view. A remaining short-end occlusion in the intermediate IK version was found and resolved with head-clearance blending. Final forward/short-end screens were rechecked.
- Head-turned S movement on a +Z cue moved x=0, z=-.13879 over ~.4s with unchanged tip. A new controller regression checks standing gaze vs aim cue basis, 30% speed, and head independence. Existing actual-GLB contact-vertex/joint continuity regression passed.
- These are real renderer/developer input replay checks, not native Pointer Lock hand-feel or exhaustive all-pose collision validation. Broader hardware performance remains unmeasured. Local checks are followed by Pages deployment at user request.


## 2026-12-11 · Horizontal stroke input
- Changed only the held-mouse adapter: -movementX feeds the unchanged stroke integrator. Left retracts, right advances; vertical-only events are fully ignored, including timing/history. Look input outside strokes, physical speed/range/impulse and follow logic are unchanged. Updated guide/menu/accessibility text and developer replay input axes. Regression checks horizontal reversal/contact, vertical isolation and frozen view.


## 2026-12-11 · Main game shell, modes, preferences and contact shadows
- Added a room-backed typographic main menu (practice, versus, settings, controls), local setup with names/target, AI/online explicitly marked coming soon, and an Esc pause menu. Main menu camera is presentation only; gameplay camera, body/aim and physical kernels are retained.
- Session mode is explicit. Practice resolves reference feedback while keeping the same cue/turn and no winner. Local retains the existing rules. Player records carry id/name/cue/color; the current avatar and both shared-material first-person arms are tinted with the cue color without changing rig/mesh/outline.
- Nine preferences (look, standing/aim movement, yaw, elevation, tip, stroke, graphics, volume) persist in localStorage with default restoration. Defaults retain current controls. Low/medium/high adjust render resolution/shadows; sound gain uses the saved volume, including safe mute.
- Pause freezes simulation playback and body transitions; focus/lock cleanup uses the existing controller. Restart aborts pending shots; practice repeat can abort an in-flight shot and restore its snapshot. Placement uses the existing validated coordinate editor; advanced diagnostic UI is collapsed.
- Actual background UI checks: main/settings/versus/local form, names 민수/지수 and target=3 in HUD, sensitivity changed 1.54->1.55 and persisted after reload, defaults restored, practice editor/coordinate entry, controls screen, menu return. Browser input actions sometimes timed out after taking effect; DOM state was checked instead of blindly repeating. The background browser denied Pointer Lock (not granted); native lock/fullscreen resumption and hardware feel are not claimed as verified this task.
- Real worker/controller/render replay: six shots across practice/local with foul, miss and score. Practice always kept white, winner=null; local foul/miss selected yellow player 지수/#e7b72d, score at target1 selected white winner. All shots completed with no uncaught errors. Practice restoration matched all four pre-shot positions; a 1.2s paused playback retained exactly the same positions. Replay uses subdivided 8ms mouse packets because background RAF throttling can otherwise turn an artificial one-packet replay into a false idle flick. Early coarse replays correctly produced additional fouls and were not counted as score verification. Evidence: ignored review-evidence/shell-modes.json.
- Contact shadows: preserved directional shadow maps and added a shared small radial opacity map with a dark filled center and feathered edge. It follows the projection of ball height along the actual directional light and fades/spreads in flight. A first centered blob still left a ring in a close-up and was corrected for light projection and stronger inner density; final near-cue screenshot showed a filled dark contact area. This changes rendering only.
- Unit suite and static build are run before Pages deployment; no AI/network gameplay implemented. Remaining limits include unverified native menu Pointer Lock interactions, hardware quality settings, and exact cross-device rendering appearance.

- Final local checks: 142/142 Node tests passed; build and whitespace checks passed. Additional mid-shot repeat replay restored the exact pre-shot ball positions with no errors (review-evidence/shell-midshot.json). Main/setup/settings/editor/controls were observed in the background browser; native Pointer Lock remains unverified in this environment.


### 2026-12-11 · Yellow opening and drag placement
- Practice now starts from the supplied photo layout: white and red on the left, the second red on the right with yellow slightly above it. Positions are proportional to the existing regulation-sized playing surface; ball size and physics are unchanged.
- New sessions and restarts begin with yellow (both practice and local). Practice HUD follows the yellow player; existing rule-resolution API and scoring logic remain unchanged.
- Replaced numeric coordinate entry with an overhead canvas editor. Select/drag balls, then apply. Pointer capture preserves the grab offset; cushion boundaries clamp the ball centre and overlapping placements are rejected. No placement work runs in the gameplay render loop.
- Background in-app browser: visually confirmed photo layout, yellow cue/HUD, dragged white and yellow, applied, closed/reopened to confirm positions, attempted overlap/outside drag, restored opening layout, and confirmed local yellow first turn. Native Pointer Lock remains unavailable in this browser; no stroke/hardware-play claim is made for this change.
- Existing 142 tests passed; 3 additional placement checks cover the photo layout, physical boundaries/overlap, and pointer capture/offset/end behavior. Build and whitespace checks passed.
### 2026-12-12 · Aim adjustment and live cue contact

- 150 Node tests and the static build passed. Tests exercise a returning cue ball with the cue held and withdrawn, a high-speed shaft crossing, and one penalty for repeated contacts even after scoring.
- In the local in-app browser, controller replay exercised a long rail, a corner and a deep reach. With angle, tip and 25 mm stance edits, all three retained the same horizontal aim. A long-rail replay used 8.75° for a requested 6°.
- The rendered game and browser worker played a cushion return with the cue held (one cue contact) and the cue withdrawn (no cue contact). A clean shot scored normally. A practice shot hit both reds and a red then contacted the cue; the game recorded the cue foul, keeping the same player and score.
- Browser replay used the game controller and worker, without native Pointer Lock. Hands-on mouse feel, visual stability across hardware and measured frame-time regressions were not verified.

### 2026-12-12 · Keyboard response review

- Local browser replay reproduced a 4° stored angle with a rendered 13.5° cue. Before the change the short raise did not change rendered elevation. After the change, the same short raise moved the rendered cue in roughly 23–69 ms across observed runs. Q/E, subsequent R/F taps, Shift+WASD and aim movement produced changes. Held inputs continued to travel; release settled without further movement in the final replay.
- Alternating taps left no held keys, and the simultaneous Q+R+Shift+D trial updated the pose. This measured the game controller, worker and browser frames under replay, without native Pointer Lock or hardware key latency measurements.

### 2026-12-12 · Billiards room visual and performance review

The fixed entry scene ran in the same local in-app browser, at 1280 × 720 CSS pixels and DPR 1.5 in high quality. Each sample includes 150 frames after a 1.2 s warmup. CPU time is measured through the render submission on the main thread, without a GPU timer.

| Measure | Before | After |
| --- | ---: | ---: |
| Mean FPS | 59.6 | 59.9 |
| Mean frame time | 16.78 ms | 16.69 ms |
| p95 frame time | 17.20 ms | 18.80 ms |
| Mean CPU time through submission | 2.12 ms | 1.58 ms |
| Draw calls | 166 | 67 |
| Triangles | 17,800 | 27,446 |

- Low quality with DPR 1 and shadow maps disabled measured 60 FPS, 16.68 ms mean frame time, 21.00 ms p95 and 1.25 ms CPU through submission. Baked floor contacts remained visible. The pass is a viewport-level comparison under a roughly 60 Hz browser frame cap, not a device-wide performance guarantee.
- Browser screenshots cover entry, menu, furniture close-up, table, walking, aim and live stroke. The walking replay reached all five waypoints around the single table. Aim and stroke were rendered via the real game controller in the browser; native pointer-lock feel was not measured.
- The final meshes were simplified after the first screenshot to reduce entry triangles from 35,142 to 27,446. The ceiling and window accents were lightened after the first visual review.
- Node tests: 150 passed, including full circulation and collision against room walls, the counter and sofa. Static build and whitespace check passed.

### Wall scoreboard

Local browser replay verified the wall display against the match state after the yellow opening, a real scoring shot, an opponent-ball foul and turn change, undo, practice reset and a practice scoring shot. The board also displayed the configured target and player names. 150 automated tests and the static build passed.


### Continuous Q/E aiming

- The same solver replay produced 11 elevation or bridge-support jumps before the change and zero after it, using thresholds of 0.24° of elevation or 5 mm of support motion per 0.115° yaw edit. The largest reproduced elevation jump was 1° with an obstacle ball immediately behind the cue ball.
- In the local browser, input replay exercised taps, held presses and Q/E reversals in normal, obstacle and frozen-corner layouts. The largest sampled change was 0.128° of yaw, 0.138° of elevation and 4.0 mm of bridge-support travel. All three runs finished with both keys released. This exercised the real controller, worker and rendered scene without measuring native keyboard latency.
- 152 Node tests passed. The static build and whitespace check passed.


### Practice repeat and pause window

- Local browser controller replay took a real shot in practice and local play. Z restored the exact pre-shot ball positions and match snapshot only in practice, cleared the repeat hint and did not interrupt the held stroke.
- At 1280 × 720 the pause dialog was centered with all actions visible. Settings, controls, Escape back from settings and returning from the ball editor were exercised. Native Pointer Lock was unavailable in the embedded browser, so the shot replay runs through the input controller.
- 154 Node tests passed. The static build and whitespace check passed.


### Live cue impulse comparison

- Baseline 3f6f36a and the local correction ran 1,044 matched isolated-ball shots each. The matrix covers 29 offsets, 3 cue speeds (0.65, 1.6 and 3.2 m/s), 6 applied elevations (0°, 3°, 10°, 20°, 45° and 65°) and two follow-through conditions. The requested heading was fixed throughout the isolated sweep. CSV records vectors for the cue, contact and normal, launch velocity and spin, linear and angular impulse and lateral displacement. JSON also records trajectories up to the first rail.
- All 522 held follow-through cases in the stress replay triggered the duplicate cue impulse before the correction, and all 522 completed without early cue recontact after it. The initial velocity and angular velocity matched exactly before and after. Central and vertical-only offsets produced zero lateral heading to the recorded precision, and left/right offsets mirrored.
- At 3° and 1.6 m/s with 20% right offset, immediate squirt was 0.580° left in both builds. By 10 ms the heading was 5.001° left before and 0.547° left after, with 1 m lateral displacement decreasing from 8.55 cm to 0.25 cm. The same test at 40% offset measured 12.450° left before and 1.013° left after at 10 ms.
- The browser replay used the game input controller, actual posture and physics workers, and renderer for center, follow, draw, both sidespin directions, a cut, cushion rebound and 70° massé. The applied horizontal cue axis held through all tip edits, even when the draw elevation went from 3.75° to 10.25°. Near the first object-ball collision the follow shot moved forward at about 0.206 m/s and the draw shot moved backward at about 0.129 m/s. The 5° mirrored shots launched at -0.580° and +0.580°. The 70° shot elevated and curved. Browser replay supplies deterministic mouse motion without native pointer lock input.
- All 155 Node tests and the static build passed. The baseline CI data reproduced 120 independent planar kernel comparisons and 12 complete planar shots, with maximum endpoint error 0.020 mm. This comparison covers the planar regression path. Real-table validation of 3D curvature and cue/cloth coefficients remains open.
- To reproduce the isolated sweep, run `node tools/impact-audit.mjs review-evidence/impact-after`. The same script at the baseline generates the paired input data for `tools/plot-impact-audit.py`. To reproduce the browser scenarios locally, open `?liveCueReview=1&impactReview=1`.


### Eye alignment during aim movement

- Local browser input replay exercised the normal, oblique normal, side-tip, frozen long-rail and frozen-corner placements through the game's controller and rendering loop. Cue yaw held in all five cases. All five kept their applied cue angles through the replay. The former straight-shot transition from 5° to 33.75° stayed at 5°. In the oblique normal shot, the former 2.8 cm eye offset was inside the 3 mm alignment target after the change. The straight shot still accepts a slight side view at the end of its lateral reach and returns to the shaft when stepping back.
- Across the frozen-corner browser passes, the largest frame-to-frame camera displacement was about 4.8 cm before and 0.46 cm after. The underlying eye-pose displacement fell from about 12.2 cm to 0.85 cm. The browser uses input replay, not native pointer lock.
- Regression cases cover the full 10 cm lateral reach with 5° held, re-centering on return, and movement across the corner boundary in both directions with connected eyes and consistent yaw.

### Aim entry and movement recovery

- A short-rail deep-reach fixture previously rejected a 5.75 mm forward step even though the exact existing angle, 9.75°, had a valid stroke there. The new regression checks foot movement, unchanged heading and elevation, and bounded shoulder travel.
- Local browser controller replay covered two headings from the practice opening and a local-match opening. Eye offsets on Space entry were 3.2 mm or less from the cue's horizontal line. All four movement keys moved the stance while holding cue heading and angle. Manual look remained fixed during movement and the right-click action restored the aiming gaze. A separate deep-reach browser placement accepted W and S at 5°. Native Pointer Lock input was outside this replay.

### Eye alignment during cue turns

- Before the fix, an ordinary 5° pose drifted 12.5 mm from the shaft after a 6.88° turn, although an axial stance passed the constraints at the same feet and angle. In the opposite direction the entry had used nearly all the virtual neck's lateral travel. The regression covers 3.44° of turning on either side of entry with at most 3 mm lateral error and bounded eye movement.
- In the local browser, controller replay turned Q/E in both directions from two practice headings and one local-match heading. The virtual eye stayed on the horizontal axis of the cue to the sampled precision, with fixed feet and applied elevation. This exercised the game worker and renderer. Native keyboard and Pointer Lock were outside the replay.

### Cue turns after a foot adjustment

- Previously, both one-milliradian cue turns could fail after moving 25 mm sideways with a ball behind the cue ball, or after stepping 25 mm back from a long rail. The regression reproduces both with real movement and verifies exact yaw, fixed feet and bounded eye movement.
- The local browser replay exercised all four movement keys followed immediately by a Q tap and held Q/E in practice and local play. On the obstacle and long-rail presets, moving then holding Q/E turned the cue by about 0.66° each way while preserving the resulting feet. The replay uses the controller, posture worker and renderer. Native keyboard input was outside this check.
- All 160 Node tests and the static build passed.

### Sideways aim movement stops at eye alignment

- In the local browser with the same replayed input as the baseline, held A stopped after 8.9–9.7 cm of movement across two practice directions and one local-match direction. Eye offset stayed within 3 mm, down from about 6–7 cm for the same hold before the change. The HUD displayed the Space hint and D and Q worked after the limit. This replay used the game controller and renderer without native Pointer Lock.
- The regression covers the boundary with forward and reverse movement, a simultaneous cue turn and lateral step, and alignment recovery from a pose already off-axis.

### Readable stroke markers

- The local browser displayed the new markers with the cue withdrawn and with both markers at the contact position. The diamond remained visible above the track in both states. Releasing the replayed stroke hid the HUD. The six HUD tests and static build passed.

### Lowest angle on a fresh aim

- Browser controller replay stood up from a 24° preset and returned to aim at 3.75° with a 0° base. The frozen long-rail layout started at the lowest usable 24.5° with the same 0° base. R/F worked after both transitions. The configured player and simulation caps are 80°.
- The frozen-rail regression compares the lowest comfortable entry to the prior score-based selection. All 162 Node tests and the static build passed.

### Near-vertical massé

- A domestic-table test layout accepted a continuous raise from 80° to 89° with a supported massé bridge and a finite stroke envelope. The spatial simulation accepted the 89° strike, registered slate contact and produced finite ball motion.
- Local browser controller replay raised the cue from 80° to 88.97° with fixed feet, then struck the ball at 1.12 m/s and registered slate contact. This used the real game input controller and physics worker with replayed input. All 163 Node tests and the static build passed.

### Strong steep draw strokes

- Local browser controller replay used a white cue ball 41.9 cm from the rear cushion and a centered lateral tip offset of −0.50R vertically. With the same fast input, the 80° strike increased from 1.20 to 2.03 m/s and reached its first 20 cm backward in 0.55 s, down from 0.93 s in the previous simulation. At 89° peak backward speed increased from 0.39 to 0.67 m/s. Both post-change fast shots reached the rear cushion. The 80° weak shot remained at 0.60 m/s with 9.49 cm backward travel. At 65° the fast shot still only drew back 0.44 cm at this offset.
- The browser replay exercised the actual controller, worker and renderer with deterministic input events. These values are simulation results for the specified layout. Player effort and near-vertical tip and slate interactions were not calibrated against a physical shot.
- The regressions check the ordinary shot speed factor and a full-speed near-vertical strike with finite motion and slate contact. All 163 Node tests and the static build passed.
