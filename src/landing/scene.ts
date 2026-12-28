import * as THREE from 'three';
import { generateBars } from '../engine/data';
import { sma } from '../engine/indicators';

const INK = 0x101a4a, GAIN = 0x35d0ba, LOSS = 0xff6b5e, GOLD = 0xffb627, PERI = 0x8c9bff, PAPER = 0xeef1ff;
const N = 150, STEP = 1.1;

/** One price path that the camera travels along; each stretch shows one thing the product does to it. */
export function createScene(canvas: HTMLCanvasElement, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.Fog(INK, 18, 62);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(PAPER, INK, 2.2));
  const sun = new THREE.DirectionalLight(PAPER, 1.6);
  sun.position.set(6, 10, 4);
  scene.add(sun);

  const bars = generateBars('NIFTYBEES', N);
  const lo = Math.min(...bars.map(b => b.low)), hi = Math.max(...bars.map(b => b.high));
  const h = (p: number) => (p - lo) / (hi - lo) * 10 - 5;
  const at = (i: number, price: number, x = 0) => new THREE.Vector3(x, h(price), -i * STEP);

  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 });
  const bodies = new THREE.InstancedMesh(box, mat, N), wicks = new THREE.InstancedMesh(box, mat, N);
  const m = new THREE.Object3D(), colour = new THREE.Color();
  bars.forEach((b, i) => {
    colour.set(b.close >= b.open ? GAIN : LOSS);
    const put = (mesh: THREE.InstancedMesh, from: number, to: number, w: number) => {
      m.position.set(0, (h(from) + h(to)) / 2, -i * STEP);
      m.scale.set(w, Math.max(0.05, Math.abs(h(to) - h(from))), w);
      m.updateMatrix(); mesh.setMatrixAt(i, m.matrix); mesh.setColorAt(i, colour);
    };
    put(bodies, b.open, b.close, 0.62); put(wicks, b.low, b.high, 0.08);
  });
  scene.add(bodies, wicks);

  const tube = (points: THREE.Vector3[], color: number, radius: number) => {
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 4, radius, 8), new THREE.MeshBasicMaterial({ color }));
    scene.add(mesh);
    return mesh;
  };
  const close = bars.map(b => b.close);
  // Rules: the two averages that decide, with a ring wherever they cross.
  for (const [period, color] of [[8, GOLD], [24, PERI]] as const) {
    const avg = sma(close, period);
    tube(avg.flatMap((v, i) => Number.isNaN(v) ? [] : [at(i, v, 1.1)]), color, 0.07);
  }
  const fast = sma(close, 8), slow = sma(close, 24);
  const ring = new THREE.TorusGeometry(1.3, 0.07, 12, 48);
  for (let i = 25; i < N; i++) if ((fast[i - 1] <= slow[i - 1]) !== (fast[i] <= slow[i])) {
    const r = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: fast[i] > slow[i] ? GOLD : PAPER }));
    r.position.copy(at(i, close[i])); scene.add(r);
  }
  // Backtest: the buy-and-hold line to beat.
  tube([at(55, close[55], -2.2), at(95, close[95], -2.2)], PAPER, 0.05);
  // Limits: a floor under the path.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 32 * STEP), new THREE.MeshBasicMaterial({ color: LOSS, transparent: true, opacity: 0.16, side: THREE.DoubleSide }));
  const floorY = Math.min(...close.slice(85, 118)) * 0.985;
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, h(floorY), -101 * STEP); scene.add(floor);
  // Log: a bead for every recorded day.
  const bead = new THREE.SphereGeometry(0.2, 16, 12), gold = new THREE.MeshBasicMaterial({ color: GOLD });
  for (let i = 115; i < N; i += 3) { const b = new THREE.Mesh(bead, gold); b.position.copy(at(i, bars[i].high, 0)).y += 1; scene.add(b); }

  let target = 0, progress = 0, frame = 0, raf = 0;
  const look = new THREE.Vector3();
  const draw = () => {
    const i = 6 + progress * (N - 22);
    const k = Math.floor(i), y = h(close[k]) + (h(close[k + 1]) - h(close[k])) * (i - k);
    const sway = still ? 0 : Math.sin(frame / 260) * 0.35;
    camera.position.set(9 + Math.sin(progress * Math.PI * 2) * 3 + sway, y + 3.5, -i * STEP + 11);
    // Keep the path to the right of the text on wide screens, and above it on narrow ones.
    look.set(0, y, -(i + 6) * STEP);
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
  const loop = () => { frame++; progress += (target - progress) * 0.07; draw(); raf = requestAnimationFrame(loop); };
  const onScroll = () => {
    target = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
    if (still) { progress = target; draw(); }
  };
  const onResize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // Keep the path to the right of the text on wide screens, and above it on narrow ones.
    const wide = camera.aspect > 1;
    camera.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * 0.26 : 0, wide ? 0 : innerHeight * 0.2, innerWidth, innerHeight);
    if (still) draw();
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onResize);
  onResize(); onScroll(); progress = target;
  if (still) draw(); else loop();

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('scroll', onScroll); removeEventListener('resize', onResize);
    scene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    renderer.dispose();
  };
}
