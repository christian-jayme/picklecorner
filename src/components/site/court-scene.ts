import * as THREE from "three";

/** Everything is in feet. A pickleball court is 20 x 44, with a 7 ft kitchen each side of the net. */
const W = 20;
const L = 44;
const KITCHEN = 7;
const LINE = 0.17;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Piecewise interpolation across evenly spaced stops. */
function track(stops: number[], p: number) {
  const x = Math.min(0.9999, Math.max(0, p)) * (stops.length - 1);
  const i = Math.floor(x);
  return lerp(stops[i], stops[i + 1], smooth(x - i));
}

function trackColor(stops: string[], p: number, out: THREE.Color) {
  const x = Math.min(0.9999, Math.max(0, p)) * (stops.length - 1);
  const i = Math.floor(x);
  return out.set(stops[i]).lerp(new THREE.Color(stops[i + 1]), smooth(x - i));
}

/** The part of the picture, in pixels, that no text or control covers. */
export type FreeArea = { left: number; top: number; right: number; bottom: number };

// Outermost points of the slab and the floodlights, used to keep the court inside the free area
const EXTENTS = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [
  new THREE.Vector3(x * 16, 0, z * 29),
  new THREE.Vector3(x * 15.5, 18.6, z * 16),
]));

function netTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  g.strokeStyle = "#10151c";
  g.lineWidth = 5;
  g.strokeRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(88, 11);
  t.anisotropy = 8;
  return t;
}

function paddle(face: string) {
  const s = new THREE.Shape();
  const w = 0.33;
  s.moveTo(-0.07, 0);
  s.lineTo(-0.07, 0.42);
  s.quadraticCurveTo(-w, 0.5, -w, 0.75);
  s.lineTo(-w, 1.15);
  s.quadraticCurveTo(-w, 1.36, -0.12, 1.36);
  s.lineTo(0.12, 1.36);
  s.quadraticCurveTo(w, 1.36, w, 1.15);
  s.lineTo(w, 0.75);
  s.quadraticCurveTo(w, 0.5, 0.07, 0.42);
  s.lineTo(0.07, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: face, roughness: 0.6 }));
  m.castShadow = true;
  m.rotation.x = -Math.PI / 2;
  // A little larger than life, so it still reads from across the court
  m.scale.setScalar(2.1);
  return m;
}

