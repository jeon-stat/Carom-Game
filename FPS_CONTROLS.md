# PC FPS controls · 2026-12-11

## Input contract

- Real play always uses the eye camera. The practice review camera is available only outside pointer lock; Resume restores the eye camera.
- Pointer Lock mouse movement changes only world head yaw/pitch in both postures. Aim view permits bounded neck rotation; RMB returns smoothly to the solved cue view. Zero-motion mouse events do not cancel that return.
- WASD uses the horizontal gaze basis, normalized for diagonals. Standing speed is 1.15 m/s; aim speed is 0.045 m/s with an 18 cm entry-footprint radius. Room/table/furniture block swept walking. Aim movement must also pass the existing body, cue and support checks with the previously displayed pose reused.
- Space toggles posture once per press. On entering aim, the current horizontal gaze selects the initial shot direction once, then the existing comfortable stance search places the body. Thereafter gaze and cue are independent. The settled stance is not automatically moved by cue keys. Standing and observation no longer orbit or force a cue-ball gaze, and no automatic walk occurs after a turn.
- Shift+A/D rotates cue yaw; Shift+W/S changes the requested base elevation. Existing auto elevation remains authoritative for rendering, clearance and shot requests. Hold rate ramps from 0.012 to 0.20 rad/s and 0.6 to 12 deg/s over 1.2 s. Rates are integrated analytically in seconds. Short taps are consumed even between render frames.
- Ctrl+WASD changes tip offset. Ctrl takes precedence over Shift; neither modifier can leak body motion. Fine input is coalesced at 30 Hz and flushed on key-up. Cue yaw and feet are unchanged by tip selection; the existing finite-tip/shot constraints reject an impossible contact.
- Left hold switches mouse Y to a cue-axis offset (0.65 mm/pixel), bounded by the existing backswing/follow envelope. It supports reversals and practice strokes without releasing the button. Positive mouse Y retracts, negative advances. The forward contact crossing supplies the event-time velocity to the original 3D shot request; no power-button release or automatic backswing is used. Speed remains capped by the existing physical/strength limits.
- During a left hold, head, body, yaw and tip inputs are frozen; only the cue moves. On release before contact, the stroke cancels. After contact, the cue remains directly controlled until release; only then may the body rise to observation. If the balls have already stopped while left is held, final turn resolution waits for release.
- Esc releases Pointer Lock and opens the menu. Blur, unlock and hidden-document events clear held inputs. The fullscreen keyboard lock includes W/A/S/D to capture browser Ctrl combinations. An unavailable keyboard lock displays a warning; it must not be mistaken for support for Ctrl+W.

## Preserved systems

Physics kernels, coefficients, collision impulse algorithms, match rules, table/room meshes and avatar assets are unchanged. The prior continuous-posture solver and stable cue-space arm remain in place. FOV remains 55 degrees. Standing travel intentionally replaces the older automatic return walk and perimeter controls.

## Verification and limits

- Native Windows Chrome: actual fullscreen + Pointer Lock; WASD tap movement; Space into a low cue-aligned view; Shift+D tiny yaw adjustment with unchanged feet; Ctrl+D tip adjustment with unchanged cue yaw; head-only mouse turn; aiming W micro movement and Shift+W; left drag forward contact, ball playback, score +1 / continuation; Escape and test-tab cleanup. The native helper sends trusted keys with an empty `code`; the key-name fallback was verified through the real browser and is covered by a regression test.
- Local in-app browser replay uses the same controller methods, pose solver, physics client and renderer. It is visibly marked as replay and does not fake Pointer Lock. The replay covers standing walking/look, entry, aim head-only invariants, gaze return, cue yaw/base elevation, tip, body micro movement, practice reversals, contact, follow-through and final turn. First replay: head-only invariant exact, measured contact 1.17 m/s, frame median 16.7 ms and p95 16.8 ms. These figures are local replay measurements, not a hardware-wide performance guarantee.
- Native long key holds, repeated fast mouse stress at rail/obstacle transitions and Ctrl+W itself are not fully verified. A further foreground Chrome check was stopped when user input was detected, rather than interfering with the user's work. Rate invariance, channel arbitration, bounds and the existing auto-elevation/pose/physics regressions are tested separately.
- The unchanged physics worker computes a full shot trajectory after measured contact, so first ball playback waits for its response. This is not a real-time coupled cue/ball integrator. Subsequent manual cue positions do not re-simulate extra impacts; contact/push/double-hit reports retain the prior estimated model. No exact post-contact foul claim is made.
- Mouse sensitivity is a fixed pixel-to-metre conversion; different hardware/OS pointer acceleration can change physical hand effort. No experimental mouse/shot calibration is claimed.

## Local inspection

`?fpsDebug=1` displays locked state, last key, independent gaze/cue, feet, tip, base/applied angle and stroke values. `http://127.0.0.1:8023/?fpsReplay=1&fpsVideo=1` runs the explicitly labelled localhost replay and saves a canvas WebM using the development server. Neither replay nor its tooling is a production control mode.
