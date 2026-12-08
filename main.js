import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js";
import { buildShotRequest } from "./shotRequestBuilder.js";
import { PooltoolPhysicsClient } from "./pooltoolPhysicsClient.js";
import { TrajectoryPlayer } from "./trajectoryPlayer.js";
import {
  clamp,
  constrainTip,
  distanceToRail,
  resolveShotGeometry,
  speedFromPull,
} from "./shotGeometry.js";

const $ = (id) => document.getElementById(id);
const canvas = $("scene"),
  status = $("statusText"),
  shoot = $("shootButton"),
  spinPad = $("spinPad");
const profile = await fetch("./physics-profile.json").then((response) =>
  response.json(),
);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101b22);
scene.fog = new THREE.Fog(0x101b22, 7, 18);
const camera = new THREE.PerspectiveCamera(
  profile.camera.fieldOfView,
  1,
  0.015,
  40,
);
const world = new THREE.Group();
scene.add(world);
const floorY = -profile.table.height;
const ambient = new THREE.HemisphereLight(0xcce1eb, 0x35302a, 1.6);
scene.add(ambient);
const light = new THREE.DirectionalLight(0xfff4df, 3.2);
light.position.set(0.3, 5, 1.3);
light.castShadow = true;
light.shadow.mapSize.set(2048, 2048);
light.shadow.camera.left = -4;
light.shadow.camera.right = 4;
light.shadow.camera.top = 3;
light.shadow.camera.bottom = -3;
light.shadow.normalBias = 0.015;
light.shadow.bias = -0.0001;
scene.add(light);
const fill = new THREE.DirectionalLight(0x98b5ca, 1);
fill.position.set(-3, 2, -3);
scene.add(fill);
const materials = {
  cloth: new THREE.MeshStandardMaterial({ color: 0x237d8d, roughness: 0.95 }),
  cushion: new THREE.MeshStandardMaterial({ color: 0x1b6879, roughness: 0.86 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5a3a28, roughness: 0.45 }),
  frame: new THREE.MeshStandardMaterial({
    color: 0x1a242a,
    metalness: 0.3,
    roughness: 0.42,
  }),
  metal: new THREE.MeshStandardMaterial({
    color: 0xb8aaa0,
    metalness: 0.7,
    roughness: 0.35,
  }),
};
function box(x, y, z, material, px, py, pz) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), material);
  mesh.position.set(px, py, pz);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  world.add(mesh);
  return mesh;
}
function buildRoom() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshStandardMaterial({ color: 0x202c31, roughness: 0.92 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  scene.add(floor);
  // Quiet floor joints establish human scale without filling the player's view.
  const grid = new THREE.GridHelper(24, 24, 0x304047, 0x26343a);
  grid.position.y = floorY + 0.001;
  scene.add(grid);
  box(
    14,
    3.8,
    0.15,
    new THREE.MeshStandardMaterial({ color: 0x1b2c34, roughness: 1 }),
    0,
    1.1,
    -5.5,
  );
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x283c43,
    roughness: 0.85,
  });
  for (let i = -5; i <= 5; i++)
    box(0.025, 2.4, 0.04, panelMat, i * 0.65, 0.9, -5.39);
}
function buildTable() {
  const { length: l, width: w, railWidth: r, cushionHeight: h } = profile.table;
  box(l + 2 * r, 0.18, w + 2 * r, materials.frame, 0, -0.14, 0);
  box(l + 0.04, 0.035, w + 0.04, materials.cloth, 0, -0.0195, 0);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(l, w), materials.cloth);
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.y = 0;
  cloth.receiveShadow = true;
  world.add(cloth);
  // Cushion nose at exactly x/z = the physical playable boundary, height 37 mm.
  function cushion(length, axis, side) {
    const shape = new THREE.Shape();
    shape.moveTo(0, h);
    shape.lineTo(0.045, h + 0.003);
    shape.lineTo(0.055, 0.003);
    shape.lineTo(0.022, 0.003);
    shape.closePath();
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }),
      materials.cushion,
    );
    if (axis === "z") {
      mesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      mesh.position.set(side > 0 ? length / 2 : -length / 2, 0, (side * w) / 2);
    } else {
      mesh.rotation.y = side > 0 ? 0 : Math.PI;
      mesh.position.set((side * l) / 2, 0, side > 0 ? -length / 2 : length / 2);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    world.add(mesh);
  }
  cushion(l, "z", 1);
  cushion(l, "z", -1);
  cushion(w, "x", 1);
  cushion(w, "x", -1);
  for (const side of [-1, 1]) {
    box(
      l + 2 * r,
      h + 0.025,
      r - 0.05,
      materials.wood,
      0,
      (h + 0.025) / 2 - 0.025,
      side * (w / 2 + 0.05 + (r - 0.05) / 2),
    );
    box(
      r - 0.05,
      h + 0.025,
      w + 0.1,
      materials.wood,
      side * (l / 2 + 0.05 + (r - 0.05) / 2),
      (h + 0.025) / 2 - 0.025,
      0,
    );
  }
  for (const x of [-l * 0.33, l * 0.33])
    for (const z of [-w * 0.33, w * 0.33]) {
      box(
        0.16,
        profile.table.height - 0.22,
        0.16,
        materials.frame,
        x,
        (-profile.table.height - 0.22) / 2,
        z,
      );
      box(0.2, 0.035, 0.2, materials.metal, x, floorY + 0.0175, z);
    }
  const diamondMat = new THREE.MeshStandardMaterial({
    color: 0xe4d1ad,
    roughness: 0.35,
  });
  for (let i = 1; i < 8; i++)
    for (const side of [-1, 1]) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.0055, 10, 8),
        diamondMat,
      );
      marker.scale.y = 0.25;
      marker.position.set(
        -l / 2 + (l * i) / 8,
        h + 0.001,
        side * (w / 2 + r * 0.64),
      );
      world.add(marker);
    }
  for (let i = 1; i < 4; i++)
    for (const side of [-1, 1]) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.0055, 10, 8),
        diamondMat,
      );
      marker.scale.y = 0.25;
      marker.position.set(
        side * (l / 2 + r * 0.64),
        h + 0.001,
        -w / 2 + (w * i) / 4,
      );
      world.add(marker);
    }
}
buildRoom();
buildTable();
const balls = [],
  ballLookup = new Map();
