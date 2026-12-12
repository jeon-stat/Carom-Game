import {BallPlacement,practiceOpening} from './ballPlacement.js';
import {GameShell} from './gameShell.js';
import {finishSessionShot} from './session.js';
import { GameHud } from "./gameHud.js";
import { FpsControls, walkStep } from "./fpsControls.js";
import { aimYawOffset, boundedAimYaw, isAimYawOnRequest } from "./aimBoundary.js";
import { matchPresets } from "./matchPresets.js";
import { newMatch } from "./matchRules.js";
import { lookFocus } from "./lookFocus.js";
import { bodyPresets } from "./bodyPresets.js";
import { LatestJob } from "./latestJob.js";
import { validPose } from "./poseCommit.js";
import { FrameProfiler } from "./frameProfiler.js";
import { bridgeLabels } from "./bridgeContext.js";
import { bridgePresets } from "./bridgePresets.js";
import { standingView } from "./firstPersonRig.js";
import { makeReturnWalk, advanceReturnWalk } from "./returnToCue.js";
import { BilliardSound } from "./sound.js";
import * as THREE from "../vendor/three.module.min.js";
import { BrowserPhysics } from "./physics/client.js";
import { TrajectoryPlayer } from "./trajectoryPlayer.js";
import { buildShotRequest } from "./shotRequestBuilder.js";
import { clamp, constrainTip, speedFromPull } from "./shotGeometry.js";
import { bridgeNames, perimeterPoint, perimeterCoordinate } from "./posture.js";
import { BridgeHand } from "./bridgeHand.js";
import { RiggedAvatar } from "./riggedAvatar.js";
import {solveAutomaticElevation} from "./automaticElevation.js";
import { prepareAim } from "./aimEntry.js";
import { makeStroke, manualStrokeEnvelope, strokeAt } from "./stroke.js";
import { presets, presetPositions } from "./presets.js";
import { DebugView } from "./debugView.js";

