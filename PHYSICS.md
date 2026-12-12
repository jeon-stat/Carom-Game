# Physics: implemented scope and evidence

## Coordinates and retained baseline

SI units throughout: metres, kilograms, seconds, radians per second. The view is Y-up; the solver uses `[view.z, view.x, view.y]`, Z-up. Current domestic-medium gameplay uses four balls with R = 0.03275 m, m = 0.255 kg; table L = 2.448 m, W = 1.224 m, nose height 0.040 m. See TABLE_AUDIT.md for sources, geometry and unmeasured section assumptions. Historical metre-valued 61.5mm/dadae regression layouts have an explicit test fixture profile. Coefficients live in assets/physics-profile.json.

The retained 2D path uses pooltool 0.6.0 instantaneous cue impulse/squirt, frictional-inelastic ball collisions, and Han (2005) ground cushion impacts. For cloth contact, `u = v + ω × (0,0,-R)`. Sliding friction is opposite u; torque changes the horizontal angular velocity. Rolling and spinning transitions are integrated analytically. The slip direction can differ from translational velocity, so curved motion follows naturally. No Bézier path, spline, lateral attraction or trajectory correction is added.

The ball scheduler solves the quartic separation equation for accelerating spheres and quadratic planar rail contacts. The positional correction at contact removes numerical roundoff only. It does not import pooltool's position spacer, which was discontinuous in one exactly collinear draw/recontact case. That case retains a separate first-0.5-second reference comparison and full position continuity test.

## Spatial gameplay

Gameplay requests `dimensionality: 3`; omitted dimensionality preserves the planar reference path. Both use the same cloth and spin kernels. High angles are subject to posture and stroke limits, up to an overall 80° cap.

- Cue impulse includes vertical velocity and full angular velocity. An oblique downwards impulse first collides with the slate; it is not discarded or replaced by a visual hop.
- Airborne state integrates `p += v dt + g dt²/2`, `v += g dt`; angular velocity is unchanged during flight. Drag is neglected.
- Ball/slate contact uses a normal restitution impulse and Coulomb-limited tangential impulse, capped at the no-slip impulse. It updates velocity and spin. Small bounces below the configured height settle onto the analytical cloth model.
- Airborne ball/ball collisions use 3D rough-sphere impulse and conserve linear momentum. Ground/ground interactions retain the validated billiards kernel.
- Airborne ball/rail contacts use cached finite boxes partitioned from the shared domestic cushion/rail section. Closest box features are split at face crossings; their sphere distance equation is solved continuously. The spatial rail impulse is a rigid rough-contact approximation, rather than the planar Han model.
- A ball crossing beyond the outer rail produces an off-table event. The simulator freezes that lost ball at exit and asks for a new layout; falling to the room floor and returning a lost ball are not simulated.

The slate restitution 0.35 and 0.05 mm settling threshold are engineering estimates, **not measured values for this table**. Spatial rail boxes conservatively simplify the shared cushion profile (including its underside and outer wood bevel); see TABLE_AUDIT.md for remaining tolerances. Ground Han collisions still suppress airborne cushion launch. Airborne tests establish analytic/invariant behavior, not experimental accuracy of jump shots or high-angle massé.

## Stroke and contact limits

Before contact, constant acceleration is chosen so `speed² = 2 × acceleration × backswing`. Thus the rendered tip speed at impact equals the physical request's speed. After the instantaneous primary impulse, an estimated finite cue mass recoil changes the forward speed; the cue decelerates over available follow-through. Short backswing reduces possible speed through acceleration, rather than multiplying power by an arbitrary distance percentage.

Near-contact frames are saved every 0.25 ms in addition to exact impact events. The finite-radius tip follows the same timed stroke as the animation. Contact intervals distinguish initial contact, separated recontact, prolonged contact and contact with another ball. Thin near-object cuts remain possible; close shots are not universally blocked or forced to weak power.

**Ni-kkŭ/double hit and push reports are estimates.** The primary ball impulse is instantaneous. The supplemental detector reconstructs contact intervals; it does not solve leather deformation, sustained contact force, or feed a second impulse back into the ball trajectory. Consequently the post-foul ball trajectory is not a physical double-hit simulation. Reports explicitly say “추정”; they do not award/penalize official points. A compliant cue-tip contact solver and measured contact parameters remain necessary for exact foul physics.