function createBall(id, color, x, z, dots) {
  const radius = profile.ball.radius;
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 32),
    new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.03 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  if (dots)
    for (const axis of [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1),
    ]) {
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.1, 16),
        new THREE.MeshStandardMaterial({ color: 0xb83a2c, roughness: 0.2 }),
      );
      dot.position.copy(axis.clone().multiplyScalar(radius + 0.0001));
      dot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
      body.add(dot);
    }
  const mesh = new THREE.Group();
  mesh.add(body);
  scene.add(mesh);
  const ball = {
    id,
    body,
    mesh,
    radius,
    mass: profile.ball.mass,
    position: new THREE.Vector3(x, radius, z),
    home: new THREE.Vector3(x, radius, z),
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
  };
  mesh.position.copy(ball.position);
  balls.push(ball);
  ballLookup.set(id, ball);
}
createBall("white", 0xfff4dc, -0.72, -0.18, true);
createBall("yellow", 0xe7b72d, 0.82, -0.28, true);
createBall("red", 0xb32227, 0.32, 0.12, false);
const cueBall = ballLookup.get("white");
const cue = new THREE.Group();
scene.add(cue);
function cueSegment(length, tipRadius, buttRadius, color, front) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(tipRadius, buttRadius, length, 24),
    new THREE.MeshStandardMaterial({ color, roughness: 0.33 }),
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.z = -(front + length / 2);
  mesh.castShadow = true;
  cue.add(mesh);
}
const shaft = profile.cue.shaftRadius,
  butt = profile.cue.buttRadius;
