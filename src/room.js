import * as THREE from "../vendor/three.module.min.js";

// Static environment only: all dimensions are metres, table surface is y=0.
// Furniture stays beyond the player's normal perimeter; no collider or physics changes.
export function buildBilliardRoom(scene, floorY) {
  const group = new THREE.Group();
  group.name = "Korean billiard room";
  scene.add(group);
  const mat = (color, roughness = 0.85, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wall = mat(0x777c7d),
    trim = mat(0x3a4041),
    ceiling = mat(0x141c25),
    metal = mat(0x20262b, 0.45, 0.5),
    wood = mat(0x554034, 0.64),
    leather = mat(0x382d2b, 0.78),
    orange = mat(0xb65e20, 0.48, 0.2),
    lamp = new THREE.MeshStandardMaterial({
      color: 0xfaf9ed,
      emissive: 0xfff7e3,
      emissiveIntensity: 1.2,
      roughness: 0.8,
    });
  function box(w, h, d, m, x, y, z, shadow = false) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.receiveShadow = true;
    o.castShadow = shadow;
    group.add(o);
    return o;
  }
  function cyl(rt, rb, h, m, x, y, z, radial = 12) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, radial), m);
    o.position.set(x, y, z);
    o.receiveShadow = true;
    group.add(o);
    return o;
  }
  function tex(draw, size = 512) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  // Fine flecked resilient floor, with broad tiled joints; deterministic local texture.
  const wallGrain = tex((c, n) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, n, n);
    let seed = 617;
    for (let i = 0; i < 26000; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % n;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % n;
      c.fillStyle = `rgba(0,0,0,${(seed % 11) / 300})`;
      c.fillRect(x, y, 1, 1);
    }
  });
  wallGrain.repeat.set(3, 2);
  wall.map = wallGrain;
  wall.needsUpdate = true;
  orange.emissive.setHex(0x6f2c08);
  orange.emissiveIntensity = 0.32;
  const floorMap = tex((c, n) => {
    c.fillStyle = "#9b9c98";
    c.fillRect(0, 0, n, n);
    let seed = 93;
    for (let i = 0; i < 15000; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      let x = seed % n;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      let y = seed % n;
      let v = seed % 2 ? 255 : 0;
      c.fillStyle = `rgba(${v},${v},${v},.035)`;
      c.fillRect(x, y, 1, 1);
    }
    c.strokeStyle = "#858783";
    c.lineWidth = 2;
    c.strokeRect(1, 1, n - 2, n - 2);
  });
  floorMap.repeat.set(7, 6);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 5),
    new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.88 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  group.add(floor);
  const H = 2.9,
    y = floorY + H / 2;
  box(6, H, 0.08, wall, 0, y, -2.5);
  box(6, H, 0.08, wall, 0, y, 2.5);
  box(0.08, H, 5, wall, -3, y, 0);
  box(0.08, H, 5, wall, 3, y, 0);
  box(6, 0.08, 5, ceiling, 0, floorY + H, 0);
  // Wainscot, baseboards, narrow seams and a light ceiling edge.
  wall.emissive.setHex(0x596060);
  wall.emissiveIntensity = 0.45;
  const lower = mat(0x555c5d);
  lower.emissive.setHex(0x333838);
  lower.emissiveIntensity = 0.3;
  for (const z of [-2.445, 2.445]) {
    box(5.9, 0.65, 0.025, lower, 0, floorY + 0.325, z);
    box(5.9, 0.06, 0.04, trim, 0, floorY + 0.04, z);
    box(5.9, 0.05, 0.05, trim, 0, floorY + 0.66, z);
    for (let x = -2.4; x <= 2.4; x += 0.8)
      box(0.009, 1.9, 0.012, trim, x, floorY + 1.66, z);
    box(
      5.7,
      0.08,
      0.34,
      mat(0x919696),
      0,
      floorY + H - 0.1,
      z - Math.sign(z) * 0.13,
    );
  }
  for (const x of [-2.945, 2.945]) {
    box(0.025, 0.65, 4.85, lower, x, floorY + 0.325, 0);
    box(0.04, 0.06, 4.85, trim, x, floorY + 0.04, 0);
    box(0.05, 0.05, 4.85, trim, x, floorY + 0.66, 0);
  }
  // Ceiling cassette air conditioner and ventilation slots, typical of local clubs.
  const cassette = mat(0xa9adaa);
  box(0.76, 0.045, 0.76, cassette, 0.15, floorY + H - 0.045, 1.05);
  for (let i = -5; i <= 5; i++)
    box(0.49, 0.008, 0.008, trim, 0.15, floorY + H - 0.071, 1.05 + i * 0.037);
  // Rectangular orange light box: emissive diffuser and dark underside rim.
  const ly = floorY + 2.34;
  box(3.08, 0.13, 0.08, orange, 0, ly, -0.63);
  box(3.08, 0.13, 0.08, orange, 0, ly, 0.63);
  box(0.08, 0.13, 1.22, orange, -1.5, ly, 0);
  box(0.08, 0.13, 1.22, orange, 1.5, ly, 0);
  box(2.92, 0.035, 1.15, lamp, 0, ly - 0.045, 0);
  for (const x of [-1.25, 1.25])
    for (const z of [-0.48, 0.48]) {
      const cable = cyl(0.006, 0.006, 0.45, metal, x, ly + 0.26, z, 6);
    }
  // Peripheral downlight apertures are emissive geometry: no extra dynamic shadows.
  for (const x of [-2.45, -1.25, 0, 1.25, 2.45])
    for (const z of [-2.05, 2.05]) {
      cyl(0.065, 0.065, 0.012, trim, x, floorY + H - 0.1, z, 16);
      cyl(0.048, 0.048, 0.014, lamp, x, floorY + H - 0.11, z, 16);
    }
  // High tables and upholstered stools, restricted to the wall strip.
  function stool(x, z) {
    cyl(0.18, 0.18, 0.045, leather, x, floorY + 0.73, z, 20);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const dx = Math.cos(a) * 0.11,
        dz = Math.sin(a) * 0.11;
      cyl(0.012, 0.012, 0.7, metal, x + dx, floorY + 0.37, z + dz, 8);
    }
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.008, 6, 16),
      metal,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, floorY + 0.25, z);
    group.add(ring);
  }
  for (const x of [-2.15, 0, 2.15]) {
    const z = 2.13;
    box(0.57, 0.035, 0.39, wood, x, floorY + 0.79, z, true);
    for (const dx of [-0.24, 0.24])
      for (const dz of [-0.15, 0.15])
        cyl(0.012, 0.012, 0.76, metal, x + dx, floorY + 0.4, z + dz, 8);
    stool(x - 0.38, 2.12);
    // Tall chair back, tucked against wall; crossbars reinforce a familiar club chair.
    for (const dx of [-0.12, 0.12])
      cyl(0.012, 0.012, 0.43, metal, x - 0.38 + dx, floorY + 0.94, 2.28, 8);
    box(0.27, 0.24, 0.035, leather, x - 0.38, floorY + 1.1, 2.28);
    box(0.25, 0.018, 0.025, wood, x - 0.38, floorY + 1.14, 2.255);
  }
  // Cue rack on far wall, with distinct tapered wood shafts and chalk cubes.
  box(1.05, 0.08, 0.055, wood, 0, floorY + 1.8, -2.42);
  box(1.05, 0.09, 0.09, wood, 0, floorY + 0.39, -2.4);
  for (let i = 0; i < 6; i++) {
    const x = -0.42 + i * 0.168;
    const cue = cyl(
      0.007,
      0.014,
      1.3,
      i % 2 ? mat(0xc7a77d) : mat(0x9d7550),
      x,
      floorY + 1.08,
      -2.4,
      8,
    );
    box(
      0.025,
      0.022,
      0.025,
      mat(i % 2 ? 0x1a628a : 0x285b8e),
      x,
      floorY + 0.46,
      -2.34,
    );
  }
  // Korean-style small wall scoreboard and analog clock.
  function signTexture(draw) {
    const t = tex(draw, 512);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }
  const boardMap = signTexture((c, n) => {
    c.fillStyle = "#20292b";
    c.fillRect(0, 0, n, n);
    c.fillStyle = "#efe2c5";
    c.textAlign = "center";
    c.font = "bold 48px sans-serif";
    c.fillText("사구 점수판", 256, 90);
    c.font = "bold 110px sans-serif";
    c.fillStyle = "#eee";
    c.fillText("00   00", 256, 245);
    c.fillStyle = "#d4bc91";
    c.font = "34px sans-serif";
    c.fillText("흰 공         노란 공", 256, 330);
    c.strokeStyle = "#9a7a50";
    c.lineWidth = 8;
    c.strokeRect(8, 8, 496, 496);
  });
  box(0.68, 0.53, 0.035, wood, 1.75, floorY + 1.8, -2.42);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(0.63, 0.48),
    new THREE.MeshBasicMaterial({ map: boardMap }),
  );
  board.position.set(1.75, floorY + 1.8, -2.395);
  group.add(board);
  const clockMap = signTexture((c, n) => {
    c.fillStyle = "#e9e9df";
    c.beginPath();
    c.arc(256, 256, 240, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#242a2b";
    c.lineWidth = 12;
    c.stroke();
    for (let i = 0; i < 12; i++) {
      let a = (i * Math.PI) / 6;
      c.beginPath();
      c.moveTo(256 + 195 * Math.sin(a), 256 - 195 * Math.cos(a));
      c.lineTo(256 + 218 * Math.sin(a), 256 - 218 * Math.cos(a));
      c.lineWidth = 8;
      c.stroke();
    }
    c.lineWidth = 12;
    c.beginPath();
    c.moveTo(190, 210);
    c.lineTo(256, 256);
    c.lineTo(330, 140);
    c.stroke();
  });
  const clock = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 32),
    new THREE.MeshBasicMaterial({ map: clockMap }),
  );
  clock.position.set(-1.8, floorY + 2.05, -2.395);
  group.add(clock);
  // Framed house notices and a small wall-mounted chalk ledge.
  const noticeMap = signTexture((c, n) => {
    c.fillStyle = "#deded6";
    c.fillRect(0, 0, n, n);
    c.fillStyle = "#273d47";
    c.fillRect(30, 30, 452, 85);
    c.fillStyle = "#fff";
    c.font = "bold 42px sans-serif";
    c.textAlign = "center";
    c.fillText("당구장 이용 안내", 256, 88);
    c.fillStyle = "#535b5b";
    for (let i = 0; i < 6; i++)
      c.fillRect(58, 155 + i * 45, 360 - (i % 3) * 42, 8);
  });
  box(0.46, 0.56, 0.025, trim, -0.95, floorY + 1.74, -2.42);
  const notice = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.52),
    new THREE.MeshBasicMaterial({ map: noticeMap }),
  );
  notice.position.set(-0.95, floorY + 1.74, -2.399);
  group.add(notice);
  return group;
}
