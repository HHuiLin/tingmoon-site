import { inkProgress } from "./water-geometry.js";
import { createPace } from "./water-pace.js";
import { INK_FAMILY } from "./ink-font.js";

const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

const FS_CAUSTIC = `
precision highp float;
uniform float uT; uniform float uN;
vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float cell(vec2 p, float per, float t){
  vec2 i = floor(p); vec2 f = fract(p);
  float d1 = 9.0; float d2 = 9.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = 0.5 + 0.42 * sin(t + 6.2831 * hash2(mod(i + g, per)));
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return d2 - d1;
}
void main(){
  vec2 q = gl_FragCoord.xy / uN;
  float a = cell(q * 5.0, 5.0, uT * 0.7);
  float b = cell(q * 7.0 + 3.1, 7.0, uT * 0.9 + 1.7);
  float c = (1.0 - smoothstep(0.0, 0.18, a)) * 0.8 + (1.0 - smoothstep(0.0, 0.14, b)) * 0.55;
  gl_FragColor = vec4(vec3(c / 1.35), 1.0);
}`;

const FS_WATER = `
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform vec2 uSize; uniform float uT; uniform float uCalm;
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uLCol; uniform float uLI;
uniform float uDay; uniform float uNight; uniform float uRot;
uniform vec2 uSun; uniform float uSunVis;
uniform vec3 uStone; uniform vec3 uInk; uniform float uShore;
uniform float uU; uniform vec2 uL; uniform float uShadowLen;
uniform vec3 uGBox; uniform float uProg; uniform float uForm;
uniform vec4 uRip[8];
uniform sampler2D uFloor; uniform sampler2D uShadow; uniform sampler2D uGlyph; uniform sampler2D uCaus;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ return (vnoise(p) * 0.5 + vnoise(p * 2.03 + 1.7) * 0.25 + vnoise(p * 4.01 + 3.1) * 0.125) / 0.875; }
vec3 wave(vec2 p, vec2 k, float a, float w){
  float ph = dot(p, k) + uT * w;
  return a * vec3(sin(ph), k * cos(ph));
}
vec3 waves(vec2 p){
  vec3 h = uCalm * (wave(p, vec2(9.0, 4.0), 0.0045, 1.1)
         + wave(p, vec2(-5.0, 11.0), 0.0035, 1.5)
         + wave(p, vec2(17.0, -13.0), 0.0020, 2.3)
         + wave(p, vec2(-29.0, -21.0), 0.0012, 3.1));
  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i];
    float age = uT - r.z;
    if (r.w <= 0.0 || age <= 0.0 || age >= 7.0) continue;
    vec2 dv = p - r.xy;
    float d = length(dv) + 1e-4;
    float x = d - age * 0.42;
    if (abs(x) > 0.6) continue;
    float g = exp(-x * x * 30.0);
    float s = sin(x * 42.0);
    float c = cos(x * 42.0);
    float k = 1.0 / (1.0 + d * 2.0);
    float A = r.w * exp(-age * 0.65) * g * k;
    h += vec3(A * s, dv / d * (A * (42.0 * c - 60.0 * x * s - 2.0 * s * k)));
  }
  return h;
}
void main(){
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float shoreY = uShore + 3.0 * sin(fc.x * 0.021 + uT * 0.35) + 2.0 * sin(fc.x * 0.053 - uT * 0.5);
  if (fc.y > shoreY) {
    gl_FragColor = vec4(uStone * (1.0 - 0.12 * (1.0 - smoothstep(0.0, 16.0, fc.y - shoreY))), 1.0);
    return;
  }
  vec2 p = fc / uU;
  float depth = clamp((shoreY - fc.y) / (uSize.y * 0.55), 0.0, 1.0);
  vec3 lightC = uLCol * uLI;
  vec3 amb = mix(vec3(0.24, 0.29, 0.40), vec3(0.56, 0.61, 0.63), uDay);
  vec3 w = waves(p);
  vec3 n = normalize(vec3(-w.yz, 1.0));
  vec2 fr = fc + n.xy * uU * (0.03 + 0.05 * depth);
  vec2 iq = (fc + n.xy * uU * 0.15 - uGBox.xy) / uGBox.z;
  float ink = 0.0; float inkSh = 0.0;
  if (min(iq.x, iq.y) > -0.03 && max(iq.x, iq.y) < 1.03) {
      float tt = uT * 0.04;
      float sp = uProg;
      vec2 wp = vec2(fbm(iq * 3.0 + vec2(tt, 1.3)), fbm(iq * 3.0 + vec2(5.2, tt))) - 0.5;
      vec3 g = texture2D(uGlyph, iq - vec2(0.012, 0.05) * sp * sp + wp * (0.006 + 0.11 * sp)).rgb;
      float cloud = fbm(iq * 5.0 + wp * 2.5 - tt * 2.0);
      float rid = 1.0 - abs(fbm(iq * 11.0 + wp * 5.0 + tt * 3.0) * 2.0 - 1.0);
      float field = mix(mix(g.r, g.g * 1.1, 0.35 + 0.65 * smoothstep(0.0, 0.25, sp)), g.b * 1.7, smoothstep(0.08, 0.75, sp));
      field *= 0.65 + 0.7 * cloud;
      float thr = mix(0.42, 0.12, smoothstep(0.0, 0.7, sp));
      float soft = mix(0.05, 0.2, sp);
      float body = smoothstep(thr - soft, thr + soft, field);
      float fil = smoothstep(0.6, 0.95, rid) * smoothstep(0.03, 0.25, field) * smoothstep(0.05, 0.4, sp);
      float d = max(body * (0.6 + 0.4 * smoothstep(thr, thr + 0.5, field)), fil * 0.55);
      d *= 1.0 - 0.8 * smoothstep(0.1, 1.0, sp);
      float front = uForm * 0.8;
      float reveal = 1.0 - smoothstep(front - 0.1, front + 0.02, length(iq - 0.5) + (cloud - 0.5) * 0.15);
      ink = clamp(d * reveal, 0.0, 1.0);
      inkSh = texture2D(uGlyph, (fr + uL * uShadowLen * 1.6 - uGBox.xy) / uGBox.z).b * reveal * (1.0 - 0.8 * uProg);
  }
  vec3 fl = texture2D(uFloor, fr / uSize).rgb;
  float lit = (1.0 - 0.75 * texture2D(uShadow, (fr + uL * uShadowLen) / uSize).a) * (1.0 - 0.3 * inkSh);
  vec2 cq = p * 0.6 + n.xy * 0.3;
  vec2 cs = vec2(0.0035, 0.0025) * (0.5 + depth);
  vec3 ca = vec3(texture2D(uCaus, cq - cs).r, texture2D(uCaus, cq).r, texture2D(uCaus, cq + cs).r) * 1.35;
  ca *= 0.55 + 0.45 * sin(p.x * 2.1 + uT * 0.21) * sin(p.y * 1.7 - uT * 0.16);
  vec3 floorC = fl * (amb + lightC * lit * 0.75) + lightC * ca * lit * mix(0.10, 0.13, uDay) * (1.0 - 0.5 * depth);
  vec3 trans = exp(-vec3(0.55, 0.28, 0.22) * (0.35 + 2.4 * depth));
  vec3 deep = mix(vec3(0.01, 0.03, 0.05), vec3(0.30, 0.48, 0.50), uDay);
  vec3 col = floorC * trans + deep * (1.0 - trans);
  col = mix(col, uInk, ink * mix(0.5, 0.88, uDay));
  float fres = clamp(0.05 + (1.0 - n.z) * 14.0, 0.0, 0.45);
  col = mix(col, mix(uZen, uHor, 0.3), fres * (0.4 + 0.6 * depth));
  vec2 sd = (fc + n.xy * uU * 0.9 - uSun) / uU;
  float sd2 = dot(sd, sd);
  col += uLCol * uSunVis * (exp(-sd2 * 220.0) * 0.42 + exp(-sd2 * 14.0) * 0.12);
  vec2 gq = (fc + n.xy * uU * 1.6) / 2.5;
  float hs = hash(floor(gq));
  float tw = 0.5 + 0.5 * sin(uT * (3.0 + 4.0 * hs) + hs * 80.0);
  float glit = step(mix(0.62, 0.985, smoothstep(0.0, 0.7, sqrt(sd2))), hs) * tw * tw * (1.0 - smoothstep(0.05, 0.45, length(fract(gq) - 0.5)));
  col += uLCol * uSunVis * glit * exp(-sd2 * 4.0) * 1.1;
  vec2 sp = (fc - uSize * 0.5) / (uU * 1.6) + n.xy * 0.5;
  float cr = cos(uRot), sr = sin(uRot);
  vec2 bp = vec2(cr * sp.x - sr * sp.y, sr * sp.x + cr * sp.y);
  float band = exp(-pow(bp.y * 2.4 + 0.18 * sin(bp.x * 2.0), 2.0));
  col += vec3(0.62, 0.68, 0.85) * band * 0.14 * uNight * depth;
  vec2 stp = sp * 55.0;
  vec2 si = floor(stp);
  if (hash(si) > 0.976 - band * 0.04) {
    float dd = length(fract(stp) - (hash2(si) * 0.6 + 0.2));
    col += vec3(0.85, 0.9, 1.0) * (1.0 - smoothstep(0.0, 0.09, dd)) * uNight * depth * 1.1;
  }
  vec3 foam = vec3(0.92, 0.95, 0.95) * (amb + lightC * 0.6);
  float sh = shoreY - fc.y;
  float lace = (1.0 - smoothstep(0.0, 12.0, sh)) * smoothstep(0.4, 0.95, 0.5 + 0.5 * sin(fc.x * 0.11 + uT * 0.9 + 3.0 * sin(fc.x * 0.031 - uT * 0.6)));
  col = mix(col, foam, lace * 0.2);
  col = mix(col, uStone * 1.08 + 0.04, (1.0 - smoothstep(0.0, 2.5, sh)) * 0.5);
  col += hash(floor(fc)) * 0.02 - 0.01;
  gl_FragColor = vec4(col, 1.0);
}`;

