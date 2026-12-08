# Verification record — 2026-12-08

## Automated behavior and geometry

`npm test`: 54 tests. Coverage includes original cue sign/rotation/playback regressions; quartic CCD; draw/follow and spin; energy and bounded motion; ground feet and two-arm reach; handed eye/stance changes; compact/rail/raised/massé supports; full tapered cue sweep; exact chosen tip speed at contact; constrained stroke length; all 20 reproducible four-ball layouts; right-hand blocked/left-hand possible layout; thin legal close cut vs estimated double contact; spatial ballistic/slate/rail/sphere motion, mirrored massé, angle/power effects, miscue onset and finite four-ball spatial trajectories.

Test fixtures are initial conditions. The scenarios call the real solver; they do not substitute prerecorded trajectories. Assertions about reach are relative to the configured model. Contact tests assert the explicit estimated report, not a calibrated foul verdict.

## Independent numerical regression

The last successful production reference artifact ([run 48005226277](https://github.com/jeon-stat/Carom-Game/actions/runs/48005226277)) was downloaded and rerun against the updated planar solver. Only the request profile identifier was updated to the new profile name; numerical inputs and expected outputs were unchanged.

- 120 kernel comparisons: maximum component error 4.973799150320701e-14.
- 8 complete planar shots: maximum endpoint error 0.0000145171064016236 m (about 0.015 mm).
- Exact draw first 0.5 s: maximum component error 0.0000010000000010279564.

The current CI generator additionally covers cue angles up to 80° and four high-angle planar shot projections, for 12 complete shots total. A fresh CI result is required before Pages deploys. These are planar reference comparisons, not validation of spatial flight or double-hit forces.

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

No measured real-table data has been fitted. Ballistic/slate/airborne behavior is tested against equations and invariants, not a complete independent spatial simulator. The hand is procedural, not a scanned or photorealistic asset. Ni-kkŭ/push detection does not apply secondary impulses; actual post-foul dynamics and exact rule adjudication remain unverified. A model passing these tests is not identical to real billiards.
