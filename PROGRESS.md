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

## 시선과 조준 조작 통합

일어서기와 조준하기에서 화면 드래그가 같은 조준 방향을 변경합니다. 일어선 상태에서 방향을 바꾸면 해당 자세를 찾아 외곽을 따라 이동하며, 타격 직후에는 사용자가 방향을 바꾸기 전까지 발 위치를 유지합니다. 테이블 외관은 파란 천, 짙은 레일 및 둥근 프레임으로 수정했습니다. 물리 충돌 규격은 변경하지 않았습니다.
