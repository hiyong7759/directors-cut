// 배우를 비추는 조명과 배경. 화보처럼 앞에서 넓고 부드럽게 비춘다. 얼굴 굴곡이 센 그늘로 보이지 않게 하려고 둔다
import * as THREE from 'three';
export function makeStage(canvas, extra = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, ...extra }); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const s = new THREE.Scene(), e = new THREE.Scene(); s.background = new THREE.Color('#a5a4b0');
  const box = (c, i, p, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...z), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); e.add(m); };
  e.background = new THREE.Color('#8f8e96'); box('#ffffff', 5, [0.8, 3, 5], [3.4, 2.4, 0.1]); box('#eef0ff', 2, [-5, 2, 2], [0.1, 3, 3]); box('#ffffff', 2.2, [0, 6, 0], [6, 0.1, 6]);
  s.environment = new THREE.PMREMGenerator(r).fromScene(e, 0.04).texture; s.environmentIntensity = 0.85;
  const key = new THREE.DirectionalLight('#fffaf7', 1.15); key.position.set(0.5, 2.3, 3.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2.2, bottom: -0.2 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.008; key.shadow.intensity = 0.7; s.add(key);
  const side = new THREE.DirectionalLight('#f3f1ff', 0.6); side.position.set(-1.6, 1.5, 3); s.add(side); const rim = new THREE.DirectionalLight('#dfe4ff', 1.5); rim.position.set(-1.6, 2.8, -2.6); s.add(rim);
  /** 배경 그림을 세운다. 그림이 없으면 단색으로 돌아간다 */
  const backdrop = (map) => { s.background = map || new THREE.Color('#a5a4b0'); };
  return { r, s, backdrop };
}
