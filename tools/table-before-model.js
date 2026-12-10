import * as THREE from "../vendor/three.module.min.js";
export function buildLegacyTable(world,profile,materials){const floorY=-profile.table.height;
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

buildTable();return world;}