const ZHI = "子丑寅卯辰巳午未申酉戌亥";
const RAD = Math.PI / 180;
const STILL_WAVES = 0.15;
const STILL_SECONDS = 9;
const STIR_SECONDS = 1.5;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function mountWaterScene({ host, shadowFrom, mobile, reduced, fixture, onLost, onRestored, onFailed }) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;opacity:0;transition:opacity .4s";
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  const floorC = document.createElement("canvas");
  const shadowC = document.createElement("canvas");
  const glyphC = document.createElement("canvas");
  const rip = new Float32Array(32);
  const costs = new Float32Array(60);
  const rand = fixture ? rng(7) : Math.random;
  const clock = () => (fixture ? 10 : performance.now() / 1000);
  const dpr = () => window.devicePixelRatio || 1;

  let pace = createPace({ mobile, reduced });
  let PW = null, PC = null, texFloor, texShadow, texGlyph, texCaus, fbo;
  let S = null, layout = null, W = 0, H = 0, U = 200, gdpr = 1, ratio = 0, CN = 0;
  let glyphIndex = -1, formStart = 0, formDur = 0;
  let causT = -1e9, ri = 0, lastRip = -1e9, nextDrop = 0;
  let calmFrom = 1, calmTo = 1, calmStart = 0, calmDur = 0;
  let raf = 0, visible = false, lost = false, destroyed = false, frames = 0, costN = 0;

  function program(fs) {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.bindAttribLocation(prog, 0, "a");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    const u = {}, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      u[name.replace("[0]", "")] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  }

  function makeTex(unit, wrap) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return { t, unit };
  }

  function upload(tex, source) {
    gl.activeTexture(gl.TEXTURE0 + tex.unit);
    gl.bindTexture(gl.TEXTURE_2D, tex.t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  function setupGL() {
    PW = program(FS_WATER);
    PC = program(FS_CAUSTIC);
    if (!PW || !PC) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    texFloor = makeTex(0, gl.CLAMP_TO_EDGE);
    texShadow = makeTex(1, gl.CLAMP_TO_EDGE);
    texGlyph = makeTex(2, gl.CLAMP_TO_EDGE);
    texCaus = makeTex(3, gl.REPEAT);
    fbo = gl.createFramebuffer();
    CN = 0;
    return true;
  }

  if (!setupGL()) return null;

  function sizeCanvas() {
    ratio = pace.ratio;
    gdpr = Math.min(dpr(), ratio);
    canvas.width = Math.round(W * gdpr);
    canvas.height = Math.round(H * gdpr);
  }

  function sizeCaustic() {
    const n = mobile ? 256 : 512;
    if (n === CN) return;
    CN = n;
    gl.activeTexture(gl.TEXTURE0 + texCaus.unit);
    gl.bindTexture(gl.TEXTURE_2D, texCaus.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texCaus.t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function paintFloor() {
    const s = Math.min(dpr(), 1.5, Math.sqrt((mobile ? 1e6 : 2.5e6) / (W * H)));
    floorC.width = Math.round(W * s);
    floorC.height = Math.round(H * s);
    const g = floorC.getContext("2d");
    g.setTransform(s, 0, 0, s, 0, 0);
    g.fillStyle = "#d3cdbd";
    g.fillRect(0, 0, W, H);
    const r = rng(3);
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * H, rad = 60 + r() * 200, a = 0.04 * r(), light = r() < 0.5;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, light ? `rgba(255,255,255,${a})` : `rgba(90,80,60,${a})`);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    const n = Math.round((W * H) / 70);
    for (let i = 0; i < n; i++) {
      g.fillStyle = r() < 0.5 ? "rgba(80,70,55,.07)" : "rgba(255,255,255,.09)";
      g.fillRect(r() * W, r() * H, 1.6, 1.6);
    }
    upload(texFloor, floorC);
  }

  function paintShadow() {
    const s = 0.5;
    shadowC.width = Math.round(W * s);
    shadowC.height = Math.round(H * s);
    const g = shadowC.getContext("2d");
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, W, H);
    g.filter = "blur(1.5px)";
    g.fillStyle = "#000";
    g.textBaseline = "middle";
    g.textAlign = "left";
    const hr = host.getBoundingClientRect();
    const range = document.createRange();
    for (const el of shadowFrom.querySelectorAll("[data-water-shadow]")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (el.dataset.waterShadow === "box") {
        g.fillRect(r.left - hr.left, r.top - hr.top, r.width, r.height);
        continue;
      }
      range.selectNodeContents(el);
      const tr = range.getBoundingClientRect();
      const cs = getComputedStyle(el);
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      g.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
      g.fillText(el.innerText.replace(/\s+/g, " ").trim(), tr.left - hr.left, tr.top - hr.top + tr.height / 2);
    }
    upload(texShadow, shadowC);
  }

  function paintGlyph() {
    const n = layout.glyph.size;
    const s = Math.min(dpr(), 2), big = n * 0.6;
    glyphC.width = glyphC.height = Math.max(1, Math.round(n * s));
    const g = glyphC.getContext("2d");
    g.setTransform(s, 0, 0, s, 0, 0);
    g.fillStyle = "#000";
    g.fillRect(0, 0, n, n);
    if (glyphIndex >= 0 && n > 0) {
      g.globalCompositeOperation = "lighter";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `${big}px "${INK_FAMILY}"`;
      for (const [color, blur] of [["#f00", 0], ["#0f0", 0.025], ["#00f", 0.09]]) {
        g.filter = blur ? `blur(${(big * blur).toFixed(1)}px)` : "none";
        g.fillStyle = color;
        g.fillText(ZHI[glyphIndex], n * 0.5, n * 0.5);
      }
      g.filter = "none";
      g.globalCompositeOperation = "source-over";
    }
    upload(texGlyph, glyphC);
  }

  function resizeTo(next) {
    layout = next;
    W = next.W;
    H = next.H;
    if (!W || !H) return;
    U = clamp(Math.min(W, H) * 0.3, 120, 280);
    sizeCanvas();
    sizeCaustic();
    paintFloor();
    paintShadow();
    paintGlyph();
    causT = -1e9;
    pace.invalidate();
  }

  function calmAt(t) {
    if (calmDur <= 0) return calmTo;
    const k = clamp((t - calmStart) / calmDur, 0, 1);
    return calmFrom + (calmTo - calmFrom) * k * k * (3 - 2 * k);
  }

  function addRip(x, y, t, amp) {
    if (reduced) return;
    const i = ri * 4;
    rip[i] = x;
    rip[i + 1] = y;
    rip[i + 2] = t;
    rip[i + 3] = amp;
    ri = (ri + 1) % 8;
  }

  function renderCaustic(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, CN, CN);
    gl.useProgram(PC.prog);
    gl.uniform1f(PC.u.uT, t);
    gl.uniform1f(PC.u.uN, CN);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    causT = t;
  }

  const c3 = (loc, c) => gl.uniform3f(loc, c[0] / 255, c[1] / 255, c[2] / 255);

  function draw(forceCaustic) {
    const t = clock();
    if (forceCaustic || t < causT || t - causT >= 1 / 30) renderCaustic(t);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const u = PW.u, gb = layout.glyph;
    gl.useProgram(PW.prog);
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uDpr, gdpr);
    gl.uniform2f(u.uSize, W, H);
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uCalm, fixture ? 1 : calmAt(t));
    c3(u.uZen, S.zenRgb);
    c3(u.uHor, S.horRgb);
    c3(u.uLCol, S.lightRgb);
    gl.uniform1f(u.uLI, S.lightI);
    gl.uniform1f(u.uDay, S.waterDay);
    gl.uniform1f(u.uNight, S.night);
    gl.uniform1f(u.uRot, (S.minute / 4 - 180) * RAD);
    gl.uniform2f(u.uSun, S.glint.x, S.glint.y);
    gl.uniform1f(u.uSunVis, S.sunVis);
    c3(u.uStone, S.stone);
    c3(u.uInk, S.ink);
    gl.uniform1f(u.uShore, layout.shore);
    gl.uniform1f(u.uU, U);
    gl.uniform2f(u.uL, S.light[0], S.light[1]);
    gl.uniform1f(u.uShadowLen, (6 + 22 * (1 - clamp(S.sunAlt / 60, 0, 1))) * (0.5 + 0.5 * S.lightI));
    if (gb.size > 0) gl.uniform3f(u.uGBox, gb.x, gb.y, gb.size);
    else gl.uniform3f(u.uGBox, -1e4, -1e4, 1);
    gl.uniform1f(u.uProg, inkProgress(S.minute));
    gl.uniform1f(u.uForm, formDur <= 0 || fixture || reduced ? 1 : clamp((t - formStart) / formDur, 0, 1));
    gl.uniform4fv(u.uRip, rip);
    gl.uniform1i(u.uFloor, texFloor.unit);
    gl.uniform1i(u.uShadow, texShadow.unit);
    gl.uniform1i(u.uGlyph, texGlyph.unit);
    gl.uniform1i(u.uCaus, texCaus.unit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (lost || !S || !W || !pace.wantFrame(now)) return;
    const t0 = performance.now();
    if (pace.ratio !== ratio) sizeCanvas();
    const t = clock();
    if (!reduced && !fixture && calmTo === 1 && t > nextDrop) {
      nextDrop = t + 3 + rand() * 4;
      addRip((rand() * W) / U, (rand() * layout.shore * 0.95) / U, t, 0.01);
    }
    draw(false);
    frames++;
    costs[costN++ % 60] = performance.now() - t0;
    if (!fixture) pace.record(now);
    if (pace.failed) {
      stopLoop();
      onFailed?.();
    }
  }

  function startLoop() {
    if (!raf && visible && !lost && !destroyed) {
      pace.invalidate();
      raf = requestAnimationFrame(frame);
    }
  }

  const onContextLost = (e) => {
    e.preventDefault();
    lost = true;
    stopLoop();
    onLost?.();
  };

  const onContextRestored = () => {
    lost = false;
    if (!setupGL()) {
      onFailed?.();
      return;
    }
    if (layout) resizeTo(layout);
    if (S && W) draw(true);
    startLoop();
    onRestored?.();
  };

  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  const ctl = {
    async prepare(state) {
      S = state;
      resizeTo(state.layout);
      if (!W) return false;
      host.querySelector(".water-static").after(canvas);
      draw(true);
      frames++;
      canvas.getBoundingClientRect();
      canvas.style.opacity = "1";
      return true;
    },
    update(state) {
      S = state;
      pace.invalidate();
    },
    resize(next) {
      resizeTo(next);
      if (S && W && !lost) draw(true);
    },
    repaintShadow() {
      if (!W) return;
      paintShadow();
      pace.invalidate();
    },
    setGlyph(index, seconds = 0) {
      glyphIndex = index;
      if (W) paintGlyph();
      formStart = clock();
      formDur = seconds;
      const gb = layout?.glyph;
      if (index >= 0 && seconds > 0 && !reduced && gb?.size > 0) {
        addRip((gb.x + gb.size / 2) / U, (gb.y + gb.size / 2) / U, formStart, 0.03);
        pace.markActive(performance.now(), "cross");
      }
      pace.invalidate();
    },
    ripple(x, y) {
      if (reduced || !layout || y >= layout.shore - 2) return;
      const t = clock();
      if (t - lastRip < 0.14) return;
      lastRip = t;
      addRip(x / U, y / U, t, 0.022);
      pace.markActive(performance.now(), "hand");
    },
    setCalm(on) {
      const t = clock();
      calmFrom = calmAt(t);
      calmTo = on ? STILL_WAVES : 1;
      calmStart = t;
      calmDur = on ? STILL_SECONDS : STIR_SECONDS;
      nextDrop = t + 2;
      pace.invalidate();
    },
    setVisible(on) {
      visible = on;
      if (on) startLoop();
      else stopLoop();
    },
    setDragging(on) {
      pace.setDragging(on);
    },
    setReducedMotion(on) {
      reduced = on;
      pace = createPace({ mobile, reduced: on });
      pace.invalidate();
    },
    destroy() {
      destroyed = true;
      stopLoop();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
    info() {
      const n = Math.min(costN, 60);
      let sum = 0;
      for (let i = 0; i < n; i++) sum += costs[i];
      const px = canvas.width * canvas.height + floorC.width * floorC.height + shadowC.width * shadowC.height + glyphC.width * glyphC.height + CN * CN;
      return { ratio: pace.ratio, frames, scriptMs: n ? sum / n : 0, textureMB: (px * 4) / 1048576, failed: pace.failed };
    },
  };

  if (__DIAL_FIXTURE__) {
    ctl.bench = (n = 40) => {
      const px = new Uint8Array(4);
      draw(true);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const a = performance.now();
      for (let i = 0; i < n; i++) {
        draw(i % 2 === 0);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return { msPerFrame: +((performance.now() - a) / n).toFixed(2), canvas: [canvas.width, canvas.height] };
    };
    ctl.coords = () => ({ glyph: { ...layout.glyph }, glint: { x: S.glint.x, y: S.glint.y } });
  }

  return ctl;
}
