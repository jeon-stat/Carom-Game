import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js";
import { buildShotRequest } from "./shotRequestBuilder.js";
import { PooltoolPhysicsClient } from "./pooltoolPhysicsClient.js";
import { TrajectoryPlayer } from "./trajectoryPlayer.js";

const canvas = document.getElementById("scene");
const statusText = document.getElementById("statusText");
const resetButton = document.getElementById("resetButton");
const controlsDrawer = document.getElementById("controlsDrawer");
const controlsToggle = document.getElementById("controlsToggle");
const controlsHandle = controlsDrawer.querySelector(".controls-handle");
const viewToggle = document.getElementById("viewToggle");
const zoomOutButton = document.getElementById("zoomOutButton");
const zoomInButton = document.getElementById("zoomInButton");
const shootButton = document.getElementById("shootButton");
const powerSlider = document.getElementById("powerSlider");
const powerValue = document.getElementById("powerValue");
const aimPad = document.getElementById("aimPad");
const aimThumb = document.getElementById("aimThumb");
const spinPad = document.getElementById("spinPad");
const spinThumb = document.getElementById("spinThumb");
const spinXValue = document.getElementById("spinXValue");
const spinYValue = document.getElementById("spinYValue");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x09131a, 9, 22);

const cameraRig = new THREE.Group();
scene.add(cameraRig);

const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
cameraRig.add(camera);

const ambientLight = new THREE.HemisphereLight(0xa7d7ff, 0x1a120d, 1.2);
scene.add(ambientLight);

const spot = new THREE.SpotLight(0xfff4de, 2.3, 30, Math.PI / 5, 0.35, 1);
spot.position.set(0, 6.5, 2.4);
spot.castShadow = true;
spot.shadow.mapSize.set(2048, 2048);
spot.shadow.bias = -0.0002;
scene.add(spot);
scene.add(spot.target);
spot.target.position.set(0, 0, 0);

const directional = new THREE.DirectionalLight(0xffffff, 1.2);
directional.position.set(-4, 8, 5);
directional.castShadow = true;
directional.shadow.mapSize.set(2048, 2048);
directional.shadow.bias = -0.00015;
scene.add(directional);
scene.add(directional.target);
directional.target.position.set(0, 0, 0);

const room = new THREE.Mesh(
  new THREE.BoxGeometry(26, 12, 26),
  new THREE.MeshStandardMaterial({
    color: 0x0b1217,
    side: THREE.BackSide,
    roughness: 1
  })
);
room.position.y = 5;
scene.add(room);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 64),
  new THREE.MeshStandardMaterial({
    color: 0x0d171d,
    roughness: 1
  })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.82;
floor.receiveShadow = true;
scene.add(floor);

const table = {
  playWidth: 2.36,
  playHeight: 1.12,
  cushionHeight: 0.052,
  clothY: 0,
  railOuter: 0.12,
  railInner: 0.095,
  railTop: 0.032,
  frameHeight: 0.17
};

const worldGroup = new THREE.Group();
scene.add(worldGroup);

const woodMaterial = new THREE.MeshStandardMaterial({
  color: 0x41261c,
  roughness: 0.62,
  metalness: 0.05
});

const clothMaterial = new THREE.MeshStandardMaterial({
  color: 0x1567d2,
  roughness: 0.95,
  metalness: 0.02,
  side: THREE.DoubleSide
});

const cushionMaterial = new THREE.MeshStandardMaterial({
  color: 0x1679ee,
  roughness: 0.82,
  metalness: 0.03
});

const pointMaterial = new THREE.MeshStandardMaterial({
  color: 0xf5f5f2,
  roughness: 0.18,
  metalness: 0.2
});

buildTable();

const cueGroup = new THREE.Group();
scene.add(cueGroup);

const cueStick = new THREE.Mesh(
  new THREE.CylinderGeometry(0.0052, 0.012, 1.12, 18, 1, false),
  new THREE.MeshStandardMaterial({
    color: 0xc9ab74,
    roughness: 0.54
  })
);
cueStick.rotation.z = Math.PI / 2;
cueStick.position.set(-7.4, 0, 0);
cueStick.castShadow = true;
cueGroup.add(cueStick);

const cueTip = new THREE.Mesh(
  new THREE.CylinderGeometry(0.0058, 0.0068, 0.03, 16),
  new THREE.MeshStandardMaterial({ color: 0xe7f2ff, roughness: 0.4 })
);
cueTip.rotation.z = Math.PI / 2;
cueTip.position.set(0.02, 0, 0);
cueGroup.add(cueTip);