export function createCourtScene(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 600);
  const court = new THREE.Group();
  scene.add(court);

  const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, cast = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = cast;
    court.add(m);
    return m;
  };

  // Slab, playing area, kitchen
  box(32, 0.9, 58, "#143a6e", 0, -0.45, 0, true);
  box(W, 0.02, L, "#174f96", 0, 0.01);
  box(W, 0.02, KITCHEN * 2, "#1b8df2", 0, 0.02);

  // Lines
  const line = (w: number, d: number, x: number, z: number) => box(w, 0.02, d, "#ffffff", x, 0.04, z);
  for (const s of [-1, 1]) {
    line(LINE, L, (s * W) / 2, 0);
    line(W + LINE, LINE, 0, (s * L) / 2);
    line(W, LINE, 0, s * KITCHEN);
    line(LINE, L / 2 - KITCHEN, 0, s * (KITCHEN + (L / 2 - KITCHEN) / 2));
  }

  // Net: 36 in at the posts, 34 in at the centre
  const netGeo = new THREE.PlaneGeometry(22, 2.7, 24, 1);
  const tapeGeo = new THREE.BoxGeometry(22, 0.2, 0.09, 24, 1, 1);
  for (const g of [netGeo, tapeGeo]) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const sag = 0.17 * (1 - (pos.getX(i) / 11) ** 2);
      if (g === tapeGeo || pos.getY(i) > 0) pos.setY(i, pos.getY(i) - sag);
    }
  }
  const net = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, roughness: 1 }));
  net.position.y = 1.55;
  const tape = new THREE.Mesh(tapeGeo, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 }));
  tape.position.y = 2.95;
  tape.castShadow = true;
  court.add(net, tape);
  const metal = new THREE.MeshStandardMaterial({ color: "#20262e", roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.1, 16), metal);
    post.position.set(s * 11, 1.55, 0);
    post.castShadow = true;
    court.add(post);
  }

  // Two paddles and a ball left by the kitchen line
  const p1 = paddle("#e2512f");
  p1.position.set(5.2, 0.1, 10.5);
  p1.rotation.z = 0.5;
  const p2 = paddle("#12161c");
  p2.position.set(7.2, 0.1, 10);
  p2.rotation.z = -0.35;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 24), new THREE.MeshStandardMaterial({ color: "#d9f24a", roughness: 0.6 }));
  ball.position.set(3.6, 0.32, 9.2);
  ball.castShadow = true;
  court.add(p1, p2, ball);

  // Floodlights
  const lampMat = new THREE.MeshStandardMaterial({ color: "#e8edf2", emissive: "#fff1cf", emissiveIntensity: 0 });
  const floods: THREE.SpotLight[] = [];
  for (const [x, z] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 18, 12), metal);
    pole.position.set(x, 9, z);
    pole.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 1.1), lampMat);
    head.position.set(x * 0.94, 18, z);
    head.lookAt(0, 0, z * 0.4);
    const spot = new THREE.SpotLight("#fff0d2", 0, 90, 0.75, 0.7, 1.2);
    spot.position.set(x * 0.94, 17.6, z);
    spot.target.position.set(0, 0, z * 0.35);
    court.add(pole, head, spot, spot.target);
    floods.push(spot);
  }

  // Catches the slab's shadow on the flat page colour
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1;
  floor.receiveShadow = true;
  scene.add(floor);

  const sky = new THREE.HemisphereLight("#ffffff", "#8a94a0", 1.5);
  const sun = new THREE.DirectionalLight("#ffffff", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
  scene.add(sky, sun, sun.target);

  const point = new THREE.Vector3();
  let width = 1;
  let height = 1;
  let wide = false;

  function resize(w: number, h: number, isWide: boolean) {
    wide = isWide;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  }

  /** p runs 0 to 1 over the story: dawn, morning, midday, dusk, night, overhead. */
  function render(p: number, still: boolean, free: FreeArea, finale: FreeArea) {
    const turn = still ? -0.7 : lerp(-0.62, -0.62 + Math.PI * 1.8, Math.min(1, p / 0.84));
    const over = smooth(Math.max(0, (p - 0.84) / 0.16));
    // The last chapter settles straight overhead, lying along the longer side of its free area
    const lying = finale.right - finale.left > (finale.bottom - finale.top) * 1.15;
    court.rotation.y = still ? turn : lerp(turn, lying ? Math.PI * 1.5 : Math.PI, over);

    const elev = lerp(track([0.5, 0.36, 0.62, 0.3, 0.4, 0.4], p), Math.PI / 2 - 0.001, over);
    const fit = wide ? 1 : Math.max(1, 1.08 / camera.aspect);
    const dist = lerp(track([146, 142, 146, 128, 146, 146], p), wide ? 150 : 138, over) * fit;
    camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 1.5, 0);

    // Measure the court on screen, then shrink and slide it only as far as the free area needs
    camera.clearViewOffset();
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    court.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const e of EXTENTS) {
      point.copy(e).applyMatrix4(court.matrixWorld).project(camera);
      x0 = Math.min(x0, (point.x * width) / 2);
      x1 = Math.max(x1, (point.x * width) / 2);
      y0 = Math.min(y0, (-point.y * height) / 2);
      y1 = Math.max(y1, (-point.y * height) / 2);
    }
    const zoom = Math.min(1, (free.right - free.left) / (x1 - x0), (free.bottom - free.top) / (y1 - y0));
    const place = (want: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, want));
    const cx = place(wide ? width * 0.735 : (free.left + free.right) / 2, free.left - x0 * zoom, free.right - x1 * zoom);
    const cy = place(wide ? height * 0.44 : (free.top + free.bottom) / 2, free.top - y0 * zoom, free.bottom - y1 * zoom);
    camera.zoom = zoom;
    camera.setViewOffset(width, height, width / 2 - cx, height / 2 - cy, width, height);

    const day = track([0.1, 0.22, 0.5, 0.86, 1, 1], p);
    const az = lerp(-1.1, 1.5, day);
    const alt = Math.max(0.42, Math.sin(day * Math.PI) * 1.15);
    sun.position.set(Math.sin(az) * Math.cos(alt) * 110, Math.sin(alt) * 110, Math.cos(az) * Math.cos(alt) * 70 + 20);
    sun.intensity = track([2.3, 2.4, 2.4, 2.5, 0.2, 0.2], p);
    trackColor(["#ffe3c4", "#fff1dc", "#ffffff", "#ffb27a", "#8fa8d8", "#8fa8d8"], p, sun.color);
    sky.intensity = track([1.3, 1.3, 1.3, 1, 0.35, 0.5], p);
    const night = track([0, 0, 0, 0.15, 1, 1], p);
    for (const f of floods) f.intensity = night * 130;
    lampMat.emissiveIntensity = night * 4;
    (floor.material as THREE.ShadowMaterial).opacity = lerp(0.2, 0, night);
    renderer.render(scene, camera);
  }

  function dispose() {
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        m.map?.dispose();
        m.dispose();
      }
    });
    renderer.dispose();
  }

  return { resize, render, dispose };
}
