// 화면에 그리기. 배우 뒤 흐리기, 필름 느낌의 색과 가장자리 어둠, 어두워지기를 맡는다
import * as T from 'three';
import { FAR, NEAR } from './kit.js';

export class Lens {
  constructor(canvas, { keep = false } = {}) {
    const r = (this.gl = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: keep })); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false; this.camera = new T.PerspectiveCamera(36, 1.85, 0.05, 150); this.tiny = new T.WebGLRenderTarget(1, 1); this.full = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }); this.held = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }); this.soft = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }));
    this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sheet = new T.Mesh(new T.PlaneGeometry(2, 2)); this.sheet.frustumCulled = false; this.page = new T.Scene().add(this.sheet); const V2 = 'varying vec2 v; void main() { v = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', flat = { vertexShader: V2, depthTest: false, depthWrite: false };
    this.smear = new T.ShaderMaterial({ ...flat, uniforms: { map: { value: null }, step: { value: new T.Vector2() } }, fragmentShader: 'uniform sampler2D map; uniform vec2 step; varying vec2 v; void main() { vec4 c = vec4( 0.0 ); float n = 0.0; for ( float i = -8.0; i <= 8.0; i++ ) { float w = exp( - i * i / 26.0 ); c += min( texture2D( map, v + step * i ), vec4( 4.0 ) ) * w; n += w; } gl_FragColor = c / n; }' });
    this.copy = new T.ShaderMaterial({ ...flat, uniforms: { map: { value: null } }, fragmentShader: 'uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = vec4( texture2D( map, v ).rgb, 1.0 ); }' });
    this.last = new T.ShaderMaterial({ ...flat, uniforms: { map: { value: null }, fade: { value: 1 }, old: { value: null }, mixed: { value: 0 }, t: { value: 0 }, film: { value: 1 }, glow: { value: null } }, fragmentShader: 'uniform sampler2D map, glow, old; uniform float fade, t, film, mixed; varying vec2 v; float r( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + t ) * 43758.5453 ); } void main() { vec3 c = mix( texture2D( map, v ).rgb, texture2D( old, v ).rgb, mixed ); vec3 g = texture2D( glow, v ).rgb; c += max( g - 0.72, 0.0 ) * 0.5 * film; float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = mix( c, mix( vec3( l ), c, 1.1 ) * mix( vec3( 0.97, 0.99, 1.05 ), vec3( 1.03, 1.0, 0.96 ), smoothstep( 0.05, 0.7, l ) ), film ); vec2 q = ( v - 0.5 ) * vec2( 1.0, 0.86 ); c *= 1.0 - film * 0.5 * smoothstep( 0.32, 0.78, length( q ) ); c += ( r( v * 900.0 ) - 0.5 ) * 0.009 * film; gl_FragColor = vec4( max( c, 0.0 ) * fade, 1.0 );\n#include <colorspace_fragment>\n}' });
  }
  pass(mat, target) { this.sheet.material = mat; this.gl.setRenderTarget(target); this.gl.render(this.page, this.eye); }
  draw(world, cam, { fade = 1, t = 0, w, h, shadows = true, film = 1, mix = 0, hold = false }) {
    const r = this.gl, c = this.camera; if (r.domElement.width !== w || r.domElement.height !== h) { r.setSize(w, h, false); this.full.setSize(w, h); this.held.setSize(w, h); this.hasOld = false; this.soft.forEach((s) => s.setSize(Math.ceil(w / 2), Math.ceil(h / 2))); }
    if (hold) { this.copy.uniforms.map.value = this.full.texture; this.pass(this.copy, this.held); this.hasOld = true; }
    c.position.copy(cam.pos); c.fov = cam.fov; c.aspect = w / h; c.lookAt(cam.at); if (cam.roll) c.rotateZ(cam.roll); c.updateProjectionMatrix(); c.updateMatrixWorld();
    // 그림자는 모든 것을 보고 만들어야 한다. 따로 그리면 배우 그림자가 벽에서 빠진다
    c.layers.enableAll(); if (shadows) { r.shadowMap.needsUpdate = true; r.setRenderTarget(this.tiny); r.clear(); r.render(world, c); }
    const blurTo = (from, k) => { this.copy.uniforms.map.value = from.texture; this.pass(this.copy, this.soft[0]); for (const [a, b, x, y] of [[0, 1, k * h / w, 0], [1, 0, 0, k]]) { this.smear.uniforms.map.value = this.soft[a].texture; this.smear.uniforms.step.value.set(x, y); this.pass(this.smear, this.soft[b]); } };
    if (cam.blur > 0.05) { c.layers.set(FAR); r.setRenderTarget(this.full); r.clear(); r.render(world, c); blurTo(this.full, cam.blur * 0.0021); this.copy.uniforms.map.value = this.soft[0].texture; r.setRenderTarget(this.full); r.clear(); this.pass(this.copy, this.full); c.layers.set(NEAR); c.layers.enable(0); r.render(world, c); } else { r.setRenderTarget(this.full); r.clear(); r.render(world, c); }
    if (film) blurTo(this.full, 0.0042); const u = this.last.uniforms; u.map.value = this.full.texture; u.glow.value = this.soft[0].texture; u.fade.value = fade; u.old.value = this.held.texture; u.mixed.value = this.hasOld ? mix : 0; u.t.value = t % 10; u.film.value = film; r.setRenderTarget(null); this.pass(this.last, null);
  }
}