const cueMarker = new THREE.Mesh(
  new THREE.RingGeometry(0.013, 0.019, 40),
  new THREE.MeshBasicMaterial({ color: 0xff4c43, side: THREE.DoubleSide, transparent: true, opacity: 0.98 })
);
cueMarker.visible = true;
scene.add(cueMarker);

const cueHeadGap = 0.16;
const cuePullbackDistance = 0.48;
const cueStrikeDuration = 0.16;
const cueStrikeHitTime = 0.9;
const cueTipOffsetLimit = 0.3;
const cueStickStretch = 5.2;
const cueCameraBackDistance = 2.35;
const cueCameraHeight = 0.64;
const cueCameraSideOffset = 0;
const cueCameraLookAhead = 0.95;
const cueDistanceMin = 1.25;
const cueDistanceMax = 3.6;
const eyeDistanceMin = 1.85;
const eyeDistanceMax = 6.25;
const eyeDistanceStep = 0.24;
const ballRadius = 0.03275;
const ballMass = 0.17;

const ballLookup = new Map();
const balls = [];
const pooltoolClient = new PooltoolPhysicsClient();
let activeShotRequest = null;
let activeShotController = null;
let activeShotToken = 0;
let requestAnimationFrameId = 0;
const trajectoryPlayer = new TrajectoryPlayer(ballLookup, {
  onComplete: handleTrajectoryComplete
});

window.pooltoolClient = pooltoolClient;
window.trajectoryPlayer = trajectoryPlayer;
window.billiardsBalls = balls;

const state = {
  yaw: 1.05,
  pitch: 0.1,
  eyeYaw: 1.05,
  eyePitch: 0.35,
  eyeDistance: 3.6,
  cueCameraDistance: cueCameraBackDistance,
  cueLift: 0.08,
  cuePull: 0.21,
  power: Number(powerSlider.value),
  spin: new THREE.Vector2(0, 0),
  viewMode: "cue",
  shotInFlight: false,
  cueStrikeActive: false,
  cueStrikeProgress: 1,
  cueStrikeHit: false,
  cameraFrozen: false,
  cameraFreezeOrigin: new THREE.Vector3(),
  aimDirection: new THREE.Vector3(0, 0, 1),
  pendingTrajectory: null,
  pendingShotToken: 0,
  aimPadPointerId: null,
  spinPadPointerId: null,
  canvasGestureStartX: 0,
  canvasGestureStartY: 0,
  canvasGestureStartTime: 0,
  canvasGestureStartYaw: 0,
  canvasGestureStartPitch: 0,
  canvasGestureStartEyeYaw: 0,
  canvasGestureStartEyePitch: 0,
  canvasGestureMoved: false
};

powerValue.textContent = `${state.power.toFixed(2)} m/s`;
window.__gameState = state;

const tmpVec2 = new THREE.Vector2();

const ballDefs = [
  {
    name: "white",
    color: 0xf6f2de,
    stripeColor: 0xd43834,
    stripeHighlight: 0xffb2a3,
    stripeTilt: -0.22,
    position: new THREE.Vector3(-0.58, ballRadius, 0),
    isCueBall: true
  },
  {
    name: "red",
    color: 0xb32026,
    stripeColor: 0xf8efe2,
    stripeHighlight: 0xffffff,
    stripeTilt: 0.12,
    position: new THREE.Vector3(0.5, ballRadius, 0),
    isCueBall: false
  }
];

for (const def of ballDefs) {
  balls.push(createBall(def));
}

resetBalls();

setupAimPad();
setupSpinPad();
setupCanvasGestures();

powerSlider.addEventListener("input", () => {
  state.power = Number(powerSlider.value);
  powerValue.textContent = `${state.power.toFixed(2)} m/s`;
});

resetButton.addEventListener("click", resetBalls);
viewToggle.addEventListener("click", () => {
  state.viewMode = state.viewMode === "cue" ? "eye" : "cue";
  syncViewToggle();
  syncModeControls();
});
zoomOutButton.addEventListener("click", () => adjustEyeDistance(eyeDistanceStep));
zoomInButton.addEventListener("click", () => adjustEyeDistance(-eyeDistanceStep));
shootButton.addEventListener("click", handleShootInput);
shootButton.addEventListener("pointerup", handleShootInput);
shootButton.addEventListener("touchend", handleShootInput, { passive: false });
controlsToggle.addEventListener("click", () => setControlsOpen(controlsDrawer.dataset.open !== "true"));
controlsHandle.addEventListener("click", () => setControlsOpen(controlsDrawer.dataset.open !== "true"));
canvas.addEventListener("wheel", handleCanvasWheel, { passive: false });
window.addEventListener("keydown", (event) => {
  if (event.key === "Tab") {
    event.preventDefault();
    state.viewMode = state.viewMode === "cue" ? "eye" : "cue";
    syncViewToggle();
    syncModeControls();
  }
});
window.addEventListener("resize", onResize);
window.triggerShot = handleShootInput;
window.triggerReset = resetBalls;

