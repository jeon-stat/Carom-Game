# Architecture and source review

> 최신 신체 자세·카메라 구조: [BODY_POSTURE.md](BODY_POSTURE.md). 이 문서의 이전 카메라/큐 축 강제 정렬·고정 눈 거리·기울기 반경 설명은 새 구조로 대체되었습니다.

## Existing implementation and decision

The previous release already had deterministic cloth motion, 3D angular velocity, cue impulse, squirt, rough ball collisions, Han cushion response, continuous collision detection, a worker, and elapsed-time trajectory playback. These kernels and the static deployment remain. Replacing the entire engine would discard the independent numerical baseline without solving player posture.

The former three-ball layout, 12° cue limit, shaft-ray clearance and free camera placement were insufficient for the new requirements. The scene now has white/yellow/two red balls, hand-only articulation, a ground perimeter stance model, coupled constraints and spatial flight. It remains a four-ball **practice** simulator; official scoring/turn competition is not implemented.

## Runtime responsibilities

| Module                    | Responsibility                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| main.js                   | Three.js scene, metric table/cue and four ball meshes                                        |
| app.js                    | Input, immutable shot snapshot, UI and stance/camera lifecycle                               |
| posture.js                | Support candidates, shared articulated hand pose, hand clearance, two-arm/eye/feet geometry  |
| bridgeHand.js             | CC0 skinned anatomical hand, connected forearm and pose-space skin contacts                  |
| shotConstraints.js        | Full tapered cue sweep, minimum angle, allowable pose/ranges and stroke/strength bounds      |
| stroke.js                 | Tip motion with chosen impact speed and available follow-through                             |
| physics/models.js         | Retained pooltool-compatible planar kernels and ballistic evolution state                    |
| physics/spatial.js        | Vertical cue impulse, slate bounce, airborne sphere/finite rail collisions, estimated miscue |
| physics/engine.js         | Event scheduler, quartic sphere CCD and piecewise sphere/box CCD                             |
| physics/contact.js        | Estimated finite-duration secondary contact report                                           |
| trajectoryPlayer.js       | Position, height, velocity and rotation playback; final frame is authoritative               |
| debugView.js / presets.js | Geometry/vector overlays and 20 reproducible layouts                                         |
| sound.js                  | Local Web Audio impacts, enabled only after a player gesture                                 |

The worker receives one frozen request. Reset aborts it; a token prevents stale results from modifying the current game. Playback starts at cue contact, after the trajectory is prepared. Collision frames are retained. Python exists only under tools/reference and in CI; the static build excludes it.

## Camera and input

Ground position and eye position are distinct. A candidate stance places both arms within reach, chooses a bounded upper-body lean and fits a prescribed eye in the cue sagittal plane. Changing handedness changes shoulders, feet, grip and bridge while retaining that eye plane. High elevation never introduces a lateral spectator offset. `firstPersonRig.js` defines the authoritative eye/focus; `armGeometry.js` chooses a feasible partial-forearm direction within the existing stance envelope. There is no full-body character rig.

Stance changes walk along a perimeter instead of cutting across the table. During a shot the stance is frozen. Follow-through finishes, the hand withdraws, and the eye rises toward 1.59 m above the floor. The eye never tracks a moving ball. Observation remains active after stopping until the player returns to aim. Deliberate perimeter walking, head turns and stepping backward are supported. Bending into aim hides the cue/hand until the eye reaches the aligned posture. Aim then updates eye and cue together without a lagging orbit. Standing blends only the head offset relative to the same feet. A fixed 58° vertical FOV is retained; seeing all four corners from every stance is not guaranteed, so the player can step back.

## Reference projects actually inspected

- [tailuge/billiards, b53b8ab](https://github.com/tailuge/billiards/tree/b53b8ab59e70c30fe4c23e1c44a60b6166fb0209): `src/model/physics/physics.ts`, `src/utils/cueintersect.ts`, `src/view/camera.ts`, `src/view/cuehit.ts`, physics/camera/cue parameter tests and LICENSE. Its slip calculation and impulse-based motion are useful comparison points. Its cue ray intersection does not provide this project's swept tapered volume or anthropometric feasibility. Its camera includes orbit/spectator views rather than the requested grounded player. GPL-3.0 code was inspected, not copied or imported.
- [pooltool 0.6.0](https://github.com/ekiefl/pooltool/tree/v0.6.0): retained Apache-2.0 kernels and independent Python oracle. Unlike a generic rigid-body replacement, this preserves explicit billiards slip/roll and spin behavior.
- [pooltool, 6004a1f](https://github.com/ekiefl/pooltool/tree/6004a1fdfe0261bb7e9310e2d5f5eff965f93626): dimensionality declarations, instantaneous 3D cue impact, frictional ball/table response, airborne evolution, camera and stroke code were reviewed. Vertical motion is a separate capability, not proof that a 2D engine's height animation is physical.
- [pooltool documentation](https://pooltool.readthedocs.io/en/latest/) and [theory](https://ekiefl.github.io/2020/04/24/pooltool-theory/): event evolution and ball/cloth contact mechanics.
- Dr. Dave's [elevation](https://drdavepoolinfo.com/faq/cue/elevation/), [swerve](https://drdavepoolinfo.com/faq/swerve/factors/) and [contact time](https://drdavepoolinfo.com/faq/cue-tip/contact-time/) resources were reviewed. The FAQ landing page was blocked by site verification, so accessible specific pages were used.

License details and the spatial model attribution are in THIRD_PARTY_NOTICES.md. Reference comparison is not a claim of agreement with a real table.

## Current bridge revision · 2026-12-09

`bridgeContext.js` names seven situations; `anatomicalPose.js` articulates one metric hand continuously. `handSkeletonFrames.js` is shared by rendering and exact hand-vertex candidate checks in `handSkinCollision.js`. CC0 bone-local data is compiled from the shipped GLB. Fixed feet, the standing/aim split, and frozen shot snapshots remain. Eye/arm candidates must physically clear one another. Normal controls stay unchanged; side/top cameras and cue travel inspection are developer-only. See BRIDGE_SYSTEM.md for current assumptions and limitations; older walking/stepping descriptions above are release history.