export async function mountGame({
  scene,
  camera,
  renderer,
  profile,
  balls,
  ballLookup,
  cue,
  room,
}) {
  const human = await fetch(
    new URL("../assets/player-profile.json", import.meta.url),
  ).then((r) => r.json());
  // Local review only; production uses the configured fixed eye FOV.
  const reviewFov = Number(new URLSearchParams(location.search).get('reviewFov'));
  if (location.hostname === '127.0.0.1' && [45,50,55,60].includes(reviewFov)) {
    human.standingFieldOfView = human.aimFieldOfView = reviewFov;
  }
  camera.up.set(0, 1, 0);
  camera.fov = human.aimFieldOfView;
  camera.updateProjectionMatrix();
  const perf = new FrameProfiler(renderer, "pc-fps-v1");
  const $ = (id) => document.getElementById(id),
    canvas = $("scene"),
    shoot = $("shootButton"),
    spin = $("spinPad");
  const hud=new GameHud();
  let shell=null;
  let cueBall = ballLookup.get("white");
  const requestedTarget = Number(
    new URLSearchParams(location.search).get("target"),
  );
  let match = newMatch(
    Number.isInteger(requestedTarget) &&
      requestedTarget >= 1 &&
      requestedTarget <= 999
      ? requestedTarget
      : 10,
  );
  document.getElementById("targetScore").value = match.target;
  let resultMessage = "";
  const client = new BrowserPhysics(profile),
    hand = await BridgeHand.create(scene, profile),
    riggedAvatar = await RiggedAvatar.create(scene),
    idleCue = cue.clone(),
    debug = new DebugView(scene),
    sound = new BilliardSound();
  scene.add(idleCue);
  idleCue.visible = false;
  hand.perf = perf;
  // Arm audio on the first deliberate gesture, before a later shot frame.
  document.addEventListener("pointerdown", () => sound.arm(), { once: true });
  const initialYaw = Math.atan2(
    0.32 - cueBall.position.x,
    0.12 - cueBall.position.z,
  );
  const state = {
    phase: "aim",
    yaw: initialYaw,
    tip: { x: 0, y: 0 },
    pull: 0.42,
    elevation: 0,
    handedness: 1,
    style: "auto",
    standing: true,
    space: false,
    lookMode: false,
    lookYaw: 0,
    lookPitch: 0,
    viewYaw: 0,
    viewPitch: 0,
    shot: null,
    token: 0,
    elapsed: 0,
    hit: false,
    retreat: 0,
  };
  const playback = new TrajectoryPlayer(ballLookup, { onComplete: finish });
  let history = [],
    controller = null,
    geometryCache = null,
    cacheKey = "",
    previousType = null,
    actualPerimeter = null,
    aimFeet = null,
    freeFeet = null,
    aimAnchor = null,
    fps = null,
    pendingFinish = false,
    entryFeet = null,
    autoReturn = null,
    walking = false,
    lastTime = performance.now(),
    initialized = false,
    lastTrajectory = null,
    tipMapTimer = null,
    mapWorker = null,
    headBlend = 1,
    posturePending = false,
    placementPending = false,
    lastAimView = null,
    nextAimFrom = null,
    lastAimInputAt = 0,
    uiDirty = false,
    renderInputAt = 0;
  let acceptedInput=null, adjustment=null, requestedMove=null;
  function commitPose(g,key=geometryKey()){
    geometryCache=g;
    if(validPose(g)){
      const input=JSON.parse(key);
      aimFeet = g.bridge.body.feet;
      const yaw = Math.atan2(g.frame.direction.x,g.frame.direction.z);
      acceptedInput={yaw:input[2]+aimYawOffset(yaw,input[2]),tip:{...input[3]},elevation:input[4]};
    }
  }
  function rejectPose(){
    if(acceptedInput){state.yaw=acceptedInput.yaw;state.tip={...acceptedInput.tip};state.elevation=acceptedInput.elevation;$("elevation").value=state.elevation;}
    requestedMove=null;adjustment=null;
    nextAimFrom=null;posturePending=false;placementPending=false;cacheKey=geometryKey();sync();
  }
  const createPostureWorker=()=>{
    const worker=new Worker(new URL("./postureWorker.js", import.meta.url),{type:"module"});
    worker.postMessage({warm:true});
    return worker;
  };
  const postureJobs = new LatestJob(
    createPostureWorker(),
    (data) => {
      if(data.cancelled){perf.count("supersededJobs");perf.sample("cancelledWorkerWall",data.elapsed || 0);return;}
      if (busy() || !cacheKey || state.standing) {if(state.standing)posturePending=false;return;}
      const latest = data.key === cacheKey;
      if (data.yaw !== undefined && acceptedInput &&
        !isAimYawOnRequest(data.yaw,acceptedInput.yaw,state.yaw)) {
        if (latest) rejectPose();
        return;
      }
      if (!latest) {
        // Only publish older poses for the same active controls. A direction
        // reversal or a different control combination supersedes that pose.
        const old = JSON.parse(data.key), current = JSON.parse(cacheKey);
        if (data.adjustment !== adjustment || !data.adjustment) return;
        const axes = adjustment.split("/");
        if (axes.includes("yaw")) {
          const from = acceptedInput?.yaw ?? current[2];
          if (!isAimYawOnRequest(data.yaw??old[2],from,current[2])) return;
          old[2]=current[2];
        }
        if (axes.includes("tip")) old[3]=current[3];
        if (axes.includes("elevation")) {
          const from = acceptedInput?.elevation ?? current[4];
          if ((old[4]-from)*(current[4]-from) <= 0) return;
          old[4]=current[4];
        }
        if (axes.includes("move")) {
          if (adjustment === "move") {
            const from = currentFeet(), target = current[7], solved = data.geometry?.bridge?.body.feet;
            if (!from || !target || !solved) return;
            const dx = target.x-from.x, dz = target.z-from.z;
            const progress = (solved.x-from.x)*dx + (solved.z-from.z)*dz;
            if (progress <= 0 || progress > dx*dx + dz*dz + 1e-10) return;
          }
          old[7]=current[7];
        }
        if (JSON.stringify(old) !== JSON.stringify(current)) return;
      }
      if (latest && data.geometry?.alignmentLimited)
        hud.notice('좌우 이동 한계 · Space로 일어서서 자리 이동', 1800);
      posturePending = !latest;
      perf.sample("postureWorkerWall", data.elapsed || 0);
      if (data.error || !validPose(data.geometry)) {
        // Never replace a certified pose with a failed/partial solver result.
        // Rejection clears the request, so all other input channels can recover.
        if(latest)rejectPose();
        if(data.error)message(data.error, "error");
        return;
      }
      commitPose(data.geometry,data.key);
      if (data.adjustment?.split("/").includes("move")) freeFeet = data.geometry.bridge.body.feet;
      if (latest) {
        requestedMove=null;
        adjustment=null;
      }
      if(data.inputAt) perf.sample("inputToPose",performance.now()-data.inputAt);
      if(data.inputAt)renderInputAt=data.inputAt;
      for(const [name,value] of Object.entries(data.metrics || {})) perf.count(`worker:${name}`,value);
      if (postureJobs.pending && data.geometry.bridge) {
        postureJobs.pending.options.previousBody = data.geometry.bridge.body;
        postureJobs.pending.options.previousType = data.geometry.bridge.type;
        postureJobs.pending.options.previousBridgeLength = data.geometry.bridge.length;
        if(postureJobs.pending.aimFrom!==null && postureJobs.pending.aimFrom!==undefined)
          postureJobs.pending.aimFrom=acceptedInput.yaw;
      }
      placementPending = false;
      if (latest && data.yaw !== undefined) {
        state.yaw = data.yaw;
      }
      if (latest) cacheKey = geometryKey();
      if (actualPerimeter === null)
        actualPerimeter =
          data.geometry.bridge?.body.perimeter ??
          perimeterCoordinate(
            cueBall.position,
            profile.table,
            human.footClearance,
          );
      if (data.geometry.bridge) previousType = data.geometry.bridge.type;
      sync();
      scheduleTipMap();
    },
    true,
    false,
    {createWorker:createPostureWorker,timeoutMs:8000},
  );
  addEventListener(
    "pagehide",
    () => {
      postureJobs.dispose();
      mapWorker?.terminate();
      client.dispose?.();
      fps?.dispose();
      hud.dispose();
    },
    { once: true },
  );
  const headOffset = new THREE.Vector3();
  const headTarget = new THREE.Vector3();
  const look = new THREE.Vector3();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const forward = () => ({ x: Math.sin(state.yaw), z: Math.cos(state.yaw) });
  const limitPull = (value) =>
    clamp(
      value,
      0.02,
      Math.max(
        0.02,
        ((Math.max(profile.cue.minSpeed, geometry().maxSpeed || 0) -
          profile.cue.minSpeed) /
          (profile.cue.maxSpeed - profile.cue.minSpeed)) **
          (1 / 1.35),
      ),
    );
  const busy = () =>
    ["calculating", "backswing", "stroke", "playing"].includes(state.phase);
  const currentFeet = () =>
    (!state.standing && aimFeet) || freeFeet || aimFeet || (actualPerimeter === null
      ? null
      : perimeterPoint(actualPerimeter, profile.table, human.footClearance));
  function geometryKey() {
    return JSON.stringify([
      cueBall.id,
      balls.map((b) => [b.position.x, b.position.z]),
      state.yaw,
      state.tip,
      state.elevation,
      state.handedness,
      state.style,
      requestedMove || freeFeet || currentFeet(),
    ]);
  }
  function geometry() {
    if (state.shot) return state.shot.geometry;
    // Keep the last pose while walking; solve once after reaching the new spot.
    if ((autoReturn || state.standing || ((state.standing || state.space) && aim)) && geometryCache) return geometryCache;
    const key = geometryKey();
    if (key === cacheKey) return geometryCache;
    mapWorker?.terminate();
    mapWorker = null;
    const options = {
      ball: cueBall,
      balls,
      direction: forward(),
      tip: state.tip,
      requestedElevation: state.elevation,
      previousBaseElevation: acceptedInput?.elevation,
      previousTip: acceptedInput?.tip,
      editingPose:Boolean(adjustment && adjustment !== "yaw"),
      tipTravel:Math.hypot(state.tip.x-(acceptedInput?.tip.x??state.tip.x),
        state.tip.y-(acceptedInput?.tip.y??state.tip.y)),
      profile,
      human,
      handedness: state.handedness,
      previousType,
      // Continuity must refer to the pose actually shown, not a discarded worker result.
      previousBody: geometryCache?.bridge?.body || null,
      previousBridgeLength: geometryCache?.bridge?.length,
      enumerateAngles: false,
      fixedFeet: requestedMove || freeFeet || currentFeet(),
      style: state.style,
    };
    if (geometryCache) {
      const plain = balls.map((b) => ({
        id: b.id,
        radius: b.radius,
        mass: b.mass,
        position: { x: b.position.x, y: b.radius, z: b.position.z },
      }));
      options.balls = plain;
      options.ball = plain.find((b) => b.id === cueBall.id);
      cacheKey = key;
      posturePending = true;
      postureJobs.request({ key, options, adjustment, aimFrom: nextAimFrom, inputAt:lastAimInputAt,profile:perf.active });
      lastAimInputAt=0;
      nextAimFrom = null;
      return geometryCache;
    }
    posturePending = false;
    let p = perf.measure("solver",()=>solveAutomaticElevation(options));
    if(!options.fixedFeet && p.bridge && p.elevation>options.requestedElevation+1){
      const entry=prepareAim({...options,automaticElevation:true,fixedFeet:p.bridge.body.feet});
      if(!entry.blocked && entry.elevation<p.elevation){
        p=entry;aimFeet={...entry.bridge.body.feet};actualPerimeter=entry.bridge.body.perimeter;
      }
    }
    commitPose(p);
    placementPending=false;
    cacheKey = geometryKey();
    if (p.bridge) previousType = p.bridge.type;
    $("tipMap").getContext("2d").clearRect(0, 0, 140, 140);
    scheduleTipMap();
    return geometryCache;
  }
  function message(text, kind = "info") {
    if(text && (kind==='error'||/조준할 수 없|선택한 당점|공간을 확보할 수 없/.test(text)))hud.notice(text);
    uiText($("statusText"), text);
    if ($("statusText").dataset.kind !== kind) $("statusText").dataset.kind = kind;
  }
  function sync() {
    uiDirty=true;
  }
  function uiText(element, value) {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  }
  function uiDisabled(element, value) {
    if (element.disabled !== Boolean(value)) element.disabled = Boolean(value);
  }
  function syncImpl() {
    const g = geometry(),
      locked = busy(),
      standing = state.standing || state.space;
    uiDisabled(shoot, match.winner !== null ||
      match.last?.offTable ||
      locked ||
      placementPending ||
      state.lookMode ||
      standing ||
      g.blocked ||
      walking ||
      headBlend < 1 ||
      $("reviewView").value !== "eye");
    uiDisabled($("targetScore"), locked);
    uiDisabled($("lookButton"), locked || standing || headBlend < 1 || placementPending);
    if ($("lookButton").getAttribute("aria-pressed") !== String(state.lookMode))
      $("lookButton").setAttribute("aria-pressed", String(state.lookMode));
    uiText($("lookButton"), state.lookMode ? "시선 복귀" : "시선 전환");
    uiDisabled(spin, locked || state.lookMode);
    uiDisabled($("centerTip"), locked || state.lookMode);
    uiDisabled($("undoButton"), locked || !history.length);
    uiDisabled($("viewButton"), placementPending ||
      state.phase === "calculating" ||
      state.phase === "backswing" ||
      state.phase === "stroke");
    uiText($("viewButton"), standing ? "조준하기" : "일어서기");
    if ($("viewButton").getAttribute("aria-pressed") !== String(standing))
      $("viewButton").setAttribute("aria-pressed", String(standing));
    uiText($("aimHint"), state.lookMode
      ? "드래그 · 시선 이동 / 시선 복귀 후 타격"
      : standing
        ? "WASD 이동 · 마우스 시선 · Space 조준"
        : "Shift+WASD 큐 · Ctrl+WASD 당점 · 우클릭 시선 복귀");
    uiDisabled($("elevation"), locked || state.lookMode);
    uiDisabled($("applyPreset"), locked);
    uiDisabled($("applyPositions"), locked);
    uiText($("angleValue"), `${g.elevation.toFixed(1)}°${g.elevation > state.elevation + .01 ? ` · 자동 (기본 ${state.elevation.toFixed(1)}°)` : ""}`);
    $("elevation").max = profile.cue.maxElevation;
    uiText($("angleRange"), g.angleRanges?.length
      ? `가능 각도 ${g.angleRanges.map((r) => (r[0] === r[1] ? `${r[0]}°` : `${r[0]}–${r[1]}°`)).join(" · ")}`
      : g.blocked
        ? `최소 ${g.minElevation}° · 현재 자세 불가`
        : "각도 범위 계산 중");
    uiText($("speedRange"), `최대 ${(g.maxSpeed || 0).toFixed(1)} m/s · 안정 ${(g.comfortableSpeed || 0).toFixed(1)} m/s`);
    $("stepBack").hidden = true;
    uiDisabled($("stepBack"), state.phase === "calculating" ||
      state.phase === "backswing" ||
      state.phase === "stroke");
    uiText($("stepBack"), state.retreat >= 1.4 ? "자리로 돌아가기" : "뒤로 한 걸음");
    uiDisabled($("handButton"), locked || state.lookMode);
    uiText($("handButton"), state.handedness === 1 ? "오른손" : "왼손");
    uiText($("bridgeLabel"), g.bridge
      ? `${bridgeLabels[g.bridge.kind] || bridgeNames[g.bridge.type]} 브리지 · ${g.elevation.toFixed(1)}°`
      : "자세를 바꿔 주세요");
    uiText($("shootLabel"), match.winner !== null
        ? "경기 종료"
        : match.last?.offTable
          ? "새 배치 필요"
          : locked
            ? "타격 중"
            : standing
              ? "조준하기"
              : walking
                ? "자리 이동 중"
                : g.blocked
                  ? "타격 불가"
                  : state.phase === "pull"
                    ? "수동 스트로크"
                    : "좌클릭 + 좌우");
    $("lookButton").hidden=true;
    $("shootButton").setAttribute('aria-label','좌클릭을 누르고 마우스를 좌우로 움직여 직접 스트로크');
    $("powerFill").style.width =
      state.phase === "pull" ? `${state.pull * 100}%` : "0%";
    uiText($("powerLabel"), state.phase === "pull"
        ? `${Math.round(state.pull * 100)}% · 오른쪽으로 밀면 취소`
        : "누른 채 뒤로 당기고 앞으로 밀기");
    $("powerLimit").style.left = `${(g.blocked ? 0 : limitPull(1)) * 100}%`;
    $("comfortableLimit").style.left =
      `${Math.max(0, ((Math.max(profile.cue.minSpeed, g.comfortableSpeed || 0) - profile.cue.minSpeed) / (profile.cue.maxSpeed - profile.cue.minSpeed)) ** (1 / 1.35)) * 100}%`;
    if (!locked)
      message(
        resultMessage
          ? resultMessage
          : $("reviewView").value !== "eye"
            ? "개발자 검토 시점 · 타격·조준 입력 정지"
            : g.blocked
              ? g.reason || "큐가 쿠션이나 공에 걸립니다."
              : walking
                ? "당구대 바깥을 따라 자리를 잡고 있습니다."
                : standing
                  ? "WASD로 자리를 잡고 타격 방향을 바라본 뒤 Space로 조준하세요."
                  : `${match.turn === 0 ? "흰 공" : "노란 공"}을 조준하세요.`,
      );
  }
  function syncTip() {
    $("spinThumb").style.left = `${50 + state.tip.x * 50}%`;
    $("spinThumb").style.top = `${50 - state.tip.y * 50}%`;
    $("tipLabel").textContent =
      Math.hypot(state.tip.x, state.tip.y) < 0.08
        ? "중앙 당점"
        : `${state.tip.y > 0.08 ? "상단 " : state.tip.y < -0.08 ? "하단 " : ""}${state.tip.x > 0.08 ? "오른쪽" : state.tip.x < -0.08 ? "왼쪽" : ""} 당점`;
    sync();
    scheduleTipMap();
  }
  const snapshot = () =>
    balls.map((b) => ({
      id: b.id,
      position: b.position.toArray(),
      rotation: b.body.quaternion.toArray(),
    }));
  function restore(data) {
    for (const s of data) {
      const b = ballLookup.get(s.id);
      b.position.fromArray(s.position);
      b.mesh.position.copy(b.position);
      b.body.quaternion.fromArray(s.rotation);
      b.velocity.set(0, 0, 0);
      b.angularVelocity.set(0, 0, 0);
    }
  }
  function reset() {
    requestedMove=null;adjustment=null;
    pendingFinish=false;postureJobs.cancel();posturePending=false;acceptedInput=null;fps?.resetInput();
    match = newMatch(Number($("targetScore").value) || 10);
    match.turn = 1;
    cueBall = ballLookup.get("yellow");
    resultMessage = "";
    cacheKey = "";
    pendingAimEvent = null;
    pendingElevation = null;
    state.token++;
    controller?.abort();
    playback.stop();
    state.phase = "aim";
    state.shot = null;
    state.tip = { x: 0, y: 0 };
    actualPerimeter = null; aimFeet = null; freeFeet = null; aimAnchor = null; geometryCache=null;fps?.endStroke();
    autoReturn = null;
    state.yaw = shell?.mode === "practice" ? 0 : initialYaw;
    state.standing = true;
    state.lookMode = false;
    state.lookYaw = 0;
    state.lookPitch = 0;
    state.space = false;
    state.retreat = 0;
    state.hit = false;
    state.elevation = 0;
    $("elevation").value = 0;
    $("shotResult").textContent = "";
    lastTrajectory = null;
    history = [];
    if(shell?.mode==="practice")$("preset").value="practice-opening";
    for (const b of balls) {
      const opening=shell?.mode=== "practice" ? practiceOpening(profile.table)[b.id] : null;
      if(opening)b.position.set(opening[0],b.radius,opening[1]);else b.position.copy(b.home);
      b.mesh.position.copy(b.position);
      b.body.quaternion.identity();
      b.velocity.set(0, 0, 0);
      b.angularVelocity.set(0, 0, 0);
    }
    syncTip();
  }
  async function strike(pull = 0.42, manual = null) {
    if (
      busy() ||
      match.winner !== null ||
      match.last?.offTable ||
      state.standing ||
      state.space ||
      state.lookMode ||
      walking ||
      headBlend < 1 ||
      $("reviewView").value !== "eye"
    )
      return;
    flushInputs(performance.now() + 34);
    const g = geometry();
    if (g.blocked || posturePending) return;
    sound.enabled = $("soundToggle").checked;
    perf.measure("audioActivation", () => sound.arm());
    state.pull = limitPull(pull);
    resultMessage = "";
    $("shotResult").textContent = "";
    const before = { balls: snapshot(), match: structuredClone(match) },
      token = ++state.token,
      direction = g.frame.direction;
    const request = buildShotRequest({
      cueDirection: direction,
      cueBallId: cueBall.id,
      power: Math.min(manual ? manual.speed : speedFromPull(state.pull, profile), g.maxSpeed),
      tipOffset: state.tip,
      elevation: g.elevation,
      balls,
      table: profile.table,
      profileId: profile.id,
    });
    request.dimensionality = 3;
    request.stroke = makeStroke(request.cue.speed, g, human);
    if (manual) request.stroke=manualStrokeEnvelope(request.stroke,manual);
    state.shot = {
      before,
      geometry: g,
      manual,
      direction,
      origin: cueBall.position.clone(),
      request,
      stroke: makeStroke(request.cue.speed, g, human),
      feet: { ...currentFeet() },
    };
    state.phase = "calculating";
    controller = new AbortController();
    message("타구를 준비하고 있습니다…");
    sync();
    try {
      if (manual) {
        const origin = g.cueOrigin || g.contact;
        const session = client.openLiveShot(request, {
          origin: [origin.z, origin.x, origin.y],
          axis: [g.axis.z, g.axis.x, g.axis.y],
        }, controller.signal);
        const first = await session.ready;
        if (token !== state.token) return;
        const trajectory = { frames: [], events: [], duration: 0 };
        lastTrajectory = trajectory;
        history.push(before);
        state.shot.live = { session, trajectory, offset: 0, active: true, time: 0 };
        sound.prepare(trajectory);
        applyLiveChunk(state.shot.live, first);
        state.hit = true;
        sound.impact("cue", request.cue.speed / 3);
        state.phase = "stroke";
        message("");
        return;
      }
      const trajectory = await client.simulateShot(request, {
        signal: controller.signal,
      });
      if (token !== state.token) return;
      perf.measure("trajectoryPreparation", () => playback.prepare(trajectory));
      sound.prepare(trajectory);
      lastTrajectory = trajectory;
      history.push(before);
      state.shot.trajectory = trajectory;
      state.shot.stroke = trajectory.stroke || state.shot.stroke;
      state.elapsed = 0;
      state.hit = false;
      state.phase = "backswing";
      message("");
    } catch (error) {
      if (token !== state.token) return;
      state.phase = "aim";
      state.shot = null;
      pendingFinish=false;fps?.endStroke();
      message(error.message, "error");
    } finally {
      if (token === state.token) {
        if (!state.shot?.live) controller = null;
        sync();
      }
    }
  }
  function applyLiveChunk(live, chunk) {
    playback.prepare(chunk);
    playback.applyFrame(chunk.time);
    live.time = chunk.time;
    live.offset = chunk.offset;
    live.trajectory.frames.push(...chunk.frames.slice(live.trajectory.frames.length ? 1 : 0));
    live.trajectory.events.push(...chunk.events);
    live.trajectory.duration = chunk.time;
    sound.update(chunk.time);
  }
  async function advanceLiveShot(dt) {
    const shot = state.shot, live = shot?.live;
    if (!live || live.done || dt <= 0) return;
    live.timeOwed = Math.min(.10, (live.timeOwed || 0) + dt);
    if (live.pending) return;
    const step = Math.min(live.timeOwed, .05);
    live.timeOwed -= step;
    const released = shot.manual.released;
    const end = shot.geometry.maxBack + .22;
    const goal = released ? end : shot.manual.offset;
    const speed = released ? 1.25 : shot.geometry.maxSpeed;
    const offset = live.offset + clamp(goal - live.offset, -speed * step, speed * step);
    const active = live.active && (!released || live.offset < end - 1e-8);
    live.pending = true;
    try {
      const chunk = await live.session.step(step, offset, active);
      if (state.shot !== shot) return;
      applyLiveChunk(live, chunk);
      live.active = active;
      if (!active && state.phase === "stroke") {
        state.phase = "playing";
        state.elapsed = 0;
        sync();
      }
      if (chunk.done) {
        live.done = true;
        live.trajectory.miscue = chunk.miscue;
        controller = null;
        finish();
      }
    } catch (error) {
      if (state.shot !== shot) return;
      controller?.abort();
      controller = null;
      playback.stop();
      restore(shot.before.balls);
      history.pop();
      state.shot = null;
      state.phase = "aim";
      state.hit = false;
      fps?.endStroke();
      message(error.message, "error");
      sync();
    } finally {
      live.pending = false;
    }
  }
  function finish() {
    if(fps?.stroke?.hit){pendingFinish=true;return;}
    pendingFinish=false;
    adjustment=null;requestedMove=null;
    state.phase = "aim";
    state.shot = null;
    state.hit = false;
    state.standing = true;
    state.viewYaw = 0;
    match = finishSessionShot(shell?.mode||'local',match,lastTrajectory?.events);
    const labels = {
      score: "득점 +1 · 연속 공격",
      foul: "빡 -1 · 상대 차례",
      miss: "무득점 · 상대 차례",
      "off-table": "공 이탈 · 새 배치가 필요합니다",
    };
    resultMessage =
      match.winner !== null
        ? `${match.winner === 0 ? "흰 공" : "노란 공"} 승리! 새 배치로 다시 시작하세요.`
        : labels[match.last.outcome];
    cueBall = ballLookup.get(match.turn === 0 ? "white" : "yellow");
    freeFeet=currentFeet();
    aimFeet = null; entryFeet = null;
    state.tip = { x: 0, y: 0 };
    // FPS movement is deliberate: keep the shot position and gaze after a turn.
    autoReturn = null;
    cacheKey = "";
    lastAimView = null;
    for (const b of balls) {
      b.velocity.set(0, 0, 0);
      b.angularVelocity.set(0, 0, 0);
    }
    sync();
    syncTip();
    $("shotResult").textContent = lastTrajectory?.events.some(
      (e) => e.kind === "off-table",
    )
      ? "공이 테이블 밖으로 나갔습니다. 새 배치를 선택하세요."
      : `${lastTrajectory?.miscue ? "미스큐 추정 · " : ""}${lastTrajectory?.contactReport?.label || ""} · 접촉 판정은 추정 모델입니다.`;
  }
  function cancelPull() {
    if (state.phase === "pull") {
      state.phase = "aim";
      sync();
    }
  }
  $("resetButton").onclick = reset;
  $("targetScore").onchange = () => {
    const n = Number($("targetScore").value);
    if (!Number.isInteger(n) || n < 1 || n > 999) {
      $("targetScore").value = match.target;
      return;
    }
    reset();
  };
  function restorePreviousShot() {
    if (busy() || !history.length) return;
    pendingFinish=false;postureJobs.cancel();posturePending=false;acceptedInput=null;fps?.resetInput();
    const previous = history.pop();
    autoReturn = null;
    restore(previous.balls);
    match = previous.match;
    cueBall = ballLookup.get(match.turn === 0 ? "white" : "yellow");
    hud.clearResult(match.last);
    resultMessage = "";
    cacheKey = "";
    lastTrajectory = null;
    $("shotResult").textContent = "";
    state.standing = false;
    sync();
  }
  $("undoButton").onclick = restorePreviousShot;
  const canRepeatPracticeShot = () => shell.active && shell.mode === "practice" &&
    !shell.paused && !busy() && !fps?.stroke && history.length > 0;
  $("centerTip").onclick = () => {
    state.tip = { x: 0, y: 0 };
    syncTip();
  };
  $("lookButton").onclick = () => {
    if (
      busy() ||
      state.standing ||
      state.space ||
      posturePending ||
      headBlend < 1
    )
      return;
    aim = null;
    pendingAimEvent = null;
    state.lookMode = !state.lookMode;
    if (!state.lookMode) {
      state.lookYaw = 0;
      state.lookPitch = 0;
    }
    sync();
  };
  $("viewButton").onclick = () => {
    autoReturn=null;
    state.lookMode = false;
    state.lookYaw = 0;
    state.lookPitch = 0;
    cancelPull();
    postureJobs.cancel();posturePending=false;
    if(!state.standing){rejectPose();freeFeet=currentFeet();aimFeet=null;}
    if (match.winner !== null || match.last?.offTable) return;
    resultMessage = "";
    // Entering aim chooses a cue direction from the current gaze once. Subsequent
    // head movement is independent, including when returning from a menu.
    if(state.standing && fps?.ready)state.yaw=fps.yaw;
    const entry = state.standing ? prepareAim({ ball: cueBall, balls,
      direction: forward(), tip: state.tip, requestedElevation: 0,
      profile, human, handedness: state.handedness, style: state.style,
      fixedFeet: currentFeet(),automaticElevation:true,preferLowestElevation:true }) : null;
    if (entry?.blocked) {
      message(
        "현재 자리에서는 조준할 수 없습니다. 일어선 채 자리를 옮겨 주세요.",
      );
      return;
    }
    if (entry?.bridge) {
      state.elevation = entry.baseElevation;
      $("elevation").value = state.elevation;
      entryFeet = currentFeet() ? { ...currentFeet() } : null;
      aimFeet = { ...entry.bridge.body.feet };
      freeFeet = { ...aimFeet };
      aimAnchor = { ...aimFeet };
      actualPerimeter = entry.bridge.body.perimeter;
      commitPose(entry);
      previousType = entry.bridge.type;
      cacheKey = geometryKey();
      headBlend = 0;
    }
    state.standing = !state.standing;
    if(state.standing) fps?.releaseAimView();
    else fps?.alignView();
    cacheKey = geometryKey();
    if (!state.standing) state.retreat = 0;
    state.viewYaw = 0;
    state.viewPitch = 0;
    sync();
  };
  $("stepBack").onclick = () => {
    state.retreat =
      state.retreat >= 1.4 ? 0 : Math.min(1.4, state.retreat + 0.35);
    sync();
  };
  $("handButton").onclick = () => {
    cancelPull();
    state.handedness *= -1;
    sync();
    scheduleTipMap();
  };
  function help(open) {
    $("help").hidden = !open;
    $("helpButton").setAttribute("aria-expanded", String(open));
  }
  $("helpButton").onclick = () => help($("help").hidden);
  $("closeHelp").onclick = () => help(false);
  let aim = null,
    tipPointer = null,
    pullPointer = null;
  let pendingAimEvent = null, pendingElevation = null;
  function tipEvent(e) {
    const r = spin.getBoundingClientRect();
    const next = constrainTip(
      (e.clientX - r.left - r.width / 2) / (r.width / 2),
      -(e.clientY - r.top - r.height / 2) / (r.height / 2),
      profile.cue.maxTipOffset,
    );
    chooseTip(next);
  }
  function chooseTip(next) {
    if (state.lookMode) return;
    nextAimFrom=null;
    adjustment="tip";
    state.tip = next;
    sync();
  }
  spin.onpointerdown = (e) => {
    if (busy()) return;
    tipPointer = e.pointerId;
    spin.setPointerCapture(e.pointerId);
    tipEvent(e);
  };
  spin.onpointermove = (e) => {
    if (tipPointer === e.pointerId) tipEvent(e);
  };
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    spin.addEventListener(name, () => (tipPointer = null));
  spin.onkeydown = (e) => {
    if (busy()) return;
    const deltas = {
      ArrowLeft: [-0.025, 0],
      ArrowRight: [0.025, 0],
      ArrowUp: [0, 0.025],
      ArrowDown: [0, -0.025],
    };
    if (e.key === "Home") {
      e.preventDefault();
      state.tip = { x: 0, y: 0 };
      syncTip();
    }
    if (deltas[e.key]) {
      e.preventDefault();
      const [x, y] = deltas[e.key];
      chooseTip(
        constrainTip(
          state.tip.x + x,
          state.tip.y + y,
          profile.cue.maxTipOffset,
        ),
      );
    }
  };
  // All actual play uses Pointer Lock; the button only explains the gesture.
  shoot.onclick = () => message("마우스를 잠근 뒤 좌클릭을 누르고 좌우로 움직여 치세요.");
  document.addEventListener("visibilitychange", () => {
    lastTime = performance.now();
  });

  let lastDiagnosticTime = 0;
  function update(dt) {
    if(autoReturn){
      const step=advanceReturnWalk(autoReturn,dt);
      actualPerimeter=step.position;
      if(step.done){
        autoReturn=null;cacheKey="";
        const feet=currentFeet();
        if(feet)state.yaw=Math.atan2(cueBall.position.x-feet.x,cueBall.position.z-feet.z);
        sync();
      }
    }
    if (state.hit && !state.shot?.live) sound.update(playback.elapsed);
    const g = geometry(),
      direction = state.shot?.direction || g.frame?.direction || forward();
    if (actualPerimeter === null && !posturePending)
      actualPerimeter =
        g.bridge?.body.perimeter ??
        perimeterCoordinate(
          cueBall.position,
          profile.table,
          human.footClearance,
        );
    const observing =
      state.standing || state.space || state.phase === "playing";
    // Only standing pointer input changes the ground perimeter.
    walking = false;
    let pull =
        state.phase === "pull" && !g.blocked
          ? makeStroke(
              Math.min(speedFromPull(state.pull, profile), g.maxSpeed),
              g,
              human,
            ).back
          : Math.min(0.015, g.maxBack || 0.015),
      withdraw = 0;
    if (state.shot && !state.shot.manual) {
      pull = Math.min(0.015, g.maxBack || 0.015);
      if (state.phase === "backswing") {
        state.elapsed += dt;
        const u = clamp(state.elapsed / human.backswingSeconds, 0, 1),
          ease = u * u * (3 - 2 * u);
        pull += (state.shot.stroke.back - pull) * ease;
        if (u >= 1) {
          state.phase = "stroke";
          state.elapsed = 0;
        }
      }
      if (state.phase === "stroke") {
        const stroke = state.shot.stroke;
        state.elapsed += dt;
        pull = strokeAt(stroke, state.elapsed).offset;
        if (!state.hit && state.elapsed >= stroke.hitTime) {
          state.hit = true;
          sound.impact("cue", state.shot.request.cue.speed / 3);
          playback.start();
          playback.update(state.elapsed - stroke.hitTime);
        }
        if (state.shot && state.elapsed >= stroke.endTime) {
          state.phase = "playing";
          state.elapsed = 0;
          sync();
        }
      } else if (state.phase === "playing") {
        state.elapsed += dt;
        withdraw = clamp(state.elapsed / 0.35, 0, 1);
      }
    }
    if (state.shot?.manual) {
      pull=state.shot.live?.offset ?? 0;
      if(state.phase === "playing"){state.elapsed+=dt;withdraw=clamp(state.elapsed/.35,0,1);}
    } else if(fps?.stroke) pull=fps.stroke.offset;
    if (!state.shot && $("reviewView").value !== "eye") {
      const t = Number($("reviewStroke").value);
      pull = t >= 0 ? t * g.maxBack : t * g.maxFollow;
    }
    const wasReady = headBlend >= 1;
    headBlend = observing || walking ? 0 : Math.min(1, headBlend + dt * 3);
    const aimingReady = headBlend >= 1;
    if (wasReady !== aimingReady) sync();
    const axis = new THREE.Vector3(g.axis.x, g.axis.y, g.axis.z);
    cue.position
      .set(
        (g.cueOrigin || g.contact).x,
        (g.cueOrigin || g.contact).y,
        (g.cueOrigin || g.contact).z,
      )
      .addScaledVector(axis, -pull);
    cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    const awaitingPlacement =
      placementPending || (actualPerimeter === null && posturePending);
    cue.visible =
      !awaitingPlacement && !observing && !walking && aimingReady && !g.blocked;
    if (!perf.handOff && (!$("practice").hidden || $("debugToggle").checked))
      perf.measure("hand", () =>
        hand.update(
          g.bridge,
          direction,
          dt,
          ((!observing && aimingReady) ||
            (state.phase === "playing" && withdraw < 1)) &&
            !walking &&
            !awaitingPlacement,
          withdraw,
          pull,
        ),
      );
    // Keep the existing hand geometry for collision diagnostics only.
    hand.group.visible = false;
    if(!freeFeet && g.bridge){freeFeet={...g.bridge.body.feet};aimAnchor={...freeFeet};}
    const solvedFeet =
      currentFeet() ||
      g.bridge?.body.feet ||
      perimeterPoint(
        perimeterCoordinate(
          cueBall.position,
          profile.table,
          human.footClearance,
        ),
        profile.table,
        human.footClearance,
      );
    const entryMix = headBlend * headBlend * (3 - 2 * headBlend);
    const feet = entryFeet && !observing && headBlend < 1
      ? { x: entryFeet.x + (solvedFeet.x - entryFeet.x) * entryMix,
          y: solvedFeet.y, z: entryFeet.z + (solvedFeet.z - entryFeet.z) * entryMix }
      : solvedFeet;
    const firstPerson = $("reviewView").value === "eye";
    const visualBridge = firstPerson && g.bridge ? { ...g.bridge, support: {
      x:g.contact.x-g.axis.x*.22, y:g.contact.y-g.axis.y*.22,
      z:g.contact.z-g.axis.z*.22 } } : g.bridge;
    perf.measure("avatar",()=>riggedAvatar.update({body: g.bridge?.body, bridge:visualBridge, axis, pull, feet,
      direction, standing:observing || !aimingReady, firstPerson, dt,
      handedness:state.handedness}));
    // The local bridge arm and remote body both come from the same rigged asset.
    idleCue.visible = observing && !firstPerson;
    if (idleCue.visible) {
      const grip = riggedAvatar.point(state.handedness === -1 ? "LeftHand" : "RightHand");
      idleCue.position.copy(grip).add(new THREE.Vector3(0, 0.72, 0));
      idleCue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
    }
    let eye, focus;
    let targetFov = human.aimFieldOfView;
    if (observing || walking || (!g.bridge && !lastAimView)) {
      eye = {
        x: feet.x,
        y: human.standingEyeHeight - profile.table.height,
        z: feet.z,
      };
      const standing = standingView(feet, profile.table, human, camera.aspect);
      targetFov = standing.fov;
      focus = standingView(feet, profile.table, human, camera.aspect,
        state.shot?.geometry.contact || { ...cueBall.position, y: cueBall.radius }).focus;
    } else if (g.bridge) {
      eye = g.bridge.body.eye;
      focus = g.frame.focus;
      if (state.lookMode)
        focus = lookFocus(eye, focus, state.lookYaw, state.lookPitch);
      lastAimView = { eye, focus };
    } else {
      eye = lastAimView.eye;
      focus = lastAimView.focus;
    }
    const mix = initialized && !reduced ? 1 - Math.exp(-dt * 5) : 1;
    debug.update({
      enabled: $("debugToggle").checked,
      geometry: g,
      direction,
      balls,
      profile,
      human,
      trajectory: lastTrajectory,
      elapsed: performance.now() / 1000,
      tip: state.tip,
      handedness: state.handedness,
      speed: Math.min(
        speedFromPull(state.pull, profile),
        g.maxSpeed || profile.cue.minSpeed,
      ),
    });
    if (!$("practice").hidden && performance.now() - lastDiagnosticTime > 200) {
      lastDiagnosticTime = performance.now();
      if (!hand.diagnostics && g.bridge)
        hand.inspect(g.bridge, direction, balls, profile);
      const data = {
        phase: state.phase,
        handedness: state.handedness === 1 ? "right" : "left",
        mode: observing ? "standing" : "aim",
        yaw: state.yaw,
        renderEye: camera.position.toArray(),
        fov: camera.fov,
        blocked: g.blocked,
        reason: g.reason,
        bridge: g.bridge?.kind,
        poseFamily: g.bridge?.type,
        bridgeHeight: g.bridge?.height,
        bridgeLength: g.bridge?.length,
        bridgeSupport: g.bridge?.support,
        bridgeReason: g.bridge?.reason,
        skinFollowLimit: g.bridge?.skinFollowLimit,
        wristRoll: g.bridge?.wristRoll,
        visibility: hand.visibilityReason,
        reviewView: $("reviewView").value,
        elevation: g.elevation,
        angleRanges: g.angleRanges,
        feet,
        pelvis: g.bridge?.body.pelvis,
        shoulders: g.bridge?.body.shoulders,
        head: g.bridge?.body.head,
        bodyType: g.bridge?.body.type,
        bodyWeights: g.bridge?.body.weights,
        bodyBend: g.bridge?.body.bend,
        torsoYaw: g.bridge?.body.torsoYaw,
        neckYaw: g.bridge?.body.neckYaw,
        neckPitch: g.bridge?.body.neckPitch,
        blockedConstraint: g.blockedConstraint,
        rejectedConstraints: g.rejections,
        eye,
        bridgeWrist: g.bridge?.wrist,
        grip: g.bridge?.body.grip,
        reach: g.bridge?.body.reach,
        gripReach: g.bridge?.body.gripReach,
        maxBack: g.maxBack,
        maxFollow: g.maxFollow,
        maxSpeed: g.maxSpeed,
        comfortableSpeed: g.comfortableSpeed,
        tip: state.tip,
        balls: balls.map((b) => ({
          id: b.id,
          p: b.position,
          v: b.velocity,
          w: b.angularVelocity,
        })),
        contact: lastTrajectory?.contactReport || "미타격",
        handMesh: hand.diagnostics,
        avatar: riggedAvatar.diagnostics,
        aim: debug.metrics,
      };
      $("diagnostics").textContent = JSON.stringify(
        data,
        (k, v) => (typeof v === "number" ? Math.round(v * 10000) / 10000 : v),
        2,
      );
    }
    // Feet are the world anchor. Aim uses the authoritative solved eye with
    // no orbit, side offset or subsequent world-space clamp. Standing blends
    // only the head offset relative to these same feet.
    const offset = new THREE.Vector3(eye.x - feet.x, eye.y, eye.z - feet.z);
    if (!observing && !walking && g.bridge) {
      const u = headBlend * headBlend * (3 - 2 * headBlend);
      const desiredHead = new THREE.Vector3(
        offset.x * u,
        (human.standingEyeHeight - profile.table.height) * (1 - u) +
          offset.y * u,
        offset.z * u,
      );
      headOffset.copy(desiredHead);
      if (u < 1) look.lerp(new THREE.Vector3(focus.x, focus.y, focus.z), mix);
      else look.set(focus.x, focus.y, focus.z);
    } else {
      headOffset.lerp(offset, mix);
      if(observing && aim)look.set(focus.x,focus.y,focus.z);
      else look.lerp(new THREE.Vector3(focus.x, focus.y, focus.z), mix);
    }
    const eyeTarget = headTarget.set(feet.x + headOffset.x, headOffset.y, feet.z + headOffset.z);
    if (!observing && aimingReady && initialized && !reduced)
      camera.position.lerp(eyeTarget, 1 - Math.exp(-dt * 30));
    else camera.position.copy(eyeTarget);
    if (!observing && g.bridge) {
      const u = headBlend * headBlend * (3 - 2 * headBlend);
      camera.fov =
        standingView(feet, profile.table, human, camera.aspect).fov * (1 - u) +
        human.aimFieldOfView * u;
    } else camera.fov += (targetFov - camera.fov) * mix;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    if(fps && !fps.ready){const d=new THREE.Vector3();camera.getWorldDirection(d);fps.setView(Math.atan2(d.x,d.z),Math.asin(d.y));}
    fps?.applyCamera(camera);
    hand.applyFirstPersonVisibility(camera);
    debug.inspectCamera(camera, feet);
    initialized = true;
  }
  function scheduleTipMap() {
    clearTimeout(tipMapTimer);
    tipMapTimer = setTimeout(() => {
      if (busy() || posturePending || aim || pendingAimEvent) return;
      const g = geometry(),
        key = cacheKey;
      const plainBalls = balls.map((b) => ({
        id: b.id,
        radius: b.radius,
        mass: b.mass,
        position: { x: b.position.x, y: b.radius, z: b.position.z },
      }));
      const options = {
        ball: plainBalls.find((b) => b.id === cueBall.id),
        balls: plainBalls,
        direction: forward(),
        tip: { ...state.tip },
        requestedElevation: g.elevation,
        followCueHeight: true,
        profile,
        human,
        handedness: state.handedness,
        style: state.style,
        previousType,
        fixedFeet: currentFeet(),
      };
      mapWorker?.terminate();
      const worker = new Worker(
        new URL("./geometryWorker.js", import.meta.url),
        { type: "module" },
      );
      mapWorker = worker;
      worker.onmessage = ({ data }) => {
        worker.terminate();
        if (mapWorker === worker) mapWorker = null;
        if (data.key !== cacheKey || busy() || data.error) return;
        geometryCache.angleRanges = data.angleRanges;
        sync();
        const ctx = $("tipMap").getContext("2d");
        ctx.clearRect(0, 0, 140, 140);
        for (const p of data.map) {
          ctx.fillStyle = p.allowed
            ? p.risk
              ? "#d7994070"
              : "#45856a30"
            : "#1b2937c9";
          ctx.fillRect(70 + p.x * 70 - 3.5, 70 - p.y * 70 - 3.5, 7.2, 7.2);
        }
      };
      worker.onerror = () => {
        worker.terminate();
        if (mapWorker === worker) mapWorker = null;
      };
      worker.postMessage({ key, options });
    }, 300);
  }
  $("elevation").oninput = (e) => {
    pendingElevation = Number(e.target.value);
  };
  function flushInputs(now) {
    if (pendingAimEvent) {
      const e = pendingAimEvent;
      pendingAimEvent = null;
      // No legacy pointer-drag action in FPS mode; consumed by FpsControls.
    }
    if (pendingElevation !== null) {
      const value = pendingElevation;
      pendingElevation = null;
      cancelPull();
      state.elevation = value;
      sync();
      scheduleTipMap();
    }
  }
  function practice(open) {
    $("practice").hidden = !open;
    $("practiceButton").setAttribute("aria-expanded", String(open));
    if (open) {syncEditor();$("placementError").textContent="";}
  }
  $("practiceButton").onclick = () => practice($("practice").hidden);
  $("closePractice").onclick = () => practice(false);
  const openingPreset={id:"practice-opening",name:"기본 4구 배치",...practiceOpening(profile.table),yaw:0};
  const editorPresets = [
    openingPreset,
    ...presets,
    ...bridgePresets,
    ...bodyPresets,
    ...matchPresets,
  ];
  if (location.hostname === "127.0.0.1" && new URLSearchParams(location.search).has("liveCueReview"))
    editorPresets.push({ id:"review-score-recontact", name:"큐 접촉 검증",
      white:[0,-.35], red:[.07042503281263635,-.06246313408017157],
      red2:[-.0020824060775339603,-.10671568344347179], yellow:[1,.5],
      yaw:0, elevation:24.25, tip:[0,-.22560048506129532] });
  if (location.hostname === "127.0.0.1" && new URLSearchParams(location.search).has("impactReview"))
    editorPresets.push({id:"review-impact-straight",name:"타격 물리 검증",white:[0,-.35],red:[0,-.14],yaw:0,elevation:3});
  for (const p of editorPresets) {
    const option = document.createElement("option");
    option.value = p.id;
    option.textContent = p.name;
    $("preset").append(option);
  }
  const placementEditor=new BallPlacement($("ballEditor"),profile.table,profile.ball.radius,()=>{
    $("placementError").textContent="배치를 적용하면 게임에 반영됩니다.";
  });
  function syncEditor() {
    placementEditor.set(Object.fromEntries(balls.map(b=>[b.id,[b.position.x,b.position.z]])));
  }
  function place(positions) {
    requestedMove=null;adjustment=null;
    pendingFinish=false;postureJobs.cancel();posturePending=false;acceptedInput=null;fps?.resetInput();
    aimFeet = null; entryFeet = null; freeFeet=null; aimAnchor=null;
    geometryCache=null;fps?.endStroke();
    autoReturn = null;
    state.lookMode = false;
    state.lookYaw = 0;
    state.lookPitch = 0;
    lastAimView = null;
    placementPending = true;
    for (const b of balls) {
      const p = positions[b.id];
      if (
        !p ||
        !p.every(Number.isFinite) ||
        Math.abs(p[0]) > profile.table.length / 2 - b.radius + 1e-8 ||
        Math.abs(p[1]) > profile.table.width / 2 - b.radius + 1e-8
      )
        throw new Error("공의 중심은 쿠션 안에 있어야 합니다.");
      for (const other of balls) {
        if (other.id === b.id) continue;
        const q = positions[other.id];
        if (
          Math.hypot(p[0] - q[0], p[1] - q[1]) <
          b.radius + other.radius - 1e-8
        )
          throw new Error("공이 겹치지 않게 배치해 주세요.");
      }
    }
    for (const b of balls) {
      const [x, z] = positions[b.id];
      b.position.set(x, b.radius, z);
      b.mesh.position.copy(b.position);
      b.body.quaternion.identity();
    }
    lastTrajectory = null;
    $("shotResult").textContent = "";
    history = [];
    cacheKey = "";
    sync();
    syncEditor();
    scheduleTipMap();
  }
  $("applyPreset").onclick = () => {
    if (busy()) return;
    const p = editorPresets.find((p) => p.id === $("preset").value);
    try {
      pendingAimEvent = null;
      pendingElevation = null;
      autoReturn = null;
      state.shot = null;
      state.phase = "aim";
      state.tip = { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 };
      aimFeet = null;
      actualPerimeter = p.feet
        ? perimeterCoordinate(
            { x: p.feet[0], z: p.feet[1] },
            profile.table,
            human.footClearance,
          )
        : null;
      state.yaw = p.yaw;
      state.elevation = Math.min(p.elevation || 0, profile.cue.maxElevation);
      $("elevation").value = state.elevation;
      state.standing = false;
      state.retreat = 0;
      place(presetPositions(p,profile));
      syncTip();
      $("placementError").textContent = "";
    } catch (e) {
      $("placementError").textContent = e.message;
    }
  };
  $("applyPositions").onclick = () => {
    if (busy()) return;
    try {
      const positions = placementEditor.positions;
      place(positions);
      $("placementError").textContent = "배치를 적용했습니다.";
    } catch (e) {
      $("placementError").textContent = e.message;
    }
  };
  $("reviewView").onchange = () => {
    sync();
    if ($("reviewView").value !== "eye")
      message("개발자 검토 시점 · 타격과 조준 입력 정지");
  };
  function resize() {
    const {width, height} = canvas.getBoundingClientRect();
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  window.addEventListener("resize", resize);
  window.visualViewport?.addEventListener("resize", resize);
  const benchmarkAmplitude=Number(new URLSearchParams(location.search).get('dragAmplitude')) || 12;
  let benchmarkMotion,benchmarkLastYaw=0;
  perf.bind({
    prepare() {
      benchmarkMotion={minElevation:Infinity,maxElevation:-Infinity,minYaw:Infinity,maxYaw:-Infinity};
      reset();
      state.handedness = 1;
      $("preset").value =
        new URLSearchParams(location.search).get("bench") || "b-closed";
      $("applyPreset").onclick();
      practice(false);
      $("reviewView").value = "eye";
    },
    ready: () => !busy() && !posturePending && headBlend >= 1,
    begin(scenario) {
      aim = null;benchmarkLastYaw=0;
      if (["aim","standing","touch"].includes(scenario)) {
        state.standing=scenario==="standing";
        aim = { id: -99, x: 500, y:350, boundarySide: 0 };
      }
      if (scenario === "stroke") void strike(0.42);
    },
    input(scenario, t) {
      if(geometryCache?.frame) {
        const g=geometryCache,yaw=(state.standing || state.space)?state.yaw:Math.atan2(g.frame.direction.x,g.frame.direction.z);
        benchmarkMotion.minElevation=Math.min(benchmarkMotion.minElevation,g.elevation);
        benchmarkMotion.maxElevation=Math.max(benchmarkMotion.maxElevation,g.elevation);
        benchmarkMotion.minYaw=Math.min(benchmarkMotion.minYaw,yaw);
        benchmarkMotion.maxYaw=Math.max(benchmarkMotion.maxYaw,yaw);
      }
      if (["aim","standing","touch"].includes(scenario)) {
        const yaw=benchmarkAmplitude*human.aimDragRadiansPerPixel*(.5-.5*Math.cos(t*Math.PI*4));
        if(scenario==='standing')fps.cb.move((yaw-benchmarkLastYaw)*2,0);
        else fps.cb.cue(-(yaw-benchmarkLastYaw),0);
        benchmarkLastYaw=yaw;
      }
      if (scenario === "elevation") {
        const n = Math.round(5 + 10 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2)));
        if (n !== Number($("elevation").value)) {
          $("elevation").value = n;
          $("elevation").oninput({ target: $("elevation") });
        }
      }
    },
    status: () => ({
      phase: state.phase,
      hit: state.hit,
      trajectoryFrames: lastTrajectory?.frames.length || 0,
      posturePending,
      standing:state.standing,
      motion:benchmarkMotion,
    }),
    end() {

      pendingAimEvent = null;
      aim = null;
    },
  });
  resize();
  syncTip();
  const reviewQuery = new URLSearchParams(location.search);
  if (reviewQuery.has("case")) {
    const fixture = [
      ...presets,
      ...bridgePresets,
      ...bodyPresets,
      ...matchPresets,
    ].find((p) => p.id === reviewQuery.get("case"));
    if (fixture) {
      $("preset").value = fixture.id;
      $("applyPreset").onclick();
    }
    $("reviewView").value = ["eye", "side", "top", "third", "third-front", "third-back"].includes(
      reviewQuery.get("view"),
    )
      ? reviewQuery.get("view")
      : "eye";
    if (reviewQuery.get("debug") === "1") {
      $("debugToggle").checked = true;
      practice(false);
    }
  }
  const menu=document.createElement("section");
  menu.id="fpsMenu";menu.setAttribute("aria-label","게임 메뉴");
  $("app").append(menu);
  const applySettings=settings=>{
    if(fps)fps.settings=settings;sound.volume=settings.volume;
    renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='high'?2:settings.quality==='medium'?1.5:1));
    renderer.shadowMap.enabled=settings.quality!=='low';renderer.shadowMap.needsUpdate=true;resize();
  };
  shell=new GameShell(menu,{
    settings:applySettings,
    launch:(mode,target)=>{$("targetScore").value=target;reset();document.body.classList.toggle('session-practice',mode==='practice');},
    restart:()=>reset(),canRepeat:()=>history.length > 0 || Boolean(busy() && state.shot),repeat:()=>{
      if(busy()&&state.shot){const previous=state.shot.before;state.token++;controller?.abort();controller=null;playback.stop();state.phase='aim';state.shot=null;pendingFinish=false;fps?.resetInput();if(previous&&history.at(-1)!==previous)history.push(previous);}
      restorePreviousShot();
    },editor:()=>practice(true),home:()=>{reset();practice(false);},
  });
  const pause=document.createElement('button');pause.id='fpsResume';pause.textContent='메뉴로 돌아가기';pause.hidden=true;
  pause.onclick=()=>{practice(false);help(false);shell.editorOpen=false;shell.render('pause');};$("app").append(pause);
  $("closePractice").onclick=pause.onclick;
  function applyControlInput({dx=0,dz=0,yaw=0,elevation=0,tipX=0,tipY=0,
    edge=false,time=performance.now()}) {
    const old=requestedMove || currentFeet();
    const next=(dx || dz) && old ? walkStep(old,dx,dz,profile.table,human.bodyRadius) : null;
    if (state.standing || state.phase==="playing") {
      if (next) {freeFeet=next;aimFeet=null;autoReturn=null;}
      return;
    }
    if (busy() || !geometryCache?.bridge) return;
    // All changes in this input interval share one geometry request. A
    // modifier transition adds to pending values instead of rolling them back.
    if (next && Math.hypot(next.x-old.x,next.z-old.z) > 1e-8 &&
        Math.hypot(next.x-currentFeet().x,next.z-currentFeet().z) <= .07) requestedMove=next;
    if (tipX || tipY) state.tip=constrainTip(state.tip.x+tipX,state.tip.y+tipY,profile.cue.maxTipOffset);
    const accepted=acceptedInput;
    if (yaw) state.yaw=boundedAimYaw(state.yaw-yaw,accepted?.yaw??state.yaw);
    if (elevation) {
      // Raising the cue acts on the elevation the player sees. The saved
      // base can be far below this pose after automatic clearance adjustment.
      const base = elevation > 0 ? Math.max(state.elevation,geometryCache.elevation) : state.elevation;
      const lower = Math.max(0,(accepted?.elevation??base)-2);
      const upper = Math.min(profile.cue.maxElevation,Math.max(accepted?.elevation??base,
        geometryCache.elevation)+2);
      state.elevation=clamp(base+elevation,lower,upper);
    }
    const axes=[];
    if (requestedMove) axes.push("move");
    if (state.tip.x!==accepted?.tip.x || state.tip.y!==accepted?.tip.y) axes.push("tip");
    if (state.elevation!==accepted?.elevation) axes.push("elevation");
    if (Math.abs(aimYawOffset(state.yaw,accepted?.yaw??state.yaw))>1e-9) axes.push("yaw");
    adjustment=axes.join("/")||null;
    nextAimFrom=axes.includes("yaw") ? accepted?.yaw??null : null;
    if(!adjustment && accepted && !placementPending){
      // Opposite taps that cancel before the worker replies leave the already
      // certified pose in place. A fresh entry search would reselect its height.
      postureJobs.cancel();
      posturePending=false;
      cacheKey=geometryKey();
    }
    $("elevation").value=state.elevation;
    lastAimInputAt=time;
    sync();
    if (edge) geometry();
  }
  fps=new FpsControls(canvas,menu,{
    reviewTurn: turn => {
      if (!shell.bypass) return;
      match.turn=turn;
      cueBall=ballLookup.get(turn ? "yellow" : "white");
    },
    reviewTrajectory:()=>shell.bypass?lastTrajectory:null,
    inspect:()=>({standing:state.standing,phase:state.phase,pending:posturePending,ready:headBlend>=1,
      cueYaw:state.yaw,tip:{...state.tip},appliedTip:acceptedInput?.tip,feet:{...currentFeet()},base:state.elevation,
      actual:geometryCache?.elevation,bridge:geometryCache?.bridge?.support,
      direction:geometryCache?.frame?.direction,eye:camera.position.toArray(),fov:camera.fov,
      renderedFrames:renderer.info.render.frame,match:structuredClone(match),cueBall:cueBall.id,
      range:geometryCache?{back:geometryCache.maxBack,follow:geometryCache.maxFollow,maxSpeed:geometryCache.maxSpeed,skinFollow:geometryCache.bridge?.skinFollowLimit}:null,
      cueOffset:state.shot?.live?.offset,cueEvents:lastTrajectory?.events.filter(e=>e.kind==="cue-recontact"),
      roomScore:room?.readScore(),
      shot:state.shot?.request?.cue,strokeRequest:state.shot?.request?.stroke,arm:riggedAvatar.diagnostics,body:geometryCache?.bridge?.body,sessionMode:shell.mode,player:shell.roster[match.turn],avatarColor:riggedAvatar.bodyColor,balls:balls.map(b=>[b.id,...b.position.toArray()])}),
    minSpeed:profile.cue.minSpeed,
    cueYaw:()=>geometryCache?.frame?Math.atan2(geometryCache.frame.direction.x,geometryCache.frame.direction.z):state.yaw,
    standing:()=>state.standing || state.phase==='playing',
    aimView:()=>{const g=geometryCache;const eye=g?.bridge?.body.eye,focus=g?.frame?.focus;
      if(!eye || !focus)return {yaw:state.yaw,pitch:0};
      return {yaw:Math.atan2(focus.x-eye.x,focus.z-eye.z),pitch:Math.atan2(focus.y-eye.y,Math.hypot(focus.x-eye.x,focus.z-eye.z))};},
    canControl:()=>!shell.paused && (!busy() || state.phase==='playing') && $("reviewView").value==='eye',
    toggle:()=>{if(!busy())$("viewButton").onclick();},
    repeat:()=>{if(canRepeatPracticeShot())restorePreviousShot();},
    menu:open=>{
      if (open && shell.editorOpen) pause.onclick();
      else shell.lock(open);
      pause.hidden=true;sync();
    },
    resume:()=>{shell.editorOpen=false;$("reviewView").value='eye';practice(false);help(false);state.lookMode=false;},
    input: applyControlInput,
    flush: () => {
      if (!state.standing && !busy() && adjustment) geometry();
    },
    move: (dx,dz) => applyControlInput({dx,dz}),
    cue: (yaw,elevation) => applyControlInput({yaw,elevation}),
    tip: (tipX,tipY) => applyControlInput({tipX,tipY}),
    begin:()=>{
      if(busy() || state.standing || headBlend<1 || posturePending || placementPending || match.winner!==null || match.last?.offTable)return null;
      const g=geometry();
      if (posturePending) return null;
      if(g.blocked || g.maxSpeed<profile.cue.minSpeed){hud.notice('스트로크 공간 부족 · WASD로 위치를 조정하세요');return null;}
      return g;
    },
    hit:(speed,stroke)=>{stroke.speed=clamp(speed,profile.cue.minSpeed,Math.min(profile.cue.maxSpeed,geometry().maxSpeed));void strike(.42,stroke);},
    end:stroke=>{
      if(pendingFinish)finish();
    },
  });
  applySettings(shell.settings);
  const roomReviewView=new URLSearchParams(location.search).get("roomReview");
  shell.bypass=location.hostname==='127.0.0.1' && roomReviewView!=="menu" && /Review|Replay|bench=/.test(location.search);
  if(shell.bypass){shell.active=true;menu.hidden=true;document.body.classList.remove('shell-main','shell-open');}
  document.addEventListener('pointerlockchange',()=>{$("app").classList.toggle('fps-locked',fps.locked);});
  const fpsReadout=new URLSearchParams(location.search).has('fpsDebug') ? document.createElement('pre') : null;
  if(fpsReadout){fpsReadout.id='fpsReadout';fpsReadout.style.cssText='position:fixed;left:18px;top:140px;z-index:70;pointer-events:none;background:#102029d9;color:white;font-size:12px;padding:8px';$("app").append(fpsReadout);}
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('hudReview'))
    import('../tools/hud-review.js').then(m=>m.mountHudReview(fps,menu));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('stabilityReview'))
    import('../tools/stability-review.js').then(m=>m.runStabilityReview(fps,menu));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('strokeReview'))
    import('../tools/stroke-review.js').then(m=>m.runStrokeReview(fps,menu));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('liveCueReview'))
    import('../tools/live-cue-review.js').then(m=>m.reviewLiveCue(fps,shell));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('keysReview'))
    import('../tools/keys-review.js').then(m=>m.reviewKeys(fps,shell));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('shellReplay'))
    import('../tools/shell-review.js').then(m=>m.reviewShell(fps,menu,shell));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('armReview'))
    import('../tools/arm-review.js').then(m=>m.reviewArms(fps,menu));
  if(location.hostname==='127.0.0.1' && new URLSearchParams(location.search).has('fpsReplay'))
    import('../tools/fps-review.js').then(m=>m.runFpsReview(fps,menu));
  let fpsReadoutTime=0;
  let shadowKey = "";
  let displayedMatch, displayedTurn, displayedMode, displayedRoster;
  const roomReview = location.hostname==="127.0.0.1" && roomReviewView
    ? (await import("../tools/room-review.js")).reviewRoom({camera,renderer,fps,shell}) : null;
  renderer.setAnimationLoop(() => {
    const now = performance.now(),
      dt = shell.paused?0:Math.max(0, (now - lastTime) / 1000);
    lastTime = now;
    if (document.hidden) return;
    perf.beginFrame(now);
    if(fps)fps.update(null,now);
    flushInputs(now);
    perf.measure("playback", () => {
      if (state.shot?.live) void advanceLiveShot(dt);
      else playback.update(dt);
    });
    perf.measure("update", () => update(Math.min(dt, 0.1)));
    if(fpsReadout && now-fpsReadoutTime>100){fpsReadoutTime=now;fpsReadout.textContent=JSON.stringify({locked:fps.locked,phase:state.phase,standing:state.standing,feet:currentFeet(),cueYaw:state.yaw,headYaw:fps.yaw,headPitch:fps.pitch,tip:state.tip,base:state.elevation,actual:geometryCache?.elevation,pending:posturePending,keys:[...fps.keys],lastKey:fps.lastKey,stroke:fps.stroke ? {offset:fps.stroke.offset,speed:fps.stroke.speed,hit:fps.stroke.hit}:null},null,2);}
    if(uiDirty){uiDirty=false;perf.measure("ui",syncImpl);}
    const review = $("reviewView").value,
      g = geometry();
    perf.measure('hud',()=>hud.update({standing:state.standing||state.space,phase:state.phase,geometry:g,
      baseElevation:acceptedInput?.elevation??state.elevation,tip:acceptedInput?.tip??state.tip,match,fps,mode:shell.mode,playerNames:shell.roster.map(p=>p.name),
      ready:headBlend>=1,pending:posturePending,canRepeat:canRepeatPracticeShot()},now));
    if (review !== "eye" && g.bridge && !busy()) {
      const p = g.bridge.support,
        d = g.frame.direction,
        r = { x: -d.z, z: d.x };
      camera.position.set(
        p.x + (review === "side" ? r.x * 0.65 : 0),
        p.y + (review === "side" ? 0.15 : 0.6),
        p.z + (review === "side" ? r.z * 0.65 : 0.001),
      );
      if ($("debugToggle").checked || review.startsWith("third")) {
        const body = g.bridge.body,
          center = {
            x: (body.feet.x + g.contact.x) / 2,
            y: (body.feet.y + body.head.y) / 2,
            z: (body.feet.z + g.contact.z) / 2,
          };
        camera.position.set(
          center.x + (review !== "top" ? r.x * 2.4 : 0),
          review !== "top" ? 0.65 : 2.8,
          center.z + (review !== "top" ? r.z * 2.4 : 0.001),
        );
        if (review.startsWith("third")) {
          // Frame the current rendered body, including its soles and head.
          const bounds = new THREE.Box3().setFromObject(riggedAvatar.group);
          const target = new THREE.Vector3(
            (body.pelvis.x + body.head.x) / 2,
            (body.feet.y + body.head.y) / 2,
            (body.pelvis.z + body.head.z) / 2,
          );
          if (state.standing || state.space) {
            const standingFeet = currentFeet() || body.feet;
            target.set(standingFeet.x, standingFeet.y + .85, standingFeet.z);
          }
          const size = new THREE.Vector3(1, 1.7, 1);
          const side = review === "third" ? 1 : review === "third-front" ? .16 : -.16;
          const back = review === "third" ? -.65 : review === "third-front" ? 1 : -1;
          const direction = new THREE.Vector3(r.x * side + d.x * back, .3,
            r.z * side + d.z * back).normalize();
          const distance = Math.max(1.7, size.length() * 1.15);
          camera.position.copy(target).addScaledVector(direction, distance);
          if (review === "third") {
            // Stay outside the same rail as the feet, so the table does not hide the legs.
            const feet = body.feet;
            const hx = profile.table.length / 2 + profile.table.railWidth;
            const hz = profile.table.width / 2 + profile.table.railWidth;
            const edgeX = Math.abs(feet.x) - hx > Math.abs(feet.z) - hz;
            const outward = edgeX
              ? new THREE.Vector3(Math.sign(feet.x || 1), 0, 0)
              : new THREE.Vector3(0, 0, Math.sign(feet.z || 1));
            const tangent = new THREE.Vector3(-outward.z, 0, outward.x);
            camera.position.set(feet.x, target.y + .75, feet.z)
              .addScaledVector(outward, .9).addScaledVector(tangent, 1.3);
          }
          // Keep the review eye inside the room shell.
          camera.position.x = THREE.MathUtils.clamp(camera.position.x, -2.84, 2.84);
          camera.position.z = THREE.MathUtils.clamp(camera.position.z, -2.34, 2.34);
          camera.lookAt(target);
        } else camera.lookAt(center.x, center.y, center.z);
      } else camera.lookAt(p.x, p.y, p.z);
      camera.fov = review.startsWith("third") ? (state.standing || state.space ? 88 : 65) : 46;
      camera.updateProjectionMatrix();
    }
    const nextShadowKey = [
      cue.visible,
      cue.position.x,
      cue.position.y,
      cue.position.z,
      ...cue.quaternion.toArray(),
      hand.group.visible,
      hand.group.position.x,
      hand.group.position.y,
      hand.group.position.z,
      hand.group.rotation.y,
      hand.group.scale.x,
      hand.poseRevision,
      ...balls.flatMap((b) => [b.position.x, b.position.y, b.position.z]),
    ].join(",");
    if (nextShadowKey !== shadowKey) {
      renderer.shadowMap.needsUpdate = true;
      shadowKey = nextShadowKey;
    }
    riggedAvatar.setColor(shell.roster[match.turn].color);
    for(const b of balls){if(b.contactShadow){const h=Math.max(0,b.position.y-b.radius);b.contactShadow.position.set(b.position.x-b.position.y*b.shadowSlope.x,.0006,b.position.z-b.position.y*b.shadowSlope.z);b.contactShadow.material.opacity=1/(1+h*12);b.contactShadow.scale.setScalar(1+h*2);}}
    if (room && (displayedMatch!==match || displayedTurn!==match.turn ||
      displayedMode!==shell.mode || displayedRoster!==shell.roster)) {
      displayedMatch=match;
      displayedTurn=match.turn;
      displayedMode=shell.mode;
      displayedRoster=shell.roster;
      room.setMatch(match,shell.mode,shell.roster);
    }
    if(!shell.active&&!shell.bypass){camera.position.set(2.34,1.08,1.86);camera.lookAt(-.53,.33,-1.31);cue.visible=false;riggedAvatar.group.visible=false;idleCue.visible=false;}
    roomReview?.before(now);
    perf.measure("render", () => renderer.render(scene, camera));
    roomReview?.after(now,performance.now()-now);
    if(renderInputAt){perf.sample("inputToFrame",performance.now()-renderInputAt);renderInputAt=0;}
    perf.endFrame();
  });
}