syncViewToggle();
syncModeControls();
onResize();

let lastTime = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.03);
  lastTime = now;

  updatePhysics(dt);
  updateCueAndCamera(dt);
  renderer.render(scene, camera);
});

function buildTable() {
  const tableRoot = new THREE.Group();
  worldGroup.add(tableRoot);

  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(table.playWidth + 0.08, 0.025, table.playHeight + 0.08),
    woodMaterial
  );
  bed.position.y = -0.06;
  bed.receiveShadow = true;
  tableRoot.add(bed);

  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(table.playWidth, table.playHeight),
    clothMaterial
  );
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.y = table.clothY;
  cloth.receiveShadow = true;
  tableRoot.add(cloth);

  const bumperHeight = 0.048;
  const bumperThickness = 0.11;
  const bumperInset = 0.012;
  const longBumperGeom = new THREE.BoxGeometry(table.playWidth + bumperThickness * 0.25, bumperHeight, bumperThickness);
  const shortBumperGeom = new THREE.BoxGeometry(bumperThickness, bumperHeight, table.playHeight + bumperThickness * 0.25);

  const northBumper = new THREE.Mesh(longBumperGeom, cushionMaterial);
  northBumper.position.set(0, bumperHeight / 2, -table.playHeight / 2 - bumperThickness / 2 + bumperInset);
  northBumper.castShadow = true;
  northBumper.receiveShadow = true;
  tableRoot.add(northBumper);

  const southBumper = northBumper.clone();
  southBumper.position.z *= -1;
  tableRoot.add(southBumper);

  const eastBumper = new THREE.Mesh(shortBumperGeom, cushionMaterial);
  eastBumper.position.set(table.playWidth / 2 + bumperThickness / 2 - bumperInset, bumperHeight / 2, 0);
  eastBumper.castShadow = true;
  eastBumper.receiveShadow = true;
  tableRoot.add(eastBumper);

  const westBumper = eastBumper.clone();
  westBumper.position.x *= -1;
  tableRoot.add(westBumper);

  const pointGeometry = new THREE.CylinderGeometry(0.008, 0.008, 0.004, 20);
  const pointOffsetsX = [-1.08, -0.54, 0, 0.54, 1.08];
  const pointOffsetsZ = [-0.52, 0, 0.52];

  for (const x of pointOffsetsX) {
    for (const side of [-1, 1]) {
      if (x === 0 && side === 1) {
        continue;
      }
      const point = new THREE.Mesh(pointGeometry, pointMaterial);
      point.rotation.x = Math.PI / 2;
      point.position.set(
        THREE.MathUtils.clamp(x, -1.18, 1.18),
        table.cushionHeight + 0.025,
        side * (table.playHeight / 2 + table.railOuter - 0.018)
      );
      worldGroup.add(point);
    }
  }

  for (const z of pointOffsetsZ) {
    for (const side of [-1, 1]) {
      const point = new THREE.Mesh(pointGeometry, pointMaterial);
      point.rotation.z = Math.PI / 2;
      point.position.set(
        side * (table.playWidth / 2 + table.railOuter - 0.018),
        table.cushionHeight + 0.025,
        THREE.MathUtils.clamp(z, -0.58, 0.58)
      );
      worldGroup.add(point);
    }
  }
}

