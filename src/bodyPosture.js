// Bounded virtual body geometry, not a rendered skeleton or an iterative IK rig.
// All dimensions are metres; bend/yaw constraints live in player-profile.json.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Within a few millimetres of the shaft, choose the more stable posture.
export const eyeAlignmentError = body => Math.max(0, body.lateralEye - .003);

export function compareMovingBodies(a, b, scoreDifference = a.score - b.score) {
  return (a.movementCost ?? 0) - (b.movementCost ?? 0) ||
    eyeAlignmentError(a) - eyeAlignmentError(b) || scoreDifference;
}

// Minimum centre height of a sphere over the bed/rail roof. At an edge the
// horizontal sphere section shrinks continuously instead of switching the
// entire rail height on when the head centre crosses a rectangle threshold.
export function headSupportHeight(p,table,radius){
  const x=Math.abs(p.x),z=Math.abs(p.z),hx=table.length/2,hz=table.width/2,
    ex=hx+(table.railEndWidth ?? table.railWidth),ez=hz+table.railWidth;
  let y=-Infinity;
  const roof=(dx,dz,h)=>{const q=radius*radius-dx*dx-dz*dz;if(q>=0)y=Math.max(y,h+Math.sqrt(q)+.012);};
  roof(Math.max(0,x-hx),Math.max(0,z-hz),0);
  const h=table.railTopHeight ?? table.cushionHeight;
  roof(Math.max(0,x-ex),Math.max(0,hz-z,z-ez),h);
  roof(Math.max(0,hx-x,x-ex),Math.max(0,z-hz),h);
  return y;
}
export function bodyView(frame, body) {
  return { ...frame, eye: body.eye, focus: body.focus, head: body.head };
}
export function fitVirtualBody(
  feet,
  bridge,
  grip,
  d,
  side,
  table,
  human,
  contact,
  axis,
  previousBody = null,
  followCueHeight = false,
  reuseOnly = false,
  aimMovement = null,
) {
  const cfg = human.body,
    halfX = table.length / 2 + table.railWidth,
    halfZ = table.width / 2 + table.railWidth;
  const prior = previousBody &&
    (aimMovement || length(feet, previousBody.feet) < 1e-6)
    ? previousBody : null;
  const origin = aimMovement?.from;
  if (reuseOnly && !prior) return { body: null, reason: "arm" };
  const outsideX = Math.abs(feet.x) - halfX,
    outsideZ = Math.abs(feet.z) - halfZ;
  if (outsideX < human.bodyRadius && outsideZ < human.bodyRadius)
    return { body: null, reason: "feet-inside-frame" };
  const edge = outsideX > outsideZ ? "x" : "z";
  let inward = { x: 0, z: 0 };
  inward[edge] = -Math.sign(feet[edge]);
  let advance = Math.max(0, (edge === "x" ? outsideX : outsideZ) - cfg.pelvisClearance);
  if (origin && Number.isFinite(origin.inwardYaw)) {
    // Turn toward the nearest part of the table as the feet round a corner.
    // The starting stance can face either edge, so start from its actual yaw.
    const target = Math.atan2(-Math.sign(feet.x)*Math.max(0,outsideX),
      -Math.sign(feet.z)*Math.max(0,outsideZ));
    const step = length(feet, origin.feet)/cfg.torsoLength;
    const yaw = origin.inwardYaw + clamp(wrap(target-origin.inwardYaw), -step, step);
    inward = {x:Math.sin(yaw), z:Math.cos(yaw)};
    const travelToFace = (outside, towardFace) => {
      if (outside <= cfg.pelvisClearance) return 0;
      return towardFace > 0 ? (outside-cfg.pelvisClearance)/towardFace : Infinity;
    };
    advance = Math.max(travelToFace(outsideX, -Math.sign(feet.x)*inward.x),
      travelToFace(outsideZ, -Math.sign(feet.z)*inward.z));
  } else if (reuseOnly && Number.isFinite(prior.inwardAdvance)) {
    // An aim edit leaves the feet in the accepted walking stance, including
    // the base direction and reach that were carried around the table edge.
    inward = {x:Math.sin(prior.inwardYaw), z:Math.cos(prior.inwardYaw)};
    advance = prior.inwardAdvance;
  }
  advance = Math.min(cfg.hipTranslation, advance);
  const baseYaw = Math.atan2(inward.x, inward.z);
  const pelvis = {
    x: feet.x + inward.x * advance,
    y: human.hipHeight - table.height,
    z: feet.z + inward.z * advance,
  };
  const mid = {
    x: (bridge.wrist.x + grip.x) / 2,
    z: (bridge.wrist.z + grip.z) / 2,
  };
  const toward = Math.atan2(mid.x - pelvis.x, mid.z - pelvis.z),
    aimYaw = Math.atan2(d.x, d.z);
  const cueTurn = prior ? wrap(aimYaw - (prior.aimYaw ?? aimYaw)) : 0;
  const yawTurn = Math.abs(cueTurn);
  const recenter = reuseOnly && !aimMovement && yawTurn > 1e-8;
  const normalBend = clamp(
    cfg.normalBend - bridge.elevation * cfg.elevationBendFactor,
    cfg.minimumBend,
    cfg.maximumBend,
  );
  let best = null;
  const rejected = { arm: 0, neck: 0, head: 0, wrist: 0 };
  // Directions are derived from endpoints, not a fixed allowable shot yaw window.
  for (const targetYaw of new Set(reuseOnly ? [prior.torsoYaw + cueTurn,
    ...(recenter ? [prior.torsoYaw] : [])] : [
    ...(prior ? [prior.torsoYaw] : []),
    aimYaw - side * cfg.stanceTwist,
    toward,
    baseYaw,
  ])) {
    const pelvicYaw =
      baseYaw + clamp(wrap(targetYaw - baseYaw), -cfg.pelvisYaw, cfg.pelvisYaw);
    const torsoYaw =
      pelvicYaw +
      clamp(wrap(targetYaw - pelvicYaw), -cfg.torsoYaw, cfg.torsoYaw);
    const f = { x: Math.sin(torsoYaw), z: Math.cos(torsoYaw) },
      r = { x: -f.z, z: f.x };
    const projected =
      (bridge.wrist.x - pelvis.x) * f.x + (bridge.wrist.z - pelvis.z) * f.z;
    const requested = Math.asin(
      clamp(
        (projected - human.armReach * 0.82 - cfg.scapularAdvance) /
          cfg.torsoLength,
        0,
        1,
      ),
    );
    const carriedBend=prior ? clamp(prior.bend+
      ((prior.elevation ?? bridge.elevation)-bridge.elevation)*cfg.elevationBendFactor,
      cfg.minimumBend,cfg.maximumBend) : normalBend;
    for (const bend of new Set(reuseOnly ? [carriedBend,
      clamp(requested,Math.max(cfg.minimumBend,carriedBend-.012),Math.min(cfg.maximumBend,carriedBend+.012))] : [
      ...(prior ? [prior.bend] : []),
      normalBend,
      clamp(requested, cfg.minimumBend, cfg.maximumBend),
      cfg.maximumBend,
    ])) {
      const extension = smooth(
        cfg.normalAdvance,
        cfg.maximumAdvance,
        cfg.torsoLength * Math.sin(bend) + cfg.scapularAdvance,
      );
      const protraction = cfg.scapularAdvance * (0.35 + 0.65 * extension);
      const lean = cfg.torsoLength * Math.sin(bend) + protraction;
      const wanted =
        (mid.x - feet.x) * inward.x +
        (mid.z - feet.z) * inward.z +
        cfg.shoulderTargetForward;
      const hipShift = clamp(
        wanted - lean * (f.x * inward.x + f.z * inward.z),
        -cfg.hipBackShift,
        advance,
      );
      const bodyPelvis = {
        x: feet.x + inward.x * hipShift,
        y: human.hipHeight - table.height,
        z: feet.z + inward.z * hipShift,
      };
      const shoulders = {
        x: bodyPelvis.x + f.x * lean,
        y: bodyPelvis.y + cfg.torsoLength * Math.cos(bend),
        z: bodyPelvis.z + f.z * lean,
      };
      if (origin && length(shoulders, origin.shoulders) > aimMovement.shoulderTravel) continue;
      if (recenter && targetYaw === prior.torsoYaw && length(shoulders, prior.shoulders) > .006 + yawTurn) continue;
      const bridgeShoulder = {
        x: shoulders.x - (r.x * side * human.shoulderWidth) / 2,
        y: shoulders.y,
        z: shoulders.z - (r.z * side * human.shoulderWidth) / 2,
      };
      const gripShoulder = {
        x: shoulders.x + (r.x * side * human.shoulderWidth) / 2,
        y: shoulders.y,
        z: shoulders.z + (r.z * side * human.shoulderWidth) / 2,
      };
      const reach = length(bridge.wrist, bridgeShoulder),
        gripReach = length(grip, gripShoulder);
      if (
        reach > human.armReach ||
        gripReach > human.armReach ||
        gripReach < human.minimumArmReach
      ) {
        rejected.arm++;
        continue;
      }
      const chestForward = {
        x: f.x * Math.cos(bend),
        y: -Math.sin(bend),
        z: f.z * Math.cos(bend),
      };
      const posterior = (hand, shoulder) =>
        (hand.x - shoulder.x) * chestForward.x +
        (hand.y - shoulder.y) * chestForward.y +
        (hand.z - shoulder.z) * chestForward.z;
      if (
        posterior(bridge.wrist, bridgeShoulder) < -cfg.posteriorArmAllowance ||
        posterior(grip, gripShoulder) < -cfg.posteriorArmAllowance
      ) {
        rejected.arm++;
        continue;
      }
      const gripDelta = {
          x: grip.x - gripShoulder.x,
          y: grip.y - gripShoulder.y,
          z: grip.z - gripShoulder.z,
        },
        projection =
          gripDelta.x * axis.x + gripDelta.y * axis.y + gripDelta.z * axis.z,
        span = Math.sqrt(
          Math.max(
            0,
            projection * projection + human.armReach ** 2 - gripReach ** 2,
          ),
        );
      if (span - Math.abs(projection) < 0.002) {
        rejected.arm++;
        continue;
      }
      const palmBack = {
          x: bridge.wrist.x - bridge.palmWorld.x,
          y: bridge.wrist.y - bridge.palmWorld.y,
          z: bridge.wrist.z - bridge.palmWorld.z,
        },
        arm = {
          x: bridgeShoulder.x - bridge.wrist.x,
          y: bridgeShoulder.y - bridge.wrist.y,
          z: bridgeShoulder.z - bridge.wrist.z,
        };
      const wristAngle = Math.acos(
        clamp(
          (palmBack.x * arm.x + palmBack.y * arm.y + palmBack.z * arm.z) /
            (Math.hypot(palmBack.x, palmBack.y, palmBack.z) * reach || 1),
          -1,
          1,
        ),
      );
      if (wristAngle > cfg.maximumWristDeviation) {
        rejected.wrist++;
        continue;
      }
      const theta = (bridge.elevation * Math.PI) / 180;
      // Search the actual lateral neck position needed to put the head over
      // the cue, within the same anatomical limits as other neck candidates.
      const baseHeadX = shoulders.x + f.x * cfg.neckForward * Math.sin(bend),
        baseHeadZ = shoulders.z + f.z * cfg.neckForward * Math.sin(bend),
        signedOffset = (baseHeadX - contact.x) * d.z - (baseHeadZ - contact.z) * d.x,
        lateralEffect = r.x * d.z - r.z * d.x,
        alignedLateral = Math.abs(lateralEffect) > 1e-6
          ? clamp(-signedOffset / lateralEffect, -cfg.neckLateral, cfg.neckLateral)
          : 0;
      const priorLateral=prior?.neckLateral ?? alignedLateral+(prior?.neckLateralOffset ?? 0);
      // A regularized local neck solution stays defined when the torso is
      // almost perpendicular to the cue. Dividing by lateralEffect used to
      // flip the head between opposite neck limits near that singularity.
      const continuedLateral=clamp(priorLateral+
        ((prior?.headSide ?? 0)-signedOffset-priorLateral*lateralEffect)*lateralEffect/
        (lateralEffect*lateralEffect+.1),-cfg.neckLateral,cfg.neckLateral);
      // For a cue turn, track the new shaft instead of carrying its old
      // eye offset forward. A bounded neck step avoids snapping near a limit.
      const neckStep = .002 + yawTurn * .8;
      const turningLateral = clamp(alignedLateral, priorLateral - neckStep, priorLateral + neckStep);
      const neckPositions = reuseOnly && !aimMovement
        ? (recenter ? [turningLateral, continuedLateral] : [continuedLateral]) : [
        alignedLateral,
        ...(aimMovement ? [continuedLateral, priorLateral, (alignedLateral+continuedLateral)/2] : []),
        0, cfg.neckLateral, -cfg.neckLateral, side * cfg.neckLateral * 0.5,
      ];
      for (const lateral of new Set(neckPositions)) {
        // Neck displacement follows the torso, then head rotation looks at the shot.
        const head = {
          x:
            shoulders.x +
            f.x * cfg.neckForward * Math.sin(bend) +
            r.x * lateral,
          y:
            shoulders.y -
            cfg.neckDrop * Math.cos(theta) +
            cfg.neckRise * Math.sin(theta),
          z:
            shoulders.z +
            f.z * cfg.neckForward * Math.sin(bend) +
            r.z * lateral,
        };
        // The neck can extend upward when its relaxed position would put the skull
        // through the bed/rail. This moves the virtual head, not a camera offset.
        const overTable =
          Math.abs(head.x) < halfX + human.headRadius &&
          Math.abs(head.z) < halfZ + human.headRadius;
        if (overTable) head.y=Math.max(head.y,headSupportHeight(head,table,human.headRadius));
        // When raising the cue, extend the neck above the shaft rather than
        // leaving the skull below it. The ordinary neck/reach bounds below
        // still reject any extension the virtual body cannot achieve.
        const headBack = (contact.x-head.x)*d.x+(contact.z-head.z)*d.z;
        const headSide = Math.abs((contact.x-head.x)*d.z-(contact.z-head.z)*d.x);
        const neckLift = smooth(15*Math.PI/180,35*Math.PI/180,theta)*
          (1-smooth(35*Math.PI/180,60*Math.PI/180,theta));
        if (followCueHeight && headBack > 0 && headBack < human.gripMaximum && headSide < human.headRadius+.02)
          head.y += Math.max(0,contact.y+headBack*Math.tan(theta)+human.headRadius+.015-head.y)*neckLift;
        const focus = {
          x: contact.x + d.x * cfg.gazeAhead,
          y: contact.y,
          z: contact.z + d.z * cfg.gazeAhead,
        };
        const gazeYaw = Math.atan2(focus.x - head.x, focus.z - head.z),
          neckYaw = wrap(gazeYaw - torsoYaw),
          neckPitch = Math.atan2(
            focus.y - head.y,
            Math.hypot(focus.x - head.x, focus.z - head.z),
          );
        const gazeLength = Math.hypot(
            focus.x - head.x,
            focus.y - head.y,
            focus.z - head.z,
          ),
          eye = {
            x: head.x + ((focus.x - head.x) / gazeLength) * cfg.eyeInset,
            y:
              head.y +
              ((focus.y - head.y) / gazeLength) * cfg.eyeInset +
              cfg.eyeUp,
            z: head.z + ((focus.z - head.z) / gazeLength) * cfg.eyeInset,
          };
        if (
          Math.abs(neckYaw) > cfg.neckYaw ||
          neckPitch < cfg.neckPitchMinimum ||
          neckPitch > cfg.neckPitchMaximum ||
          eye.y < cfg.minimumEyeHeight ||
          eye.y > human.standingEyeHeight - table.height ||
          length(eye, shoulders) > human.neckReach
        ) {
          rejected.neck++;
          continue;
        }
        if (origin && length(eye, origin.eye) > aimMovement.eyeTravel) continue;
        const v = {
            x: head.x - contact.x,
            y: head.y - contact.y,
            z: head.z - contact.z,
          },
          along = clamp(v.x * axis.x + v.y * axis.y + v.z * axis.z, -1.75, 0.1);
        if (
          Math.hypot(
            v.x - along * axis.x,
            v.y - along * axis.y,
            v.z - along * axis.z,
          ) <
          human.headRadius + 0.015
        ) {
          rejected.head++;
          continue;
        }
        const lateralEye = Math.abs(
            (eye.x - contact.x) * d.z - (eye.z - contact.z) * d.x,
          ),
          sideWeight = smooth(0.1, 0.35, lateralEye);
        const forwardWeight =
          smooth(0.02, cfg.hipTranslation, Math.max(0, hipShift)) * extension;
        const weights = {
          normal: (1 - forwardWeight) * (1 - sideWeight),
          forward: forwardWeight * (1 - sideWeight),
          lateral: sideWeight,
        };
        const type =
          sideWeight > 0.55
            ? "LATERAL_EXTENSION"
            : forwardWeight > 0.55
              ? "FORWARD_EXTENSION"
              : "NORMAL";
        const temporal =
          prior
            ? length(eye, prior.eye) * 4 +
              Math.abs(wrap(torsoYaw - prior.torsoYaw)) * 0.4 +
              Math.abs(bend - prior.bend) * 0.6
            : 0;
        const score =
          temporal +
          Math.abs(reach - 0.55) +
          Math.abs(gripReach - 0.43) +
          lean * 0.1 +
          Math.abs(neckYaw) * 0.025 +
          wristAngle * 0.015 +
          lateralEye * 0.16 +
          Math.abs(wrap(gazeYaw - aimYaw)) * 0.06 +
          Math.abs(bend - normalBend) * (bridge.elevation < 20 ? 0.8 : 0.025) +
          (bridge.elevation < 20
            ? Math.max(0, -neckPitch - 0.65) * 0.45 +
              Math.max(
                0,
                0.4 - Math.hypot(eye.x - contact.x, eye.z - contact.z),
              ) *
                0.6
            : 0) +
          Math.abs(lateral) * 0.05;
        // For a normal low cue, choose an aligned feasible body first.
        // Side-looking candidates remain available when no aligned body fits.
        const behindEye = (contact.x-eye.x)*d.x+(contact.z-eye.z)*d.z;
        const aimPitch = Math.atan2(eye.y-contact.y, Math.max(.01,behindEye));
        const viewComfort = bridge.elevation > (human.aimView?.maximumElevation ?? 45) || (
          length(eye, contact) >= (human.aimView?.minimumEyeDistance ?? .45) &&
          behindEye >= (human.aimView?.minimumBehind ?? .35) &&
          lateralEye <= (human.aimView?.maximumLateral ?? .06) &&
          aimPitch <= (human.aimView?.maximumPitch ?? .6) + theta);
        if (recenter && (targetYaw === prior.torsoYaw || lateral !== continuedLateral) &&
            (!viewComfort || length(eye, prior.eye) > .004 + yawTurn * .9)) continue;
        const alignedAim = bridge.elevation <= 15 && lateralEye <= 0.03 &&
          behindEye >= .38 && aimPitch <= .45;
        const movementCost = aimMovement?.preferContinuity
          ? length(eye, origin.eye) + 2 * length(shoulders, origin.shoulders)
          : 0;
        const preferred = !best || (aimMovement
          ? compareMovingBodies({lateralEye, score, movementCost}, best) < 0
          : (viewComfort && !best.viewComfort) ||
            (viewComfort === best.viewComfort && ((alignedAim && !best.alignedAim) ||
            (alignedAim === best.alignedAim && (recenter
              ? compareMovingBodies({lateralEye, score}, best) < 0 : score < best.score)))));
        if (preferred)
          best = {
            alignedAim,
            lateralEye,
            movementCost,
            aimYaw,
            elevation: bridge.elevation,
            neckLateralOffset:lateral-alignedLateral,
            neckLateral:lateral,
            headSide:(head.x-contact.x)*d.z-(head.z-contact.z)*d.x,
            viewComfort,
            feet,
            pelvis: bodyPelvis,
            hipShift,
            pelvicYaw,
            inwardYaw:baseYaw,
            inwardAdvance:advance,
            torsoYaw,
            bend,
            shoulders,
            bridgeShoulder,
            gripShoulder,
            grip,
            chest: {
              x: bodyPelvis.x + f.x * cfg.torsoLength * Math.sin(bend),
              y: shoulders.y,
              z: bodyPelvis.z + f.z * cfg.torsoLength * Math.sin(bend),
            },
            protraction,
            eye,
            head,
            focus,
            neckYaw,
            neckPitch,
            reach,
            gripReach,
            wristAngle,
            lean,
            type,
            weights,
            score,
          };
        if(reuseOnly && !aimMovement && best && (!recenter || eyeAlignmentError(best) === 0))
          return {body:best,rejected};
      }
    }
  }
  return {
    body: best,
    reason: best
      ? ""
      : Object.entries(rejected).sort((a, b) => b[1] - a[1])[0][0],
    rejected,
  };
}
