// 배경 만드는 도구. 색칠한 덩어리를 모아 한 번에 그리고, 만화처럼 가는 선을 두르고, 무늬는 붓으로 그리듯 만든다
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FAR = 1, NEAR = 2; // 배우 뒤에서 흐려질 것과, 배우와 함께 또렷할 것
export const box = (w, h, d, r = 0.008) => new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < 0.055 ? 1 : 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
export const can = (a, b, h, n = 28) => new T.CylinderGeometry(a, b, h, n);
export const ball = (r) => new T.SphereGeometry(r, r < 0.04 ? 12 : r < 0.1 ? 18 : 22, r < 0.04 ? 8 : r < 0.1 ? 12 : 14);
export const lathe = (pts) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 32);

let seed = 11;
export const reseed = () => { seed = 11; };
/** 새로고침해도 같은 방이어야 해서 정해진 차례로 뽑는다 */
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

export function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 붓 자국. 넓은 면이 한 색이면 플라스틱처럼 보인다 */
export function strokes(g, w, h, colors, n, long, thick, alpha = 0.08, up = false) {
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = rnd(-0.1, 1.1) * w, y = rnd(-0.1, 1.1) * h, l = rnd(0.4, 1) * long; g.globalAlpha = rnd(0.3, 1) * alpha; g.strokeStyle = colors[i % colors.length]; g.lineWidth = rnd(0.4, 1) * thick; g.beginPath(); g.moveTo(x, y); up ? g.lineTo(x + rnd(-4, 4), y + l) : g.lineTo(x + l, y + rnd(-4, 4)); g.stroke(); }
  g.restore();
}

// 그늘을 부드러운 네 단계로 나눈다. 배우의 그늘 방식과 결을 맞춘 것
const steps = new T.DataTexture(new Uint8Array(Array.from({ length: 32 }, (_, i) => { const x = i / 31, s = (a, b) => T.MathUtils.smoothstep(x, a, b); return 255 * (0.3 * s(0, 0.12) + 0.32 * s(0.22, 0.42) + 0.38 * s(0.55, 0.85)); })), 32, 1, T.RedFormat);
steps.minFilter = steps.magFilter = T.LinearFilter; steps.needsUpdate = true;
export const toon = (more = {}) => new T.MeshToonMaterial({ gradientMap: steps, ...more });
const plain = toon({ vertexColors: true });
const ink = new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true });
ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'transformed += normal * clamp( - ( modelViewMatrix * vec4( transformed, 1.0 ) ).z * 0.0011, 0.0009, 0.0045 );\n#include <project_vertex>'); };

/** 덩어리를 모으는 판. put으로 놓고 마지막에 build로 합친다 */
export class Kit {
  constructor() { this.piles = new Map(); this.at = new T.Matrix4(); this.layer = FAR; this.solid = null; this.lamps = []; }
  /** 놓는 동안 차지한 자리를 잰다. 카메라가 가구에 가리는지 볼 때 쓴다 */
  measure(build) { const was = this.solid, b = (this.solid = new T.Box3()); b.parts = []; build(); this.solid = was; return b; }
  lamp(x, y, z) { this.lamps.push(new T.Vector3(x, y, z).applyMatrix4(this.at)); }
  /** 이 안에서 놓는 것은 모두 (x,y,z)에서 ry만큼 돌린 자리가 기준이 된다 */
  group(x, y, z, ry, build) { const was = this.at.clone(); this.at.multiply(new T.Matrix4().makeRotationY(ry).setPosition(x, y, z)); build(); this.at.copy(was); }
  near(build) { const was = this.layer; this.layer = NEAR; build(); this.layer = was; }
  put(geo, look, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, line = true, deep = 0.17, s = [1, 1, 1], cast = true } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); const color = typeof look === 'string', n = g.attributes.position.count;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); g.morphAttributes = {};
    if (color) { // 아래로 갈수록 조금 짙게 칠한다
      g.computeBoundingBox(); const { min, max } = g.boundingBox, c = new T.Color(look), a = new Float32Array(n * 3), p = g.attributes.position;
      for (let i = 0; i < n; i++) { const k = 1 - deep * (1 - (p.getY(i) - min.y) / (max.y - min.y || 1)); a.set([c.r * k, c.g * k * (0.985 + 0.015 * k), c.b * (k * 0.95 + 0.05)], i * 3); }
      g.setAttribute('color', new T.BufferAttribute(a, 3));
    }
    g.applyMatrix4(this.at.clone().multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(...s))));
    if (this.solid && look !== under) { g.computeBoundingBox(); this.solid.union(g.boundingBox); this.solid.parts.push(g.boundingBox.clone()); }
    this.pile(color ? plain : look, g, cast);
    if (line && color) { const o = g.clone(), c = new T.Color(look).multiplyScalar(0.2).lerp(new T.Color('#2c1712'), 0.5), a = o.attributes.color; for (let i = 0; i < n; i++) a.setXYZ(i, c.r, c.g, c.b); this.pile(ink, o, false); }
  }
  pile(m, g, cast) { const key = `${m.uuid}/${this.layer}/${cast}`; if (!this.piles.has(key)) this.piles.set(key, { m, cast, layer: this.layer, list: [] }); this.piles.get(key).list.push(g); }
  build(scene) {
    for (const { m, cast, layer, list } of this.piles.values()) { const o = new T.Mesh(mergeGeometries(list), m); o.layers.set(layer); o.castShadow = cast && m !== ink && !m.isMeshBasicMaterial; o.receiveShadow = m !== ink; if (m.transparent) o.renderOrder = 1; scene.add(o); }
    this.piles.clear();
  }
}

const smudge = paint(128, 128, (g) => { g.filter = 'blur(11px)'; g.fillStyle = '#fff'; g.fillRect(24, 24, 80, 80); });
const under = new T.MeshBasicMaterial({ color: '#2a1410', alphaMap: smudge, transparent: true, opacity: 0.5, depthWrite: false });
/** 가구가 바닥이나 벽에 닿은 자리의 그늘. 이것이 없으면 가구가 떠 보인다 */
export function contact(kit, x, y, z, w, d, turn = {}) { const g = new T.PlaneGeometry(w * 1.5, d * 1.5); g.rotateX(-Math.PI / 2); kit.put(g, under, x, y, z, { line: false, cast: false, ...turn }); }
