# Third-party notices

## pooltool numerical models

`src/physics/models.js` is a modified JavaScript port of selected numerical models from
pooltool-billiards 0.6.0 by Evan Kiefl and contributors, licensed under Apache-2.0.
Project: https://github.com/ekiefl/pooltool/tree/v0.6.0
License copy: `licenses/pooltool-APACHE-2.0.txt`.

Ported areas: instantaneous cue impact and squirt; sliding, rolling and spin decay;
frictional-inelastic ball collisions with the Alciatore friction fit; Han (2005) cushion impacts.
Changes: JavaScript arrays replace NumPy/Numba, application-owned profiles replace Python objects,
and these kernels are integrated with a new acceleration-aware browser collision scheduler.
The Python engine, Panda3D and a server are not included in the runtime.

Theory and references: https://ekiefl.github.io/2020/04/24/pooltool-theory/

## Three.js

`vendor/three.module.min.js` and `vendor/three.core.min.js` are unmodified Three.js 0.179.1 files.
Copyright 2010–2025 Three.js Authors. MIT license, copied to `licenses/three-MIT.txt`.
Project: https://github.com/mrdoob/three.js/tree/r179

Table, cue, room and ball markings are procedural assets authored in this repository.

## Spatial extension references

`src/physics/spatial.js` adapts the frictional inelastic ball/table impulse and 3D
cue-impact treatment reviewed in pooltool commit
`6004a1fdfe0261bb7e9310e2d5f5eff965f93626` (Evan Kiefl and contributors,
Apache-2.0). Original paths: `pooltool/physics/resolve/ball_table/frictional_inelastic/__init__.py`
and `pooltool/physics/resolve/stick_ball/instantaneous_point/__init__.py`.
Changes include JavaScript arrays, explicit profiles, integrated state classification,
a configured bounce-settling threshold, finite box rail CCD, and an estimated
Coulomb miscue branch. License remains `licenses/pooltool-APACHE-2.0.txt`.

The hand articulation, posture search, cue sweep, contact reports, static practice UI,
synthetic sound and spatial collision scheduler are authored in this repository.
The hand texture is generated procedurally; no reference photograph is shipped.

`tailuge/billiards` (GPL-3.0) was inspected as a reference only. None of its source
or assets is copied, vendored or imported into this project.
