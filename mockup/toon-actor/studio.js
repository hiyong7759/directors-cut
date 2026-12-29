// 배우를 비추는 조명과 배경. 앞에서 넓게 비추고 뒤에서 살짝 받쳐야 얼굴이 종이처럼 납작해 보이지 않는다
import * as T from 'three';

export function studio(renderer, world) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = g.createRadialGradient(236, 210, 30, 256, 256, 380); r.addColorStop(0, '#a9aaa8'); r.addColorStop(0.55, '#7f8487'); r.addColorStop(1, '#4e565c'); g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  world.background = new T.CanvasTexture(c); world.background.colorSpace = T.SRGBColorSpace;
  const sun = new T.DirectionalLight('#fff4ea', 2.05), box = sun.shadow.camera; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(box, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45, near: 0.5, far: 5 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.004; sun.shadow.radius = 7;
  world.add(sun, sun.target, new T.HemisphereLight('#f2f4fa', '#d8c0b6', 0.75));
  /** 그림자는 머리 둘레만 촘촘하게 만든다. 배우 키가 달라도 얼굴에 맞춘다 */
  return (headY) => { sun.target.position.set(0, headY - 0.05, 0); sun.position.set(0.75, headY + 1.35, 1.95); };
}