[Dr. Dave's contact-time observations](https://drdavepoolinfo.com/faq/cue-tip/contact-time/) give millisecond-scale contact durations, varying with tip and speed. The current 1 ms primary duration is an exposed simplifying assumption, not a universal constant.

## Miscue

At the chalk friction cone boundary (`offset / sqrt(1-offset²) > μ_chalk`), a deterministic normal/tangential impulse model replaces the sticking cue impulse. It limits tangential impulse by the chalk coefficient, changes translation/spin and reports a miscue estimate. No random aim error is injected. The coefficient 0.75, cap geometry and onset are uncalibrated; this is not a leather/chalk material model.

## Validation categories

1. Independent Python pooltool comparisons: planar kernels, normal complete shots, added planar projections of high-angle shots, and initial exact draw segment.
2. Analytic/invariant spatial checks: ballistic height, restitution, momentum, energy dissipation, finite rail collision time, cloth nonpenetration and handed massé symmetry.
3. Real browser checks: worker execution, moving four balls, manual inputs, high-angle hand/cue view, frozen stance, return of controls and responsive layout.
4. Not yet performed: calibrated real-table trajectories, measured leather-tip compliance, measured human reach/strength and photorealistic hand validation.

Passing the first three does not establish the fourth. See TEST_RESULTS.md for actual run evidence.


## PC manual stroke clarification · 2026-12-11

The constant-acceleration `makeStroke` description above remains the automatic/reference envelope and estimated contact reconstruction. PC manual rendering follows the user's bounded mouse cue position directly. The primary request uses incoming contact-segment velocity, current tip/direction and final applied elevation. Rehearsals are excluded from the final forward-leg back distance/time. Afterwards manual follow-through changes only the cue/grip animation; no additional ball impulse or spin is introduced. Existing contact/push/double-hit reporting remains estimated, and does not reconstruct or solve the complete post-contact mouse trajectory. A compliant sustained-contact/shaft model is required to simulate that interaction accurately. Physics kernels and physical coefficients were not changed in this revision.

## Live mouse stroke after contact

The manual path now advances the worker with the cue position that will also be rendered. Sphere sweeps consider the rounded tip, tapered shaft and butt between frames. The initial impulse still uses the original shot model. Separation of the struck ball from the tip enables the recontact foul, and a second ball can collide at any time. Releasing the button retracts the cue while its collider remains active until the end of the withdrawal animation.

The response is an estimated normal impulse against a prescribed rigid cue, with restitution 0.4 in the physics profile. It does not model shaft flex, contact friction or cue recoil during a recontact. The deterministic full-trajectory simulation remains available for the existing reference tests.


### Single primary impulse in live strokes

A normal 3D strike uses the normalized horizontal cue direction, applied elevation and signed tip offsets. The rendered point comes from the ball center plus its radius times the cue-space contact direction. Its inward radial direction is the contact normal. The regular strike uses cue-axis speed and the effective shaft-end mass squirt formula. The existing angular impulse calculation uses the offset lever arm and cue-axis stroke model. The chalk-slip estimate and a genuine separated cue recontact use the contact normal in their respective responses. Cloth slip and slate response generate the subsequent path.

The live scheduler treats the original cue and cue-ball contact as one connected episode. Forward cue motion in the original follow-through uses the measured incoming speed minus the axial momentum transferred to the ball divided by cue mass. The renderer consumes the actual resulting cue offset. Pulling back ends this follow-through, and the swept cue can hit a ball again after separation. This is a lumped axial recoil model. Its follow-through timing and high-angle trajectories need equipment-level measurements.

Cross documents the frictional grip of a chalked tip, the effects of shaft and tip compliance, and larger deflection during slip. Dr. Dave separates initial squirt from the subsequent cloth-dependent swerve. [Cross, 2008](https://www.physics.usyd.edu.au/~cross/PUBLICATIONS/39.%20squirt.pdf#page=6) · [Dr. Dave](https://drdavepoolinfo.com/faq/sidespin/aim/effects/)