function makeBallTexture(baseColor, stripeColor, stripeHighlight, stripeTilt = 0) {
  const size = 512;
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = size;
  textureCanvas.height = size;
  const ctx = textureCanvas.getContext("2d");

  const base = `#${baseColor.toString(16).padStart(6, "0")}`;
  const stripe = `#${stripeColor.toString(16).padStart(6, "0")}`;
  const highlight = `#${stripeHighlight.toString(16).padStart(6, "0")}`;

  const gradient = ctx.createRadialGradient(size * 0.32, size * 0.26, size * 0.08, size * 0.5, size * 0.5, size * 0.5);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.18, base);
  gradient.addColorStop(0.75, base);
  gradient.addColorStop(1, "#000000");

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.5 - 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.5 - 2, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(size / 2, size / 2);
  ctx.rotate(stripeTilt);
  ctx.translate(-size / 2, -size / 2);

  const drawHelixRibbon = (offsetX, width, color, alpha) => {
    ctx.beginPath();
    ctx.moveTo(size * (0.2 + offsetX), size * 0.05);
    ctx.bezierCurveTo(
      size * (0.05 + offsetX), size * 0.18,
      size * (0.48 + offsetX), size * 0.38,
      size * (0.38 + offsetX), size * 0.52
    );
    ctx.bezierCurveTo(
      size * (0.29 + offsetX), size * 0.66,
      size * (0.74 + offsetX), size * 0.82,
      size * (0.58 + offsetX), size * 0.96
    );
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  drawHelixRibbon(0, size * 0.18, stripe, 0.96);
  drawHelixRibbon(0.018, size * 0.07, highlight, 0.92);
  drawHelixRibbon(-0.05, size * 0.085, "rgba(255,255,255,0.2)", 0.42);

  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const sheen = ctx.createRadialGradient(size * 0.36, size * 0.26, size * 0.02, size * 0.32, size * 0.22, size * 0.22);
  sheen.addColorStop(0, "rgba(255,255,255,0.95)");
  sheen.addColorStop(0.35, "rgba(255,255,255,0.28)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.arc(size * 0.33, size * 0.24, size * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function setControlsOpen(open) {
  controlsDrawer.dataset.open = open ? "true" : "false";
  controlsToggle.textContent = open ? "Close" : "Controls";
}

function createBall({ name, color, stripeColor, stripeHighlight, stripeTilt, position, isCueBall = false }) {
  const group = new THREE.Group();
  const map = makeBallTexture(color, stripeColor, stripeHighlight, stripeTilt);
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(ballRadius, 48, 48),
    new THREE.MeshStandardMaterial({
      color,
      map,
      emissive: new THREE.Color(color).multiplyScalar(0.06),
      emissiveIntensity: 1,
      roughness: 0.14,
      metalness: 0.02
    })
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const marker = new THREE.Mesh(
    new THREE.CircleGeometry(ballRadius * 0.12, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  marker.position.set(ballRadius * 0.72, ballRadius * 0.12, 0);
  marker.lookAt(marker.position.clone().add(new THREE.Vector3(1, 0, 0)));
  body.add(marker);

  group.position.copy(position);
  scene.add(group);

  const ball = {
    id: name,
    ballId: name,
    name,
    mesh: group,
    body,
    marker,
    radius: ballRadius,
    mass: ballMass,
    homePosition: position.clone(),
    position: position.clone(),
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    isCueBall,
    isPocketed: false,
    visible: true,
    syncTransform() {
      this.mesh.position.copy(this.position);
      this.mesh.visible = !this.isPocketed && this.visible;
    }
  };

  ball.syncTransform();
  ballLookup.set(ball.id, ball);
  return ball;
}

function resetBalls() {
  cancelActiveShot();
  trajectoryPlayer.stop();
  state.shotInFlight = false;
  state.cueStrikeActive = false;
  state.cueStrikeProgress = 1;
  state.cueStrikeHit = false;
  state.cameraFrozen = false;
  state.pendingTrajectory = null;
  state.pendingShotToken = 0;
  state.cuePull = 0.21;
  state.spin.set(0, 0);
  state.viewMode = "cue";
  state.yaw = 1.05;
  state.pitch = 0.02;
  state.eyeYaw = 1.05;
  state.eyePitch = 0.35;
  state.eyeDistance = 3.6;
  state.cueCameraDistance = cueCameraBackDistance;
  syncViewToggle();
  syncModeControls();
  syncSpinThumb();
  for (const ball of balls) {
    ball.position.copy(ball.homePosition);
    ball.velocity.set(0, 0, 0);
    ball.angularVelocity.set(0, 0, 0);
    ball.isPocketed = false;
    ball.visible = true;
    ball.mesh.visible = true;
    ball.syncTransform();
    ball.body.rotation.set(0, 0, 0);
  }
  statusText.textContent = "Ready to shoot.";
}

function syncViewToggle() {
  viewToggle.textContent = state.viewMode === "cue" ? "CUE" : "EYE";
}

function syncModeControls() {
  const eyeMode = state.viewMode === "eye";
  const shotEnabled = state.viewMode === "cue" && !isShotBusy();

  shootButton.disabled = !shotEnabled;
  shootButton.classList.toggle("is-disabled", !shotEnabled);
  shootButton.setAttribute("aria-disabled", String(!shotEnabled));

  zoomOutButton.disabled = !eyeMode;
  zoomOutButton.classList.toggle("is-disabled", !eyeMode);
  zoomOutButton.setAttribute("aria-disabled", String(!eyeMode));

  zoomInButton.disabled = !eyeMode;
  zoomInButton.classList.toggle("is-disabled", !eyeMode);
  zoomInButton.setAttribute("aria-disabled", String(!eyeMode));
}

function adjustEyeDistance(delta) {
  if (state.viewMode !== "eye") {
    return;
  }

  state.eyeDistance = THREE.MathUtils.clamp(state.eyeDistance + delta, eyeDistanceMin, eyeDistanceMax);
}

function adjustCueDistance(delta) {
  if (state.viewMode !== "cue") {
    return;
  }

  state.cueCameraDistance = THREE.MathUtils.clamp(state.cueCameraDistance + delta, cueDistanceMin, cueDistanceMax);
}

function handleCanvasWheel(event) {
  if (state.viewMode !== "eye") {
    return;
  }

  event.preventDefault();
  const direction = Math.sign(event.deltaY);
  if (direction === 0) {
    return;
  }

  adjustEyeDistance(direction > 0 ? eyeDistanceStep : -eyeDistanceStep);
}

function setupAimPad() {
  aimPad.addEventListener("pointerdown", (event) => {
    state.aimPadPointerId = event.pointerId;
    aimPad.setPointerCapture(event.pointerId);
    updateAimFromPointer(event);
  });

  aimPad.addEventListener("pointermove", (event) => {
    if (state.aimPadPointerId !== event.pointerId) {
      return;
    }
    updateAimFromPointer(event);
  });

  const release = (event) => {
    if (state.aimPadPointerId !== event.pointerId) {
      return;
    }
    state.aimPadPointerId = null;
    aimThumb.style.left = "50%";
    aimThumb.style.top = "50%";
  };

  aimPad.addEventListener("pointerup", release);
  aimPad.addEventListener("pointercancel", release);
}

function updateAimFromPointer(event) {
  const rect = aimPad.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  state.yaw -= x * 0.03;
  state.pitch = THREE.MathUtils.clamp(state.pitch - y * 0.012, -1.15, 0.55);
  state.cueLift = THREE.MathUtils.clamp((state.pitch + 0.05) * 0.45, 0.015, 0.26);
  aimThumb.style.left = `${THREE.MathUtils.clamp((x * 0.35 + 0.5) * 100, 15, 85)}%`;
  aimThumb.style.top = `${THREE.MathUtils.clamp((y * 0.35 + 0.5) * 100, 15, 85)}%`;
}

function setupSpinPad() {
  spinPad.addEventListener("pointerdown", (event) => {
    state.spinPadPointerId = event.pointerId;
    spinPad.setPointerCapture(event.pointerId);
    updateSpinFromPointer(event);
  });

  spinPad.addEventListener("pointermove", (event) => {
    if (state.spinPadPointerId !== event.pointerId) {
      return;
    }
    updateSpinFromPointer(event);
  });

  const release = (event) => {
    if (state.spinPadPointerId !== event.pointerId) {
      return;
    }
    state.spinPadPointerId = null;
  };

  spinPad.addEventListener("pointerup", release);
  spinPad.addEventListener("pointercancel", release);
}

function updateSpinFromPointer(event) {
  const rect = spinPad.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = (event.clientX - cx) / (rect.width * 0.36);
  const dy = (event.clientY - cy) / (rect.height * 0.36);
  tmpVec2.set(dx, dy);
  if (tmpVec2.length() > 1) {
    tmpVec2.normalize();
  }

  state.spin.set(
    THREE.MathUtils.clamp(tmpVec2.x, -1, 1),
    THREE.MathUtils.clamp(-tmpVec2.y, -1, 1)
  );
  syncSpinThumb();
}

function syncSpinThumb() {
  spinThumb.style.left = `${50 + state.spin.x * 28}%`;
  spinThumb.style.top = `${50 - state.spin.y * 28}%`;
  spinXValue.textContent = state.spin.x.toFixed(2);
  spinYValue.textContent = state.spin.y.toFixed(2);
}

function shootCueBall() {
  if (state.viewMode !== "cue" || isShotBusy()) {
    return;
  }

  state.cameraFrozen = true;
  state.cameraFreezeOrigin.copy((ballLookup.get("white") ?? balls[0]).position);
  state.cueStrikeActive = true;
  state.cueStrikeProgress = 0;
  state.cueStrikeHit = false;
  state.shotInFlight = true;
  state.pendingTrajectory = null;
  state.pendingShotToken = ++activeShotToken;
  statusText.textContent = "Sending shot to pooltool...";
}

function handleShootInput(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }

  shootCueBall();
}

function isShotBusy() {
  return state.shotInFlight || state.cueStrikeActive || trajectoryPlayer.isPlaying || Boolean(state.pendingTrajectory);
}

function cancelActiveShot() {
  if (activeShotController) {
    activeShotController.abort();
    activeShotController = null;
  }

  activeShotRequest = null;
}

function buildCurrentShotRequest() {
  const whiteBall = ballLookup.get("white") ?? balls[0];
  const requestBalls = balls.map((ball) => ({
    ballId: ball.id,
    position: {
      x: ball.position.x,
      y: ball.position.y,
      z: ball.position.z
    },
    velocity: {
      x: 0,
      y: 0,
      z: 0
    },
    angularVelocity: {
      x: 0,
      y: 0,
      z: 0
    },
    radius: ball.radius,
    mass: ball.mass,
    isCueBall: ball.isCueBall
  }));

  return buildShotRequest({
    cueBallId: whiteBall?.id ?? "white",
    cueDirection: state.aimDirection,
    power: THREE.MathUtils.clamp(state.power, 0.25, 6),
    tipOffset: state.spin,
    elevation: getCueElevationDegrees(),
    balls: requestBalls,
    table: {
      tableType: "billiard",
      length: table.playWidth,
      width: table.playHeight,
      height: 0.708,
      pocketRadius: 0
    },
    sampleDeltaTime: 0.01,
    maxSimulationTime: 12,
    gameType: "four-ball",
    pocketless: true
  });
}

function getCueElevationDegrees() {
  const elevationRadians = state.cueLift * 0.9;
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(elevationRadians), 0, 18);
}

async function strikeCueBall() {
  if (state.viewMode !== "cue" || !state.shotInFlight) {
    return;
  }

  const shotToken = state.pendingShotToken;
  const request = buildCurrentShotRequest();
  activeShotRequest = request;
  const controller = new AbortController();
  activeShotController = controller;

  try {
    const response = await pooltoolClient.simulateShot(request, { signal: controller.signal });
    if (state.pendingShotToken !== shotToken) {
      return;
    }

    state.pendingTrajectory = response;
    tryStartTrajectoryPlayback();
  } catch (error) {
    if (controller.signal.aborted) {
      return;
    }

    console.error("pooltool shot failed:", error);
    statusText.textContent = error instanceof Error ? error.message : "Pooltool simulation failed.";
    state.shotInFlight = false;
    state.cueStrikeActive = false;
    state.cueStrikeHit = false;
    state.cameraFrozen = false;
    state.pendingTrajectory = null;
    syncModeControls();
  } finally {
    if (activeShotController === controller) {
      activeShotController = null;
    }
  }
}

function tryStartTrajectoryPlayback() {
  if (!state.pendingTrajectory || !state.cueStrikeHit || trajectoryPlayer.isPlaying) {
    return;
  }

  const trajectory = state.pendingTrajectory;
  state.pendingTrajectory = null;
  statusText.textContent = "Replaying pooltool trajectory...";
  trajectoryPlayer.play(trajectory, {
    onComplete: () => handleTrajectoryComplete(trajectory)
  });
}

function handleTrajectoryComplete(trajectory) {
  applyFinalBalls(trajectory?.finalBalls ?? []);
  state.shotInFlight = false;
  state.cueStrikeActive = false;
  state.cueStrikeHit = false;
  state.cameraFrozen = false;
  state.pendingTrajectory = null;
  state.pendingShotToken = 0;
  activeShotRequest = null;
  statusText.textContent = "Ready to shoot.";
  syncModeControls();
}

function applyFinalBalls(finalBalls) {
  const finalMap = new Map((finalBalls ?? []).map((ball) => [ball.id, ball]));
  for (const ball of balls) {
    const finalBall = finalMap.get(ball.id);
    if (finalBall) {
      ball.position.set(finalBall.x, ball.radius, finalBall.z);
      ball.mesh.position.copy(ball.position);
      ball.mesh.visible = true;
    }

    ball.velocity.set(0, 0, 0);
    ball.angularVelocity.set(0, 0, 0);
    ball.syncTransform();
  }
}

function setupCanvasGestures() {
  const activePointers = new Map();
  let primaryPointerId = null;
  let pinchStartDistance = 0;
  let pinchStartEyeDistance = state.eyeDistance;
  let pinchStartCueDistance = state.cueCameraDistance;

  const getPinchDistance = () => {
    const pointers = [...activePointers.values()];
    if (pointers.length < 2) {
      return 0;
    }

    return Math.hypot(
      pointers[0].x - pointers[1].x,
      pointers[0].y - pointers[1].y
    );
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    activePointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY
    });

    if (primaryPointerId === null) {
      primaryPointerId = event.pointerId;
      state.canvasGestureStartX = event.clientX;
      state.canvasGestureStartY = event.clientY;
      state.canvasGestureStartTime = performance.now();
      state.canvasGestureStartYaw = state.yaw;
      state.canvasGestureStartPitch = state.pitch;
      state.canvasGestureStartEyeYaw = state.eyeYaw;
      state.canvasGestureStartEyePitch = state.eyePitch;
      state.canvasGestureMoved = false;
    }

    if (activePointers.size === 2) {
      pinchStartDistance = getPinchDistance();
      pinchStartEyeDistance = state.eyeDistance;
      pinchStartCueDistance = state.cueCameraDistance;
    }

    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    const pointer = activePointers.get(event.pointerId);
    if (!pointer) {
      return;
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (activePointers.size >= 2) {
      const pinchDistance = getPinchDistance();
      if (pinchStartDistance <= 0 || pinchDistance <= 0) {
        return;
      }

      const zoomRatio = pinchStartDistance / pinchDistance;
      if (state.viewMode === "cue") {
        state.cueCameraDistance = THREE.MathUtils.clamp(
          pinchStartCueDistance * zoomRatio,
          cueDistanceMin,
          cueDistanceMax
        );
      } else {
        state.eyeDistance = THREE.MathUtils.clamp(
          pinchStartEyeDistance * zoomRatio,
          eyeDistanceMin,
          eyeDistanceMax
        );
      }

      state.canvasGestureMoved = true;
      return;
    }

    if (event.pointerId !== primaryPointerId) {
      return;
    }

    const dx = event.clientX - state.canvasGestureStartX;
    const dy = event.clientY - state.canvasGestureStartY;
    if (!state.canvasGestureMoved && Math.hypot(dx, dy) > 6) {
      state.canvasGestureMoved = true;
    }

    if (state.viewMode === "cue") {
      state.yaw = state.canvasGestureStartYaw - dx * 0.0052;
      state.pitch = THREE.MathUtils.clamp(state.canvasGestureStartPitch + dy * 0.0036, -1.15, 0.65);
      state.cueLift = THREE.MathUtils.clamp((state.pitch + 0.05) * 0.45, 0.015, 0.26);
      return;
    }

    state.eyeYaw = state.canvasGestureStartEyeYaw - dx * 0.0052;
    state.eyePitch = THREE.MathUtils.clamp(state.canvasGestureStartEyePitch + dy * 0.0036, -0.1, 1.05);
  });

  const finishGesture = (event) => {
    if (!activePointers.has(event.pointerId)) {
      return;
    }
    const wasPrimary = event.pointerId === primaryPointerId;
    activePointers.delete(event.pointerId);
    if (wasPrimary) {
      primaryPointerId = null;
      state.canvasGestureMoved = false;
    }

    if (activePointers.size < 2) {
      pinchStartDistance = 0;
      pinchStartEyeDistance = state.eyeDistance;
      pinchStartCueDistance = state.cueCameraDistance;
    }

    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  };

  canvas.addEventListener("pointerup", finishGesture);
  canvas.addEventListener("pointercancel", finishGesture);
}