cueSegment(0.004, shaft, shaft, 0x537d8e, 0);
cueSegment(0.018, shaft, shaft, 0xeae3cd, 0.004);
cueSegment(0.9, shaft, butt * 0.73, 0xd6b985, 0.022);
cueSegment(profile.cue.length - 0.922, butt * 0.73, butt, 0x3c2622, 0.922);
const client = new PooltoolPhysicsClient();
const player = new TrajectoryPlayer(ballLookup, { onComplete: finishShot });
const initialYaw = Math.atan2(
  0.32 - cueBall.position.x,
  0.12 - cueBall.position.z,
);
const state = {
  phase: "aim",
  ready: false,
  yaw: initialYaw,
  viewYaw: initialYaw,
  standing: false,
  spaceView: false,
  tip: { x: 0, y: 0 },
  pull: 0.42,
  shot: null,
  stroke: 0,
  hit: false,
  token: 0,
  error: false,
};
let controller = null,
  history = [],
  lastTime = performance.now(),
  cameraInitialized = false;
const cameraTarget = new THREE.Vector3(),
  lookTarget = new THREE.Vector3();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const forward = () => ({ x: Math.sin(state.yaw), z: Math.cos(state.yaw) });
const busy = () => ["calculating", "stroke", "playing"].includes(state.phase);
function message(text, kind = "info") {
  status.textContent = text;
  status.dataset.kind = kind;
  state.error = kind === "error";
}
function syncControls() {
  const locked = busy();
  shoot.disabled =
    !state.ready ||
    locked ||
    state.standing ||
    state.spaceView ||
    geometry().blocked;
  spinPad.disabled = locked;
  $("centerTip").disabled = locked;
  $("undoButton").disabled = locked || !history.length;
  $("viewButton").disabled =
    state.phase === "calculating" || state.phase === "stroke";
  const standing = state.standing || state.spaceView;
  $("viewButton").setAttribute("aria-pressed", String(standing));
  $("viewButton").textContent = standing ? "조준 자세" : "배치 보기";
  $("shootLabel").textContent =
    state.phase === "calculating"
      ? "계산 중…"
      : state.phase === "playing" || state.phase === "stroke"
        ? "타격 중"
        : !state.ready
          ? "연결 대기"
          : standing
            ? "조준 자세로"
            : state.phase === "pull"
              ? "놓으면 타격"
              : "당겨서 치기";
  $("powerLabel").textContent =
    state.phase === "pull"
      ? `${Math.round(state.pull * 100)}% · 오른쪽으로 밀면 취소`
      : "← 당겨서 힘 조절";
  $("powerFill").style.width =
    `${state.phase === "pull" ? state.pull * 100 : 0}%`;
}
function geometry() {
  return resolveShotGeometry(cueBall, forward(), state.tip, profile, balls);
}
function syncTip() {
  $("spinThumb").style.left = `${50 + state.tip.x * 50}%`;
  $("spinThumb").style.top = `${50 - state.tip.y * 50}%`;
  const words = [];
  if (Math.abs(state.tip.y) > 0.08)
    words.push(state.tip.y > 0 ? "상단" : "하단");
  if (Math.abs(state.tip.x) > 0.08)
    words.push(state.tip.x > 0 ? "오른쪽" : "왼쪽");
  $("tipLabel").textContent = words.length
    ? words.join(" ") + " 당점"
    : "중앙 당점";
  spinPad.setAttribute(
    "aria-label",
    `당점 선택: ${$("tipLabel").textContent}. 방향키로 이동, Home으로 중앙`,
  );
  if (state.ready && !busy() && !state.error) showAimStatus();
  syncControls();
}
function showAimStatus() {
  message(
    geometry().blocked
      ? "큐가 쿠션이나 공에 걸립니다. 방향 또는 당점을 바꿔 주세요."
      : "흰 공을 조준하세요.",
  );
}
async function connect() {
  state.ready = false;
  $("retryButton").hidden = true;
  message("물리 엔진을 준비하고 있습니다…");
  syncControls();
  try {
    const health = await client.health();
    if (health.profileId !== profile.id)
      throw new Error("게임과 물리 서버의 버전이 다릅니다. 새로고침해 주세요.");
    state.ready = true;
    showAimStatus();
  } catch (error) {
    message(error.message, "error");
    $("retryButton").hidden = false;
  }
  syncControls();
}
function snapshot() {
  return balls.map((ball) => ({
    id: ball.id,
    position: ball.position.toArray(),
    rotation: ball.body.quaternion.toArray(),
  }));
}
function restore(data) {
  for (const saved of data) {
    const ball = ballLookup.get(saved.id);
    ball.position.fromArray(saved.position);
    ball.mesh.position.copy(ball.position);
    ball.body.quaternion.fromArray(saved.rotation);
    ball.velocity.set(0, 0, 0);
    ball.angularVelocity.set(0, 0, 0);
  }
}
function reset() {
  state.token++;
  controller?.abort();
  controller = null;
  player.stop();
  state.phase = "aim";
  state.shot = null;
  state.standing = false;
  state.spaceView = false;
  state.tip = { x: 0, y: 0 };
  state.yaw = initialYaw;
  state.viewYaw = initialYaw;
  history = [];
  for (const ball of balls) {
    ball.position.copy(ball.home);
    ball.mesh.position.copy(ball.position);
    ball.body.quaternion.identity();
    ball.velocity.set(0, 0, 0);
    ball.angularVelocity.set(0, 0, 0);
  }
  if (state.ready) showAimStatus();
  syncTip();
}
async function strike(pull = 0.42) {
  if (!state.ready || busy() || state.standing || state.spaceView) return;
  const shotGeometry = geometry();
  if (shotGeometry.blocked) {
    showAimStatus();
    return;
  }
  const direction = forward(),
    token = ++state.token,
    before = snapshot();
  state.pull = clamp(pull, 0.02, 1);
  state.phase = "calculating";
  state.shot = {
    geometry: shotGeometry,
    direction,
    origin: cueBall.position.clone(),
    pull: 0.035 + state.pull * 0.28,
    request: null,
    trajectory: null,
  };
  const request = buildShotRequest({
    cueDirection: direction,
    power: speedFromPull(state.pull, profile),
    tipOffset: state.tip,
    elevation: shotGeometry.elevation,
    balls,
    table: profile.table,
    profileId: profile.id,
  });
  state.shot.request = request;
  controller = new AbortController();
  message("타구를 준비하고 있습니다…");
  syncControls();
  try {
    const trajectory = await client.simulateShot(request, {
      signal: controller.signal,
    });
    if (token !== state.token) return;
    // Prepare all playback data before the cue touches the ball.
    player.prepare(trajectory);
    state.shot.trajectory = trajectory;
    history.push(before);
    state.stroke = 0;
    state.hit = false;
    state.phase = "stroke";
    state.shot.duration = clamp(
      0.28 / Math.sqrt(request.cue.speed),
      0.12,
      0.35,
    );
    message("");
  } catch (error) {
    if (token !== state.token) return;
    state.phase = "aim";
    state.shot = null;
    message(error.message, "error");
  } finally {
    if (token === state.token) {
      controller = null;
      syncControls();
    }
  }
}
function finishShot() {
  state.phase = "aim";
  state.shot = null;
  state.hit = false;
  state.standing = false;
  state.spaceView = false;
  for (const ball of balls) {
    ball.velocity.set(0, 0, 0);
    ball.angularVelocity.set(0, 0, 0);
  }
  showAimStatus();
  syncControls();
}
function cancelPull() {
  if (state.phase === "pull") {
    state.phase = "aim";
    syncControls();
  }
}
$("resetButton").addEventListener("click", reset);
$("undoButton").addEventListener("click", () => {
  if (!busy() && history.length) {
    restore(history.pop());
    showAimStatus();
    syncControls();
  }
});
$("retryButton").addEventListener("click", connect);
$("centerTip").addEventListener("click", () => {
  state.tip = { x: 0, y: 0 };
  syncTip();
});
$("viewButton").addEventListener("click", () => {
  cancelPull();
  state.standing = !state.standing;
  state.viewYaw = state.yaw;
  syncControls();
});
function help(open) {
  $("help").hidden = !open;
  $("helpButton").setAttribute("aria-expanded", String(open));
}
$("helpButton").addEventListener("click", () => help($("help").hidden));
$("closeHelp").addEventListener("click", () => help(false));
let aimPointer = null;
canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || busy() || state.phase === "pull") return;
  aimPointer = {
    id: event.pointerId,
    x: event.clientX,
    yaw: state.standing || state.spaceView ? state.viewYaw : state.yaw,
  };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (aimPointer?.id !== event.pointerId) return;
  const yaw = aimPointer.yaw - (event.clientX - aimPointer.x) * 0.0035;
  if (state.standing || state.spaceView) state.viewYaw = yaw;
  else state.yaw = yaw;
  if (state.ready && !state.error) showAimStatus();
  syncControls();
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  canvas.addEventListener(type, (event) => {
    if (aimPointer?.id === event.pointerId) aimPointer = null;
  });
