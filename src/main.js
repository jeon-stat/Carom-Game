import * as THREE from "../vendor/three.module.min.js";
import { tableMaterials, studioEnvironment } from "./materials.js";
import { buildBilliardRoom } from "./room.js";
import { buildTableModel } from "./tableModel.js";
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
scene.fog = new THREE.Fog(0x202a2e, 9, 18);
const camera = new THREE.PerspectiveCamera(
  profile.camera.fieldOfView,
  1,
  0.015,
  40,
);
const world = new THREE.Group();
scene.add(world);
const floorY = -profile.table.height;
const ambient = new THREE.HemisphereLight(0xfff2df, 0x756c57, 1.25);
scene.add(ambient);
const light = new THREE.DirectionalLight(0xfff4df, 1.65);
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
const fill = new THREE.DirectionalLight(0xc4ded7, 0.47);
fill.position.set(-3, 2, -3);
scene.add(fill);
studioEnvironment(renderer, scene);
const materials = tableMaterials(renderer,profile.table);
const room = buildBilliardRoom(scene, floorY, profile.table);
buildTableModel(world,profile,materials);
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
// Fill ambient contact occlusion as well as the directional shadow-map edge.
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
const shadowContext=shadowCanvas.getContext('2d'),gradient=shadowContext.createRadialGradient(32,32,0,32,32,32);
gradient.addColorStop(0,'rgba(0,0,0,.7)');gradient.addColorStop(.65,'rgba(0,0,0,.6)');gradient.addColorStop(1,'rgba(0,0,0,0)');
shadowContext.fillStyle=gradient;shadowContext.fillRect(0,0,64,64);
const contactShadowTexture=new THREE.CanvasTexture(shadowCanvas);
createBall("white", 0xfff4dc, -0.72, -0.18, true);
createBall("yellow", 0xe7b72d, 0.82, -0.28, true);
createBall("red", 0xb32227, 0.32, 0.12, false);
createBall("red2", 0xb32227, 0.65, 0.34, false);
for(const ball of balls){
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(ball.radius*3,ball.radius*3),new THREE.MeshBasicMaterial({map:contactShadowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
 shadow.rotation.x=-Math.PI/2;shadow.position.set(ball.position.x,.0006,ball.position.z);scene.add(shadow);ball.contactShadow=shadow;ball.shadowSlope={x:light.position.x/light.position.y,z:light.position.z/light.position.y};
}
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
await mountGame({ scene, camera, renderer, profile, balls, ballLookup, cue, room });
