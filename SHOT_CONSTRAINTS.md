# Coupled shot feasibility

> 최신 신체 자세·카메라 구조: [BODY_POSTURE.md](BODY_POSTURE.md). 이 문서의 이전 카메라/큐 축 강제 정렬·고정 눈 거리·기울기 반경 설명은 새 구조로 대체되었습니다.

> 2026-12-09 최신 변경: 팔·전완과 팔꿈치 IK를 제거하고 사전 정의 손 포즈·비동기 자세 탐색으로 교체했습니다. 아래의 팔/전완 관련 설명은 이전 구현 기록입니다. 현재 구조·FPS·스크린샷은 [BRIDGE_PERFORMANCE.md](BRIDGE_PERFORMANCE.md)를 보세요.

## Anthropometric assumptions

assets/player-profile.json contains stature 1.70 m, standing eye height 1.59 m, shoulder height 1.39 m, shoulder width 0.37 m, arm reach 0.70 m, pelvis height 0.91 m, lean limit 0.38 m, hand dimensions, grip search, bridge thresholds and strength assumptions.

The user's stature is specified; the other values are representative **estimates**, not a measured Korean anthropometric percentile. [NASA anthropometric dimensions](https://ntrs.nasa.gov/api/citations/19710016468/downloads/19710016468.pdf) and [functional reach guidance](https://www.nasa.gov/reference/4-0-physical-characteristics-and-capabilities-vol-2/) inform the choice of variables. They do not establish a single fixed reach or strength for every person of this stature. Current acceleration/stability coefficients require player calibration.

## Position search

The feet and pelvis have a ground footprint outside the frame. A perimeter parameterization prevents traversing the table or cutting a corner during stance changes. For each bridge and grip distance, candidate perimeter offsets, lean distances and lean directions are evaluated. Both shoulder-to-hand distances, minimum grip-arm reach, shoulder height and eye/cue clearance must pass. The eye is bounded near the actual feet, below standing eye height.

Search is finite and conservative. Failure means **the configured model found no supported pose**, not proof that no real person could execute it. No mechanical rest, extension cue, jumping onto the table, torso/leg IK or exact joint-angle model is included.

## Automatic bridge

Candidates use several lengths, not just ball-to-cushion distance. Open/closed normal, rail, raised, compact and massé poses share articulated finger coordinates with the renderer. Finger capsules and flattened palm/wrist ellipsoids test nearby balls; table/rail support and at least two supported fingertips are required. Support height, cue angle and reach determine candidate eligibility. Stability, natural arm reach and continuity score select among valid candidates.

Previous bridge type receives a small hysteresis preference. Anatomical bone transforms update synchronously with the solved cue axis, and the stroke freezes the chosen hand. The high-angle pose spreads support fingers beside the cue ball instead of through it. A nearby off-axis ball can force a compact bridge or make only one hand viable. The licensed hand skin follows these same bone coordinates. Bounded pose-space skin corrections remove small shaft/support overlaps; this is not a continuous deformable hand collision solver.

## Cue sweep and coupled ranges

The cue is a 1.45 m taper from 6 mm shaft radius to 15 mm butt radius. Swept geometry covers all axial positions from maximum backswing through follow-through. Taper radius accounts for the furthest-forward cue position. Sphere distance minimizes over this volume; rail/cloth checks split at table/frame boundaries. This catches the butt hitting an obstacle even when a thin tip ray misses it.

Minimum angle searches actual cue clearance **and a supported body/hand pose**. User elevation is continuous in concept and sampled at 1° in the controls; current feasible integer-angle ranges are calculated from the same geometry. Higher angles can be unavailable between two feasible ranges. They are not assumed possible because they lie below a global maximum.

Backswing and follow-through use a conservative 2 mm search. Backswing also leaves at least 20 mm of tip ahead of the actual bridge channel; the cue cannot slip backwards out of its support. Grip travel must remain inside arm reach, and the cue cannot sweep through cloth, rail or stationary obstructions behind the tip. Forward object balls require time-dependent contact analysis, rather than treating their initial positions as fixed follow-through obstacles.

Maximum tip speed follows the available acceleration distance, bridge stability and elevation. Comfortable speed uses a lower acceleration assumption; it is displayed separately and does not prohibit stronger possible strokes. The power control caps the actual chosen percentage and shades unavailable power. “Maximum” means maximum under this model. Above 60°, the cue-speed estimate blends out the cosine penalty, reaching the existing axial acceleration budget at 80°. A short backswing and the massé bridge's stability factor still reduce the speed ceiling. The blend angles are gameplay estimates. Ball impulse, spin and slate contact still use the usual physics at the delivered speed. [Massé stroke technique](https://drdavepoolinfo.com/faq/masse/technique/).

The tip map is sampled at 0.1R spacing; dark cells are unavailable at the current angle, amber cells indicate increased miscue risk. Selecting a new point rechecks geometry, rather than trusting the coarse map. A valid point can become invalid after changing direction/angle/hand; shooting is then disabled with a reason. The outer 0.70R cap is only a general offset bound. The finite rounded leather additionally requires `offset × tipCurvatureRadius ≤ shaftRadius` (about 0.566R for this profile), so a contact must lie on the real cap. The selected spherical contact remains the physics input; the shaft axis is translated by the cap normal to make that contact tangent.

## Known approximations

- Discrete stance/bridge search, geometric arm envelopes and engineering strength model; no joint biomechanics or fatigue.
- Hand feasibility uses capsules/ellipsoids and an estimated partial-forearm envelope. The rendered anatomical skin has vertex clearance regression checks and bounded contact correctives, rather than a general continuous skin collision proof.
- Conservative rectangular rail volume; cue shaft flex and detailed rounded tip/rail deformation are absent.
- Near-object foul risk/report uses the estimated contact model in PHYSICS.md. It is a separate result from physical pose feasibility.
- The diagnostic view visualizes the modeled volumes, not a guarantee that a measured human body fits them.

## 브리지 개선 · 2026-12-09

현재 자동 선택은 [BRIDGE_SYSTEM.md](BRIDGE_SYSTEM.md)의 7가지 상황을 사용합니다. 일반 오픈은 선택하지 않습니다. 후보에 실제 손 스킨 정점 검사를 추가했고 프레임별 손끝 지지·회전된 손바닥·머리/팔 간격·최소 스트로크를 검사합니다. 전진 시 샤프트 굵기에 따른 피부 여유로 팔로우스루를 제한합니다. 신체/피부 보정은 추정 모델이며 공 운동 커널은 변경하지 않았습니다.