let tipPointer = null;
function tipFromEvent(event) {
  const rect = spinPad.getBoundingClientRect();
  state.tip = constrainTip(
    (event.clientX - rect.left - rect.width / 2) / (rect.width / 2),
    -(event.clientY - rect.top - rect.height / 2) / (rect.height / 2),
    profile.cue.maxTipOffset,
  );
  syncTip();
}
spinPad.addEventListener("pointerdown", (event) => {
  if (busy()) return;
  tipPointer = event.pointerId;
  spinPad.setPointerCapture(event.pointerId);
  tipFromEvent(event);
});
spinPad.addEventListener("pointermove", (event) => {
  if (tipPointer === event.pointerId) tipFromEvent(event);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  spinPad.addEventListener(type, () => (tipPointer = null));
spinPad.addEventListener("keydown", (event) => {
  if (busy()) return;
  const deltas = {
    ArrowLeft: [-0.025, 0],
    ArrowRight: [0.025, 0],
    ArrowUp: [0, 0.025],
    ArrowDown: [0, -0.025],
  };
  if (event.key === "Home") {
    event.preventDefault();
    state.tip = { x: 0, y: 0 };
    syncTip();
  }
  if (deltas[event.key]) {
    event.preventDefault();
    const [x, y] = deltas[event.key];
    state.tip = constrainTip(
      state.tip.x + x,
      state.tip.y + y,
      profile.cue.maxTipOffset,
    );
    syncTip();
  }
});
let pullPointer = null;
shoot.addEventListener("pointerdown", (event) => {
  if (shoot.disabled || event.button !== 0) return;
  pullPointer = { id: event.pointerId, x: event.clientX, cancel: false };
  state.phase = "pull";
  state.pull = 0.42;
  shoot.setPointerCapture(event.pointerId);
  syncControls();
});
shoot.addEventListener("pointermove", (event) => {
  if (pullPointer?.id !== event.pointerId) return;
  const delta = pullPointer.x - event.clientX;
  pullPointer.cancel = delta < -45;
  state.pull = delta > 8 ? clamp(delta / 150, 0.02, 1) : 0.42;
  syncControls();
  if (pullPointer.cancel) $("shootLabel").textContent = "놓으면 취소";
});
shoot.addEventListener("pointerup", (event) => {
  if (pullPointer?.id !== event.pointerId) return;
  const cancel = pullPointer.cancel,
    pull = state.pull;
  pullPointer = null;
  state.phase = "aim";
  if (cancel) syncControls();
  else void strike(pull);
});
for (const type of ["pointercancel", "lostpointercapture"])
  shoot.addEventListener(type, () => {
    pullPointer = null;
    cancelPull();
  });
shoot.addEventListener("click", (event) => {
  if (event.detail === 0) void strike(0.42);
});
window.addEventListener("keydown", (event) => {
  if (event.target === spinPad) return;
  if (event.key === "Escape") {
    pullPointer = null;
    cancelPull();
    help(false);
    return;
  }
  if (event.code === "Space" && !busy()) {
    event.preventDefault();
    if (!event.repeat) {
      cancelPull();
      state.spaceView = true;
      state.viewYaw = state.yaw;
      syncControls();
    }
    return;
  }
  if (
    event.key === "Enter" &&
    (event.target === canvas || event.target === document.body)
  ) {
    event.preventDefault();
    void strike(0.42);
    return;
  }
  if (
    (event.key === "ArrowLeft" || event.key === "ArrowRight") &&
    !busy() &&
    state.phase !== "pull"
  ) {
    event.preventDefault();
    state.yaw +=
      (event.key === "ArrowLeft" ? 1 : -1) *
      (event.shiftKey ? 0.00025 : 0.0015);
    if (state.ready && !state.error) showAimStatus();
    syncControls();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    state.spaceView = false;
    syncControls();
  }
});
window.addEventListener("blur", () => {
  aimPointer = null;
  pullPointer = null;
  cancelPull();
  state.spaceView = false;
  syncControls();
});
document.addEventListener("visibilitychange", () => {
  lastTime = performance.now();
});
function updateCue(dt) {
  let geom = geometry(),
    direction = forward(),
    pull = 0.025 + (state.phase === "pull" ? state.pull * 0.28 : 0);
  if (state.shot) {
    geom = state.shot.geometry;
    direction = state.shot.direction;
    pull = state.shot.pull;
  }
  if (state.phase === "stroke") {
    const shot = state.shot;
    state.stroke = Math.min(1, state.stroke + dt / shot.duration);
    const travel = state.stroke ** 2 * (shot.pull + 0.075);
    pull = shot.pull - travel;
    if (!state.hit && pull <= 0) {
      state.hit = true;
      // play() applies the first frame at cue contact, never during server wait.
      player.start();
    }
    if (state.stroke >= 1) state.phase = "playing";
  }
  const theta = (geom.elevation * Math.PI) / 180;
  const axis = new THREE.Vector3(
    direction.x * Math.cos(theta),
    -Math.sin(theta),
    direction.z * Math.cos(theta),
  );
  cue.position
    .set(geom.contact.x, geom.contact.y, geom.contact.z)
    .addScaledVector(axis, -pull);
  cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  cue.visible =
    !(state.standing || state.spaceView) && state.phase !== "playing";
}
function updateCamera(dt) {
  const standing = state.standing || state.spaceView;
  const origin = state.shot?.origin ?? cueBall.position;
  const yaw = standing
    ? state.viewYaw
    : state.shot
      ? Math.atan2(state.shot.direction.x, state.shot.direction.z)
      : state.yaw;
  const dir = { x: Math.sin(yaw), z: Math.cos(yaw) },
    back = { x: -dir.x, z: -dir.z };
  const edge = distanceToRail(origin, back, profile.table);
  const distance = standing
    ? edge + 0.5
    : Math.max(profile.camera.aimBackDistance, edge - 0.38);
  const height = standing
    ? profile.camera.standingEyeHeight - profile.table.height
    : profile.camera.aimEyeAboveCloth;
  cameraTarget.set(
    origin.x - dir.x * distance,
    height,
    origin.z - dir.z * distance,
  );
  const focus = new THREE.Vector3(
    origin.x + dir.x * (standing ? 0.25 : 0.72),
    profile.ball.radius,
    origin.z + dir.z * (standing ? 0.25 : 0.72),
  );
  const mix = cameraInitialized && !reducedMotion ? 1 - Math.exp(-dt * 9) : 1;
  camera.position.lerp(cameraTarget, mix);
  lookTarget.lerp(focus, mix);
  camera.lookAt(lookTarget);
  cameraInitialized = true;
}
function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  // Keep the same vertical FOV, preventing a wide-angle distortion on mobile.
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}
window.addEventListener("resize", resize);
resize();
syncTip();
void connect();
renderer.setAnimationLoop(() => {
  const now = performance.now(),
    dt = Math.max(0, (now - lastTime) / 1000);
  lastTime = now;
  if (document.hidden) return;
  // Use elapsed wall time. A slow frame must not slow the physical trajectory.
  player.update(dt);
  updateCue(Math.min(dt, 0.1));
  updateCamera(Math.min(dt, 0.1));
  renderer.render(scene, camera);
});
