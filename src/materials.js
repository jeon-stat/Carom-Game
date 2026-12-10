import * as THREE from "../vendor/three.module.min.js";

// Deterministic local textures: no image service, network or copyrighted photo.
function texture(draw, size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}
export function tableMaterials(renderer, table = {length:2.84,width:1.42}) {
  const weave = texture((ctx, n) => {
    const pixels = ctx.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v =
            127 +
            24 * Math.sin((x * Math.PI) / 2) +
            20 * Math.sin((y * Math.PI) / 2) +
            7 * Math.sin((x * 73 + y * 29) * 1.37),
          i = (y * n + x) * 4;
        pixels.data.set([v, v, v, 255], i);
      }
    ctx.putImageData(pixels, 0, 0);
  });
  weave.repeat.set(table.length / 0.05, table.width / 0.05);
  weave.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const grain = texture((ctx, n) => {
    ctx.fillStyle = "#87735c";
    ctx.fillRect(0, 0, n, n);
    for (let x = 0; x < n; x++) {
      ctx.strokeStyle = `rgba(35,19,8,${0.04 + (0.07 * (1 + Math.sin(x * 5.73))) / 2})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= n; y += 8)
        ctx.lineTo(x + 1.8 * Math.sin(y * 0.018 + x * 0.19), y);
      ctx.stroke();
    }
  });
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.repeat.set(5, 1);
  return {
    cloth: new THREE.MeshStandardMaterial({
      color: 0x07518a,
      roughness: 0.91,
      bumpMap: weave,
      bumpScale: 0.00012,
    }),
    cushion: new THREE.MeshStandardMaterial({
      color: 0x064375,
      roughness: 0.87,
      bumpMap: weave,
      bumpScale: 0.00009,
    }),
    wood: new THREE.MeshPhysicalMaterial({
      color: 0x80654d,
      map: grain,
      roughness: 0.34,
      clearcoat: 0.4,
      clearcoatRoughness: 0.26,
    }),
    frame: new THREE.MeshStandardMaterial({
      color: 0x17212a,
      metalness: 0.48,
      roughness: 0.3,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: 0xb8aaa0,
      metalness: 0.8,
      roughness: 0.26,
    }),
  };
}

export function studioEnvironment(renderer, scene) {
  const faces = Array.from({ length: 6 }, (_, face) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = face === 3 ? "#32332d" : "#5b6b71";
    ctx.fillRect(0, 0, 256, 256);
    if (face === 2) {
      ctx.fillStyle = "#272f33";
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#fff7dd";
      ctx.fillRect(45, 54, 166, 24);
      ctx.fillRect(45, 178, 166, 24);
    } else if (face !== 3) {
      const gradient = ctx.createLinearGradient(0, 0, 0, 256);
      gradient.addColorStop(0, "#728087");
      gradient.addColorStop(1, "#18252b");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#b8c3c7";
      ctx.fillRect(25, 16, 206, 6);
    }
    return canvas;
  });
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer),
    target = generator.fromCubemap(cube);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.45;
  cube.dispose();
  generator.dispose();
}
