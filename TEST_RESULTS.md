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

## 시선과 조준 조작 통합

일어서기와 조준하기에서 화면 드래그가 같은 조준 방향을 변경합니다. 일어선 상태에서 방향을 바꾸면 해당 자세를 찾아 외곽을 따라 이동하며, 타격 직후에는 사용자가 방향을 바꾸기 전까지 발 위치를 유지합니다. 테이블 외관은 파란 천, 짙은 레일 및 둥근 프레임으로 수정했습니다. 물리 충돌 규격은 변경하지 않았습니다.
