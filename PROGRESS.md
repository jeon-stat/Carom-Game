# Implementation progress

## Phase 1 — player and viewpoint

Implemented and executed before extending contact physics: ground perimeter position, two-arm reach search, handedness affecting the whole pose, automatic bridges, shared procedural hand/collision pose, bounded eye and a frozen shot stance. The browser was used to shoot and observe. Subsequent visual inspection corrected the high-angle eye offset. Pelvis is a virtual ground-constrained point; no full body is rendered.

## Phase 2 — coupled constraints

Implemented and tested: tapered cue swept volume, hand/ball/support clearance, dynamic minimum and feasible angles, tip feasibility map, gripped stroke bounds, maximum/comfortable speed, exact chosen impact speed in the stroke, reason for blocked shots and compact practice controls. Fixed 12° legacy clearance expectations remain tested explicitly under the former limit.

## Phase 3 — advanced physics

Implemented and executed: 3D velocity/spin, ballistic flight, slate impulse, finite spatial rail collision, 3D airborne sphere impulse, natural cloth-friction swerve/massé, deterministic estimated chalk-slip onset and timed contact-interval reports. Tests cover mirrored massé, high-angle bounce, changed angle/speed and close thin cuts. The original planar solver remains independently comparable.

The allowed interim contact model is explicitly approximate: double-hit/push reports do not integrate leather-tip compliance or secondary force into the trajectory. Exact ni-kkŭ/post-foul physics is **not completed**. Spatial coefficients and human strength/reach are not experimentally calibrated.

## Phase 4 — visual and interaction refinement

Implemented: separate left/right procedural hand articulation, open/closed/rail/raised/compact/massé configurations, pose smoothing/hysteresis, stable bridge during stroke, accelerated cue and finite follow-through, hand withdrawal, grounded observation transition, high-angle eye/cue clearance, responsive controls and local synthesized impact sound. A panel provides 20 required layouts, editable coordinates and geometry/velocity/spin/friction/trajectory diagnostics.

The hand is a lightweight procedural asset; photo-level skin anatomy and deformable hand transitions are not completed. No full-body character or unnecessary external renderer/backend was introduced.

## Remaining evidence and work

- Fit friction, slate bounce, cushion and cue parameters to measured trajectories on a real carom table.
- Add a compliant finite-contact tip solver for true secondary impulses and calibrated foul adjudication.
- Validate reach/strength against people of the specified stature and improve joint-limit modeling.
- Refine the licensed anatomical hand’s high-angle skin folds and increase the poses where its partial forearm exits the eye view cleanly.
- Model cushion launch, exact sloped rail contact, shaft flex and lost-ball floor motion if those become required.

These are specific remaining physical/visual limitations, not claims hidden by scripted ball motion. GitHub Pages remains the entire runtime; local files and a running PC are not required after deployment.

## Release verification

Code release `94b4021` passed [independent numerical CI and Pages deployment](https://github.com/jeon-stat/Carom-Game/actions/runs/48013301967). The public page was played directly. A subsequent short-backswing feasibility-map boundary correction has its own regression tests; see TEST_RESULTS.md. The production architecture remains static Pages only.

## First-person correction · 2026-12-08

The earlier camera/body arrangement could show the bridge side-on at high elevation. It has been replaced by a prescribed eye in the cue sagittal plane; body candidates must fit it. Aim and cue update together. Standing interpolates head offset at the same feet, and the target is frozen through the stroke. No lateral hand-showcase camera is used.

The primitive hand was replaced by a CC0 anatomical skinned mesh with a connected partial forearm. Metric bone lengths, mirrored handedness, finger support, bounded skin contacts and finite rounded tip tangency are checked. Shaft taper now matches its clearance envelope. Backswing cannot withdraw the tip behind the bridge. Ball physics modules and the physical coefficients were not changed.

The required scenarios were played and captured in [18 screenshots](docs/VISUAL_REVIEW.md). A visible forearm cut is suppressed by omitting hand rendering in affected rail/high poses while retaining support constraints and the same eye. This is an explicit remaining visual limitation. High-angle skin folds still need refinement; see FIRST_PERSON.md.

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
