// 물건 쥐는 손. 물건마다 손가락을 얼마나 굽히고, 손바닥의 어디에 어느 방향으로 놓는지 정한다.
//   actor.pose('call'); actor.clasp('call');   매 순간 actor.step(dt) 뒤에 const at = actor.grasp(); 물건.position.copy(at.position); 물건.quaternion.copy(at.quaternion)
// 물건은 세트(props.js)처럼 바닥에 놓인 모양이라고 본다. 위가 +y, 편지나 전화기는 긴 쪽이 z, 꽃다발은 꽃이 -z 쪽이다. 자리는 화면을 보고 정한 게임 설정이다
import * as T from 'three';

/** curl 집게손가락과 나머지를 굽히는 정도, thumb 엄지를 모으는 각도, at 손바닥 기준 자리(m) [손끝 쪽, 손바닥에서 뜬 거리, 엄지 쪽], y와 z는 물건의 위와 앞이 손의 어느 쪽을 보는지 [손끝, 손바닥 밖, 엄지] */
export const GRIP = {
  phone: { curl: [0.42, 0.5], thumb: 0.55, at: [0.012, 0.016, 0.004], y: [0, 1, 0], z: [-1, 0, 0] }, // 화면이 손바닥 반대쪽
  call: { curl: [0.4, 0.48], thumb: 0.5, at: [-0.012, 0.014, 0.004], y: [0, 1, 0], z: [-1, 0, 0] }, // 화면이 뺨 쪽
  flat: { curl: [0, 0], thumb: 0.8, over: 0.8, at: [0.058, 0.026, 0.012], y: [0, 1, 0], z: [-1, 0, 0] }, // 얇은 것은 편 손가락 위에 얹고 엄지로 누른다. over는 엄지를 물건 위로 넘기는 각도
  stem: { curl: [0.82, 0.9], thumb: 0.7, at: [0.012, 0.034, 0.0], y: [-0.35, 1, 0], z: [0, 0, -1], shift: [0, -0.095, -0.125] }, // 꽃다발은 묶은 자리를 감싼다
  cup: { curl: [0.55, 0.6], thumb: 0.5, at: [0.018, 0.042, 0.0], y: [0, 0, 1], z: [-1, 0, 0], shift: [0, -0.045, 0] },
  small: { curl: [0.4, 0.46], thumb: 0.3, at: [0.03, 0.031, 0.012], y: [0.1, 0, 1], z: [0, 1, 0], shift: [0, -0.034, 0] }, // 삼각김밥처럼 작고 납작한 것은 넓은 면을 손바닥에 붙이고 엄지와 손가락으로 감싼다
  bag: { curl: [0.95, 1.0], thumb: 0.7, at: [0.02, 0.022, 0], y: [-1, 0, 0], z: [0, 1, 0] },
};
/** 쥐는 자세. 오른손 기준이고 왼손은 빈손이다 */
export const HOLD = (bone, V, B) => ({
  call: [{ from: bone('head'), at: V(-0.118 - B * 0.012, -0.088, 0.062), finger: V(0.16, 0.92, -0.42), palm: V(1, -0.1, 0.12), pole: V(-0.5, -1, 0.3) }, null], phone: [{ from: bone('head'), at: V(-0.118 - B * 0.012, -0.088, 0.062), finger: V(0.16, 0.92, -0.42), palm: V(1, -0.1, 0.12), pole: V(-0.5, -1, 0.3) }, null],
  screen: [{ from: bone('chest'), at: V(-0.09, -0.02, 0.24), finger: V(0.3, 0.75, 0.6), palm: V(0.25, 0.55, -0.8), pole: V(-0.6, -1, -0.2) }, null], // 전화 화면 보기
  hold: [{ from: bone('chest'), at: V(-0.13, -0.05, 0.24), finger: V(0.55, 0.12, 0.85), palm: V(0.85, 0.1, -0.5), pole: V(-0.6, -1, -0.3) }, null],
  open: [{ from: bone('chest'), at: V(-0.12, -0.09, 0.22), finger: V(0.5, 0.3, 0.85), palm: V(-0.05, 0.9, -0.45), pole: V(-0.6, -1, -0.2) }, null], // 편지, 통장 들여다보기
  offer: [{ from: bone('chest'), at: V(-0.08, -0.08, 0.38), finger: V(0.12, 0.12, 1), palm: V(0.25, 1, -0.05), pole: V(-0.7, -1, -0.2) }, null], // 내밀기
  small: [{ from: bone('chest'), at: V(-0.11, -0.1, 0.27), finger: V(0.35, 0.2, 1), palm: V(0.15, 1, -0.15), pole: V(-0.6, -1, -0.2) }, null], // 얇은 것을 손바닥에 뉘어 들기
  bite: [{ from: bone('chest'), at: V(-0.12, -0.08, 0.25), finger: V(0.5, 0.3, 0.85), palm: V(0.85, 0.05, -0.5), pole: V(-0.6, -1, -0.3) }, null], // 삼각김밥처럼 작은 것을 옆에서 감싸 들기
  bouquet: [{ from: bone('chest'), at: V(-0.12, -0.07, 0.2), finger: V(0.85, 0.05, 0.5), palm: V(0.45, 0, -0.9), pole: V(-0.7, -1, -0.2) }, null],
});
const V3 = () => new T.Vector3();
/** 손뼈에서 손바닥의 세 방향(손끝, 손바닥 밖, 엄지)을 구해 물건의 자리를 셈한다 */
export function grip(actor, { kind, side }) {
  const raw = (n) => actor.vrm.humanoid.getRawBoneNode(side + n), at = (n) => raw(n).getWorldPosition(V3()), G = GRIP[kind], parent = actor.root.parent; actor.root.updateWorldMatrix(true, true);
  const wrist = at('Hand'), mid = at('MiddleProximal'), big = actor.root.getWorldScale(V3()).x, tip = mid.clone().sub(wrist).normalize(), across = at('IndexProximal').sub(at('LittleProximal')), thumb = across.addScaledVector(tip, -across.dot(tip)).normalize(), out = V3().crossVectors(tip, thumb).multiplyScalar(side === 'right' ? -1 : 1), way = ([a, b, c]) => V3().addScaledVector(tip, a).addScaledVector(out, b).addScaledVector(thumb, c);
  const y = way(G.y).normalize(), z = way(G.z), x = V3().crossVectors(y, z).normalize(); z.crossVectors(x, y); const position = mid.add(way(G.at).multiplyScalar(big)); if (G.shift) position.addScaledVector(x, G.shift[0]).addScaledVector(y, G.shift[1]).addScaledVector(z, G.shift[2]);
  const quaternion = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); if (parent) { parent.worldToLocal(position); quaternion.premultiply(parent.getWorldQuaternion(new T.Quaternion()).invert()); } return { position, quaternion };
}