function updateCueAndCamera(dt) {
  const cueBall = ballLookup.get("white") ?? balls[0];
  const up = new THREE.Vector3(0, 1, 0);
  const cameraOrigin = state.cameraFrozen ? state.cameraFreezeOrigin : cueBall.position;
  const cueTipOffset = getCueTipOffset();

  let cameraEye;
  let cameraFocus;
  let shotForward;
  let cueVisible = true;
  let cueTipPoint = cueBall.position.clone();
  let contactPoint = cueBall.position.clone();

  if (state.viewMode === "cue") {
    const baseForward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw)).normalize();
    const baseRight = new THREE.Vector3(baseForward.z, 0, -baseForward.x).normalize();

    const contactOffset = baseRight.clone().multiplyScalar(cueTipOffset.x * ballRadius)
      .add(up.clone().multiplyScalar(cueTipOffset.y * ballRadius));

    contactPoint = cueBall.position.clone()
      .add(baseForward.clone().multiplyScalar(-ballRadius - cueHeadGap))
      .add(contactOffset);

    cueTipPoint = contactPoint.clone();
    if (state.cueStrikeActive) {
      state.cueStrikeProgress = Math.min(state.cueStrikeProgress + dt / cueStrikeDuration, 1);
      const eased = 1 - Math.pow(1 - state.cueStrikeProgress, 3);
      const pullback = THREE.MathUtils.lerp(cuePullbackDistance, 0, eased);
      cueTipPoint = contactPoint.clone().add(baseForward.clone().multiplyScalar(-pullback));

      if (!state.cueStrikeHit && state.cueStrikeProgress >= cueStrikeHitTime) {
        state.cueStrikeHit = true;
        statusText.textContent = "Waiting for pooltool...";
        void strikeCueBall();
        tryStartTrajectoryPlayback();
      }

      if (state.cueStrikeProgress >= 1) {
        state.cueStrikeActive = false;
      }
    }

    const cueCameraLift = THREE.MathUtils.clamp(cueCameraHeight + state.pitch * 0.82, 0.045, 0.72);
    cameraEye = cameraOrigin.clone()
      .add(baseForward.clone().multiplyScalar(-state.cueCameraDistance))
      .add(up.clone().multiplyScalar(cueCameraLift))
      .add(baseRight.clone().multiplyScalar(cueCameraSideOffset));
    cameraFocus = cueBall.position.clone()
      .add(up.clone().multiplyScalar(0.03))
      .add(baseForward.clone().multiplyScalar(cueCameraLookAhead));
    shotForward = baseForward.clone();

    cueVisible = !state.cueStrikeActive && !areBallsMoving();
    cueMarker.visible = cueVisible;
    cueMarker.position.copy(contactPoint);
    cueMarker.lookAt(cueBall.position);

    const cueToCamera = cameraEye.clone().sub(cueTipPoint).normalize();
    cueGroup.scale.set(cueStickStretch, 1, 1);
    cueGroup.position.copy(cueTipPoint.clone().add(cueToCamera.multiplyScalar(1.15)));
    cueGroup.rotation.set(0, Math.atan2(shotForward.x, shotForward.z) + Math.PI / 2, state.cueLift * 0.9);
    cueGroup.visible = !state.cueStrikeActive && !areBallsMoving();
  } else {
    const orbitX = Math.sin(state.eyeYaw) * Math.cos(state.eyePitch);
    const orbitY = Math.sin(state.eyePitch);
    const orbitZ = Math.cos(state.eyeYaw) * Math.cos(state.eyePitch);
    const orbitDir = new THREE.Vector3(orbitX, orbitY, orbitZ).normalize();
    cameraEye = cueBall.position.clone().add(orbitDir.multiplyScalar(state.eyeDistance));
    cameraFocus = cueBall.position.clone();
    shotForward = cameraFocus.clone().sub(cameraEye);
    shotForward.y = 0;
    if (shotForward.lengthSq() < 1e-6) {
      shotForward.set(0, 0, 1);
    } else {
      shotForward.normalize();
    }
    cueVisible = false;
    cueMarker.visible = false;
    cueGroup.visible = false;
  }

  state.aimDirection.copy(shotForward);
  cameraRig.position.copy(cameraEye);
  camera.lookAt(cameraFocus);
  syncModeControls();

  if (!areBallsMoving() && !state.cueStrikeActive && !state.pendingTrajectory && !trajectoryPlayer.isPlaying) {
    if (!state.shotInFlight) {
      statusText.textContent = "Ready to shoot.";
    }
  }
}

function getCueTipOffset() {
  return new THREE.Vector2(
    THREE.MathUtils.clamp(state.spin.x, -1, 1) * cueTipOffsetLimit,
    THREE.MathUtils.clamp(state.spin.y, -1, 1) * cueTipOffsetLimit
  );
}

function updatePhysics(dt) {
  trajectoryPlayer.update(dt);
  if (state.cueStrikeHit) {
    tryStartTrajectoryPlayback();
  }
}

function areBallsMoving() {
  return state.shotInFlight || state.cueStrikeActive || trajectoryPlayer.isPlaying || Boolean(state.pendingTrajectory);
}

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
