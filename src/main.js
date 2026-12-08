import * as THREE from "../vendor/three.module.min.js";
import { tableMaterials, studioEnvironment } from "./materials.js";
import { mountGame } from "./app.js";
const $ = (id) => document.getElementById(id);
const canvas = $("scene");
const profile = await fetch(
  new URL("../assets/physics-profile.json", import.meta.url),
).then((response) => response.json());
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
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
const ambient = new THREE.HemisphereLight(0xcce1eb, 0x35302a, 0.85);
scene.add(ambient);
const light = new THREE.DirectionalLight(0xfff4df, 2.1);
light.position.set(0.3, 5, 1.3);
light.castShadow = true;
light.shadow.mapSize.set(4096, 4096);
light.shadow.camera.left = -2.2;
light.shadow.camera.right = 2.2;
light.shadow.camera.top = 1.6;
light.shadow.camera.bottom = -1.6;
light.shadow.normalBias = 0.0005;
light.shadow.bias = -0.00003;
scene.add(light);
const fill = new THREE.DirectionalLight(0x98b5ca, 0.35);
fill.position.set(-3, 2, -3);
scene.add(fill);
studioEnvironment(renderer, scene);
const materials = tableMaterials(renderer);
function box(x, y, z, material, px, py, pz) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), material);
  mesh.position.set(px, py, pz);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  world.add(mesh);
  return mesh;
}
// Rounded decorative body keeps the playing and collision surfaces unchanged.
function roundedBox(x, y, z, rad, material, px, py, pz) {
  const shape = new THREE.Shape(),
    a = x / 2 - rad,
    b = z / 2 - rad;
  shape.moveTo(-a, -z / 2);
  shape.lineTo(a, -z / 2);
  shape.quadraticCurveTo(x / 2, -z / 2, x / 2, -b);
  shape.lineTo(x / 2, b);
  shape.quadraticCurveTo(x / 2, z / 2, a, z / 2);
  shape.lineTo(-a, z / 2);
  shape.quadraticCurveTo(-x / 2, z / 2, -x / 2, b);
  shape.lineTo(-x / 2, -b);
  shape.quadraticCurveTo(-x / 2, -z / 2, -a, -z / 2);
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: y - 2 * rad,
      bevelEnabled: true,
      bevelThickness: rad,
      bevelSize: rad,
      bevelSegments: 3,
      steps: 1,
      curveSegments: 6,
    }),
    material,
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(px, py - (y - 2 * rad) / 2, pz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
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
  roundedBox(l + 2 * r, 0.22, w + 2 * r, 0.025, materials.frame, 0, -0.15, 0);
  roundedBox(
    l + 2 * r + 0.01,
    0.055,
    w + 2 * r + 0.01,
    0.012,
    materials.wood,
    0,
    -0.055,
    0,
  );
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
      roundedBox(
        0.24,
        0.05,
        0.24,
        0.012,
        materials.metal,
        x,
        floorY + 0.025,
        z,
      );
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
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.16,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.09,
      ior: 1.57,
      envMapIntensity: 1.3,
    }),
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
createBall("red2", 0xb32227, 0.65, 0.34, false);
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
const curvature = profile.cue.tipCurvatureRadius,
  capAngle = Math.asin(shaft / curvature),
  capDepth = curvature - Math.sqrt(curvature * curvature - shaft * shaft);
const leather = new THREE.Mesh(
  new THREE.SphereGeometry(curvature, 32, 12, 0, Math.PI * 2, 0, capAngle),
  new THREE.MeshStandardMaterial({ color: 0x537d8e, roughness: 0.8 }),
);
leather.rotation.x = Math.PI / 2;
leather.position.z = -curvature;
leather.castShadow = true;
cue.add(leather);
const radiusAt = (s) => shaft + ((butt - shaft) * s) / profile.cue.length;
cueSegment(0.004 - capDepth, shaft, radiusAt(0.004), 0x537d8e, capDepth);
cueSegment(0.018, radiusAt(0.004), radiusAt(0.022), 0xeae3cd, 0.004);
cueSegment(0.9, radiusAt(0.022), radiusAt(0.922), 0xd6b985, 0.022);
cueSegment(profile.cue.length - 0.922, radiusAt(0.922), butt, 0x3c2622, 0.922);
await mountGame({ scene, camera, renderer, profile, balls, ballLookup, cue });
