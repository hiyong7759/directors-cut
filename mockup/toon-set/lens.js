// 화면에 그리기. 한 번 그린 그림과 거리(깊이)로 렌즈처럼 만든다.
// 구석의 그늘 → 젖은 바닥에 비친 빛 → 초점 밖 흐림(앞뒤 모두) → 번지는 빛 → 필름 색 → 어두워지기
import * as T from 'three';

const VERT = 'varying vec2 v; void main() { v = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const COMMON = `varying vec2 v; uniform sampler2D map, depth; uniform vec2 px; uniform mat4 unproject; uniform vec2 clip;
float dist( vec2 p ) { float d = texture2D( depth, p ).x; return clip.x * clip.y / ( clip.y - d * ( clip.y - clip.x ) ); }
vec3 view( vec2 p ) { vec4 q = unproject * vec4( vec3( p, texture2D( depth, p ).x ) * 2.0 - 1.0, 1.0 ); return q.xyz / q.w; }
float rnd( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
`;
// 물건이 맞닿은 구석은 빛이 덜 든다
const SHADE = `${COMMON} void main() { vec3 p = view( v ); if ( -p.z > 30.0 ) { gl_FragColor = vec4( 1.0 ); return; } vec3 r = view( v + vec2( px.x, 0.0 ) ) - p, l = p - view( v - vec2( px.x, 0.0 ) ), u = view( v + vec2( 0.0, px.y ) ) - p, d = p - view( v - vec2( 0.0, px.y ) ); vec3 n = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
float a = rnd( v * 913.0 ) * 6.283, sum = 0.0, big = clamp( 0.34 / -p.z * 0.9, 0.012, 0.22 ); for ( int i = 0; i < 14; i++ ) { float k = ( float( i ) + 0.5 ) / 14.0, b = a + float( i ) * 2.4; vec3 q = view( v + vec2( cos( b ) * px.x / px.y, sin( b ) ) * big * k ) - p; float far = length( q ); sum += max( 0.0, dot( n, q ) / ( far + 0.0001 ) - 0.12 ) * smoothstep( 0.55, 0.05, far ); } gl_FragColor = vec4( vec3( 1.0 - clamp( sum / 14.0 * 2.6, 0.0, 1.0 ) ), 1.0 ); }`;
const SOFTEN = `${COMMON} void main() { float z = dist( v ), s = 0.0, n = 0.0; for ( float x = -2.0; x <= 2.0; x++ ) for ( float y = -2.0; y <= 2.0; y++ ) { vec2 q = v + vec2( x, y ) * px; float w = exp( - abs( dist( q ) - z ) * 9.0 ); s += texture2D( map, q ).r * w; n += w; } gl_FragColor = vec4( vec3( s / max( n, 0.001 ) ), 1.0 ); }`;
// 그늘을 입히고, 바닥이면 비친 그림을 섞는다
const LIGHT = `${COMMON} uniform sampler2D shade; uniform mat4 project, toWorld; uniform float gloss, wet, t; uniform vec3 eye;
float puddle( vec2 p ) { return sin( p.x * 1.3 + sin( p.y * 0.9 ) * 1.7 ) * sin( p.y * 1.1 + sin( p.x * 0.7 ) * 1.4 ) * 0.5 + 0.5; }
void main() { vec4 c = texture2D( map, v ); c.rgb *= mix( vec3( 0.36, 0.33, 0.42 ), vec3( 1.0 ), texture2D( shade, v ).r );
if ( gloss > 0.001 ) { vec3 p = view( v ); vec3 w = ( toWorld * vec4( p, 1.0 ) ).xyz; if ( w.y < 0.035 && w.y > -0.05 && -p.z < 40.0 ) { vec3 up = normalize( ( inverse( toWorld ) * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float rough = wet > 0.5 ? 0.012 + 0.03 * ( 1.0 - puddle( w.xz ) ) : 0.02; vec3 n = normalize( up + vec3( rnd( w.xz * 90.0 ) - 0.5, 0.0, rnd( w.zx * 70.0 ) - 0.5 ) * rough + ( wet > 0.5 ? vec3( sin( w.x * 40.0 + t * 7.0 ) * 0.012, 0.0, cos( w.z * 37.0 + t * 6.0 ) * 0.012 ) : vec3( 0.0 ) ) ), i = normalize( p ), r = reflect( i, n ); float fres = 0.16 + 0.84 * pow( 1.0 - max( 0.0, - dot( i, n ) ), 3.0 ), jump = 0.06 * ( 1.0 + rnd( v * 77.0 ) * 0.4 ); vec3 q = p; vec3 hit = vec3( 0.0 ); float ok = 0.0; for ( int s = 0; s < 34; s++ ) { q += r * jump; jump *= 1.13; vec4 h = project * vec4( q, 1.0 ); vec2 uv = h.xy / h.w * 0.5 + 0.5; if ( uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0 || q.z > -0.05 ) break; float z = dist( uv ); if ( z < - q.z - 0.02 && - q.z - z < jump * 2.2 + 0.25 ) { hit = min( texture2D( map, uv ).rgb, vec3( 3.0 ) ); ok = 1.0 - smoothstep( 0.8, 1.0, max( abs( uv.x * 2.0 - 1.0 ), uv.y ) ); break; } if ( s == 33 ) { hit = min( texture2D( map, uv ).rgb, vec3( 3.0 ) ); ok = 0.8; } }
float much = gloss * fres * ( wet > 0.5 ? 0.45 + 0.9 * puddle( w.xz ) : 1.0 ); c.rgb = mix( c.rgb, hit, clamp( much, 0.0, 0.85 ) * ok ); } }
gl_FragColor = c; }`;
// 초점이 맞은 거리에서 멀수록 둥글게 퍼뜨린다. 앞에 있는 어깨도 함께 흐려진다
const BOKEH = `${COMMON} uniform float focus, power, limit; float coc( float z ) { return clamp( abs( 1.0 / focus - 1.0 / z ) * power, 0.0, limit ); }
void main() { float z = dist( v ), mine = coc( z ), a = rnd( v * 531.0 ) * 0.5, r = 0.6, n = 1.0, spill = 0.0, count = 0.0; vec3 c = min( texture2D( map, v ).rgb, vec3( 6.0 ) ), all = c; for ( int i = 0; i < 64; i++ ) { a += 2.39996; r += 0.55 / r * limit / 7.6; if ( r > limit ) break; vec2 q = v + vec2( cos( a ), sin( a ) ) * px * r; vec3 s = min( texture2D( map, q ).rgb, vec3( 6.0 ) ); float zz = dist( q ), big = coc( zz ); if ( zz > z + 0.03 ) big = min( big, mine * 1.4 ); float m = smoothstep( r - 0.8, r + 0.8, big ), w = 1.0 + dot( s, vec3( 0.33 ) ) * 0.8; all += mix( all / n, s, m ) * w; n += w; count++; if ( zz < z - 0.05 ) spill += m; } gl_FragColor = vec4( all / n, clamp( max( smoothstep( 0.35, 1.4, mine ), spill / max( count, 1.0 ) * 3.0 ), 0.0, 1.0 ) ); }`;
const SMEAR = 'uniform sampler2D map; uniform vec2 step; uniform float cut; varying vec2 v; void main() { vec4 c = vec4( 0.0 ); float n = 0.0; for ( float i = -8.0; i <= 8.0; i++ ) { float w = exp( - i * i / 26.0 ); vec3 s = min( texture2D( map, v + step * i ).rgb, vec3( 4.0 ) ); s *= smoothstep( cut, cut + 0.5, max( s.r, max( s.g, s.b ) ) + 0.0001 ); c.rgb += s * w; n += w; } gl_FragColor = vec4( c.rgb / n, 1.0 ); }';
const LAST = `uniform sampler2D map, blurred, glow, old; uniform float fade, t, film, mixed, blurOn, contrast, sat, bloom; uniform vec3 low, high; varying vec2 v; float r( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + t ) * 43758.5453 ); }
void main() { vec4 b = texture2D( blurred, v ); vec3 c = mix( texture2D( map, v ).rgb, b.rgb, b.a * blurOn ); c += texture2D( glow, v ).rgb * bloom * film; float l = dot( c, vec3( 0.3, 0.59, 0.11 ) );
vec3 g = mix( vec3( l ), c, sat ); g *= mix( low, high, smoothstep( 0.02, 0.62, l ) ); g = pow( max( g, 0.0 ) / 0.2, vec3( contrast ) ) * 0.2; g = mix( g, 1.0 - exp( - g * 1.18 ), smoothstep( 0.55, 1.1, max( g.r, max( g.g, g.b ) ) ) * 0.75 ); c = mix( c, g, film );
vec2 q = ( v - 0.5 ) * vec2( 1.0, 0.8 ); c *= 1.0 - film * 0.55 * smoothstep( 0.26, 0.74, length( q ) ); c = mix( c, texture2D( old, v ).rgb, mixed ); gl_FragColor = vec4( max( c, 0.0 ) * fade, 1.0 );
#include <colorspace_fragment>
gl_FragColor.rgb += ( r( v * 900.0 ) - 0.5 ) * 0.035 * film * fade; }`;
export const LOOK = { contrast: 1.12, sat: 1.08, bloom: 0.55, low: [0.92, 0.97, 1.1], high: [1.03, 1, 0.96] };

export class Lens {
  constructor(canvas, { keep = false } = {}) {
    const r = (this.gl = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: keep, powerPreference: 'high-performance' })); r.debug.checkShaderErrors = false; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false; this.camera = new T.PerspectiveCamera(36, 1.85, 0.05, 150); this.camera.layers.enableAll();
    const half = { type: T.HalfFloatType, depthBuffer: false }, target = (o = {}) => new T.WebGLRenderTarget(4, 4, { ...half, ...o }); this.full = target({ depthBuffer: true, samples: 4, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) }); this.lit = target(); this.held = target(); this.shades = [target(), target()]; this.bokeh = target(); this.soft = [target(), target()];
    this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sheet = new T.Mesh(new T.PlaneGeometry(2, 2)); this.sheet.frustumCulled = false; this.page = new T.Scene().add(this.sheet);
    const mat = (fragmentShader, uniforms = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, uniforms: Object.fromEntries(Object.entries({ map: null, ...uniforms }).map(([k, value]) => [k, { value }])) }), geo = { depth: this.full.depthTexture, px: new T.Vector2(), unproject: this.camera.projectionMatrixInverse, clip: new T.Vector2(0.05, 150) };
    this.shade = mat(SHADE, geo); this.soften = mat(SOFTEN, geo); this.light = mat(LIGHT, { ...geo, shade: null, project: this.camera.projectionMatrix, toWorld: this.camera.matrixWorld, gloss: 0, wet: 0, t: 0, eye: new T.Vector3() }); this.blur = mat(BOKEH, { ...geo, focus: 2, power: 0, limit: 10 }); this.smear = mat(SMEAR, { step: new T.Vector2(), cut: 0 }); this.copy = mat('uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = vec4( texture2D( map, v ).rgb, 1.0 ); }');
    this.last = mat(LAST, { blurred: null, glow: null, old: null, fade: 1, t: 0, film: 1, mixed: 0, blurOn: 0, contrast: 1, sat: 1, bloom: 0.5, low: new T.Vector3(1, 1, 1), high: new T.Vector3(1, 1, 1) });
  }
  /** 셰이더를 미리 만들어 둔다. 첫 화면을 그릴 때 한꺼번에 만들면 화면이 몇 초 굳는다 */
  async warm(world) { this.gl.setRenderTarget(this.full); const done = this.gl.compileAsync(world, this.camera).catch(() => {}); this.gl.setRenderTarget(null); await Promise.race([done, new Promise((r) => setTimeout(r, 6000))]); }
  /** 그리기가 정말 끝날 때까지 기다린다. 이 기기가 한 장을 얼마 만에 그리는지 잴 때 쓴다 */
  finish() { const g = this.gl.getContext(); this.gl.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); }
  pass(mat, from, to) { mat.uniforms.map.value = from?.texture || null; if (mat.uniforms.px) mat.uniforms.px.value.set(1 / (to || this.full).width, 1 / (to || this.full).height); this.sheet.material = mat; this.gl.setRenderTarget(to); this.gl.render(this.page, this.eye); }
  draw(world, cam, { fade = 1, t = 0, w, h, shadows = true, film = 1, mix = 0, hold = false, look = LOOK, gloss = 0, wet = 0, quick = false }) {
    const r = this.gl, c = this.camera; if (r.domElement.width !== w || r.domElement.height !== h) { const a = [Math.ceil(w / 2), Math.ceil(h / 2)]; r.setSize(w, h, false); for (const x of [this.full, this.lit, this.held]) x.setSize(w, h); for (const x of [...this.shades, this.bokeh]) x.setSize(...a); for (const x of this.soft) x.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); this.hasOld = false; }
    if (hold && this.end) { this.pass(this.copy, this.end, this.held); this.hasOld = true; }
    c.position.copy(cam.pos); c.fov = cam.fov; c.aspect = w / h; c.lookAt(cam.at); if (cam.roll) c.rotateZ(cam.roll); c.updateProjectionMatrix(); c.updateMatrixWorld(); if (shadows) r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.full); r.clear(); r.render(world, c);
    const L = this.light.uniforms, B = this.blur.uniforms, U = this.last.uniforms; let sheet = this.full; if (!quick) { this.pass(this.shade, null, this.shades[0]); this.pass(this.soften, this.shades[0], this.shades[1]); L.shade.value = this.shades[1].texture; L.gloss.value = gloss; L.wet.value = wet; L.t.value = t; this.pass(this.light, this.full, this.lit); sheet = this.lit; }
    // 흐림의 크기는 렌즈 길이와 초점 거리에서 나온다. 가까이서 길게 찍을수록 배경이 많이 풀린다
    const focus = cam.focus ? cam.focus.distanceTo(cam.pos) : cam.pos.distanceTo(cam.at), long = 1 / Math.tan((cam.fov * Math.PI) / 360); B.focus.value = Math.max(0.25, focus); B.power.value = cam.blur * long * (h / 2) * 0.0074; B.limit.value = Math.min(22, h * 0.017); const soft = cam.blur > 0.04; if (soft) this.pass(this.blur, sheet, this.bokeh);
    this.smear.uniforms.cut.value = 0.82; this.smear.uniforms.step.value.set((0.0045 * h) / w, 0); this.pass(this.smear, soft ? this.bokeh : sheet, this.soft[0]); if (soft) { /* 흐린 그림에서 번짐을 얻으면 밝은 점이 떨지 않는다 */ } this.smear.uniforms.cut.value = -1; this.smear.uniforms.step.value.set(0, 0.0045); this.pass(this.smear, this.soft[0], this.soft[1]);
    U.blurred.value = this.bokeh.texture; U.blurOn.value = soft ? 1 : 0; U.glow.value = this.soft[1].texture; U.fade.value = fade; U.old.value = this.held.texture; U.mixed.value = this.hasOld ? mix : 0; U.t.value = t % 10; U.film.value = film; U.contrast.value = look.contrast; U.sat.value = look.sat; U.bloom.value = look.bloom; U.low.value.set(...look.low); U.high.value.set(...look.high); this.end = sheet; this.pass(this.last, sheet, null);
  }
}
