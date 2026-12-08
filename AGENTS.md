# Development contract

- Production is a static GitHub Pages site. Keep simulation in a browser Web Worker; do not add a runtime API, Render dependency, credentials, or CDN dependency.
- Read ARCHITECTURE.md, PHYSICS.md and SHOT_CONSTRAINTS.md before changing a numerical model or coordinate boundary.
- View coordinates are metres, Y up. Physics coordinates are `[view.z, view.x, view.y]`, Z up. Angles in requests are degrees; yaw in the view is radians. UI right offset maps to negative pooltool `a`.
- Preserve the independent planar pooltool regression path. Gameplay explicitly requests dimensionality 3; reference requests without that field remain planar.
- Never add a scripted curve or reposition a ball to disguise a physical error. Ball height and angular velocity come from simulation frames.
- Keep visual hands and collision poses derived from the same handPose data. No full-body model, skeleton, or body IK.
- Feet and pelvis stay outside the frame; camera follows a bounded head position. Freeze stance through the stroke and observation until the player deliberately moves.
- Put physical coefficients in assets/physics-profile.json and anthropometric/strength estimates in assets/player-profile.json. Explain unmeasured assumptions.
- Contact reports and miscue onset are estimated models. Never describe them as exact foul adjudication or experimentally calibrated physics.
- Normal controls stay compact; placement, bridge style, sound and diagnostic tools belong in the closed-by-default practice panel.
- Run `npm test`, `node tools/build.mjs`, and relevant real browser scenarios. Pages CI also generates a fresh Python numerical reference before deploying.
- Keep TEST_RESULTS.md and PROGRESS.md accurate. Distinguish model invariants, independent numerical comparisons, browser observations and experimental validation.
- Preserve source attribution and licenses. The inspected tailuge implementation is GPL-3.0; its code is not incorporated into this project.
