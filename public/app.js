const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d", { alpha: false });
const glCanvas = document.createElement("canvas");
let gl = null;
let glProgram = null;
let glUniforms = null;

const $ = (id) => document.getElementById(id);
const MODE_NAMES = {
  network: "NETWORK",
  flow: "FLOW",
  tunnel: "TUNNEL",
  wave: "WAVE",
  aurora: "AURORA",
};

const state = {
  mode: "network",
  density: 0.6,
  speed: 0.8,
  glow: 0.65,
  paused: false,
  time: 0,
  color: null,
  pointer: { x: 0, y: 0, active: false },
};

function hexToRgb(hex) {
  const s = String(hex).replace("#", "");
  const full = s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [0, 206, 214] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h, s, l) {
  h /= 360;
  s /= 100;
  l /= 100;
  const hue = (x) => {
    const k = (x + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [0, 8, 4].map((i) => Math.round(hue(i) * 255));
}

const toHex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

function accent(alpha, dl = 0) {
  const c = state.color;
  const l = Math.max(8, Math.min(96, c.l + dl));
  return `hsla(${c.h.toFixed(1)}, ${Math.min(100, c.s).toFixed(1)}%, ${l.toFixed(1)}%, ${alpha})`;
}

function applyColor(hex, persist = true) {
  const rgb = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(rgb);
  const bg = hslToRgb(h, Math.max(18, Math.min(60, s * 0.55)), 5);
  const bgHex = toHex(bg);
  const normalized = toHex(rgb);
  state.color = { hex: normalized, h, s, l, rgb, bg, bgHex };

  const root = document.documentElement.style;
  root.setProperty("--teal", normalized);
  root.setProperty("--line", accent(0.26));
  root.setProperty("--night", bgHex);
  root.setProperty("--ink-inv", bgHex);
  root.setProperty("--panel", accent(0.62, -30));
  root.setProperty("--panel-strong", accent(0.92, -32));
  root.setProperty("--dim", `hsl(${h.toFixed(1)}, ${Math.round(Math.min(s, 60))}%, 58%)`);
  root.setProperty("--ink", `hsl(${h.toFixed(1)}, ${Math.round(Math.min(s, 85))}%, 92%)`);

  $("color-dot").style.background = normalized;
  $("color-dot").style.boxShadow = `0 0 10px ${normalized}`;
  $("color-hex").textContent = normalized;
  $("color-picker").value = normalized;
  document.querySelectorAll(".swatch").forEach((b) =>
    b.classList.toggle("active", b.dataset.color.toUpperCase() === normalized)
  );

  if (persist) {
    try { localStorage.setItem("edge-render-color", normalized); } catch {}
  }
}

let W = 0;
let H = 0;
let DPR = 1;
let particles = [];
let flowParticles = [];

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  glCanvas.width = Math.max(1, Math.floor(W * 0.85));
  glCanvas.height = Math.max(1, Math.floor(H * 0.85));
  initParticles();
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function initParticles() {
  const count = Math.round(28 + state.density * 95);
  particles = Array.from({ length: count }, () => ({
    x: rand(0, W),
    y: rand(0, H),
    vx: rand(-0.5, 0.5),
    vy: rand(-0.5, 0.5),
    r: rand(1.2, 2.8),
  }));

  const fCount = Math.round(160 + state.density * 460);
  flowParticles = Array.from({ length: fCount }, () => ({
    x: rand(0, W),
    y: rand(0, H),
    px: 0,
    py: 0,
  }));
  flowParticles.forEach((p) => {
    p.px = p.x;
    p.py = p.y;
  });
}

function fade(amount) {
  const c = state.color;
  ctx.fillStyle = `rgba(${c.bg[0]}, ${c.bg[1]}, ${c.bg[2]}, ${amount})`;
  ctx.fillRect(0, 0, W, H);
}

function clearSolid() {
  const c = state.color;
  ctx.fillStyle = `rgb(${c.bg[0]}, ${c.bg[1]}, ${c.bg[2]})`;
  ctx.fillRect(0, 0, W, H);
}

function drawNetwork(dt) {
  fade(0.24);
  const step = dt * 60 * state.speed;
  const link = Math.min(W, H) * 0.16 + 45;
  const mouse = state.pointer;

  for (const p of particles) {
    p.x += p.vx * step;
    p.y += p.vy * step;
    if (p.x < 0 || p.x > W) p.vx *= -1;
    if (p.y < 0 || p.y > H) p.vy *= -1;
    p.x = Math.max(0, Math.min(W, p.x));
    p.y = Math.max(0, Math.min(H, p.y));

    if (mouse.active) {
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 170) {
        const force = (1 - d / 170) * 1.4 * step;
        p.x += (dx / d) * force;
        p.y += (dy / d) * force;
      }
    }
  }

  ctx.lineWidth = 0.7;
  const glowBoost = 0.35 + state.glow * 0.9;
  for (let i = 0; i < particles.length; i++) {
    const a = particles[i];
    for (let j = i + 1; j < particles.length; j++) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > link * link) continue;
      const d = Math.sqrt(d2);
      let alpha = (1 - d / link) * 0.42 * glowBoost;
      if (mouse.active) {
        const md = Math.hypot((a.x + b.x) * 0.5 - mouse.x, (a.y + b.y) * 0.5 - mouse.y);
        if (md < 220) alpha += (1 - md / 220) * 0.5;
      }
      ctx.strokeStyle = accent(Math.min(alpha, 0.95));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  ctx.shadowBlur = state.glow * 16;
  ctx.shadowColor = state.color.hex;
  for (const p of particles) {
    ctx.fillStyle = state.color.hex;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  if (mouse.active) {
    ctx.strokeStyle = accent(0.18 + state.glow * 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 32 + Math.sin(state.time * 2) * 6, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFlow(dt) {
  fade(0.028);
  const step = dt * 60 * state.speed * 2.2;
  const t = state.time * 0.35;
  const mouse = state.pointer;
  ctx.lineWidth = 1.3;
  ctx.shadowBlur = state.glow * 8;
  ctx.shadowColor = state.color.hex;

  for (const p of flowParticles) {
    p.px = p.x;
    p.py = p.y;
    let angle =
      Math.sin(p.x * 0.004 + t) * 1.8 +
      Math.cos(p.y * 0.004 - t * 0.8) * 1.8 +
      Math.sin((p.x + p.y) * 0.002 + t * 0.5) * 1.2;

    if (mouse.active) {
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 220) angle += (1 - d / 220) * 2.4 * Math.sign(dx + dy);
    }

    p.x += Math.cos(angle) * step;
    p.y += Math.sin(angle) * step;
    if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
      p.x = rand(0, W);
      p.y = rand(0, H);
      p.px = p.x;
      p.py = p.y;
      continue;
    }

    const hue = state.color.h + Math.sin(angle) * 14;
    ctx.strokeStyle = `hsla(${hue.toFixed(1)}, ${Math.min(100, state.color.s).toFixed(1)}%, ${(48 + state.glow * 25).toFixed(1)}%, ${0.35 + state.glow * 0.55})`;
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

function drawTunnel() {
  clearSolid();
  const cx = W * 0.5 + (state.pointer.active ? (state.pointer.x - W * 0.5) * 0.16 : 0);
  const cy = H * 0.5 + (state.pointer.active ? (state.pointer.y - H * 0.5) * 0.16 : 0);
  const rings = Math.round(10 + state.density * 14);
  const offset = (state.time * state.speed * 0.55) % 1;
  const rot = state.time * 0.12 * state.speed;
  const base = Math.max(W, H) * 0.055;

  let prev = null;
  for (let i = rings; i >= 0; i--) {
    const z = i + offset;
    const scale = 1 / (z * 0.22 + 0.25);
    const size = base * scale;
    const alpha = Math.max(0.04, (1 - z / (rings + 1)) * (0.35 + state.glow * 0.7));
    const cos = Math.cos(rot + z * 0.04);
    const sin = Math.sin(rot + z * 0.04);
    const corners = [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    ].map(([x, y]) => {
      const rx = (x * cos - y * sin) * size;
      const ry = (x * sin + y * cos) * size;
      return [cx + rx, cy + ry];
    });

    ctx.strokeStyle = accent(alpha);
    ctx.lineWidth = Math.max(0.6, 2.2 * scale);
    ctx.beginPath();
    corners.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();

    if (prev) {
      ctx.strokeStyle = accent(alpha * 0.6, -24);
      ctx.lineWidth = 0.7;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(prev[k][0], prev[k][1]);
        ctx.lineTo(corners[k][0], corners[k][1]);
        ctx.stroke();
      }
    }
    prev = corners;
  }

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.4);
  grad.addColorStop(0, accent(0.12 + state.glow * 0.22));
  grad.addColorStop(1, accent(0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

function drawWave() {
  clearSolid();
  const layers = Math.round(4 + state.density * 7);
  const mid = H * 0.5;
  const amp = H * 0.16;
  const mouseY = state.pointer.active ? (state.pointer.y - mid) * 0.35 : 0;
  const t = state.time * state.speed;

  for (let i = 0; i < layers; i++) {
    const k = i / layers;
    const phase = t * (0.5 + k * 0.6) + i * 0.55;
    const freq = 0.004 + k * 0.005;
    const a = amp * (0.45 + k * 0.75);
    const alpha = (0.25 + k * 0.65) * (0.4 + state.glow * 0.7);

    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, accent(alpha * 0.25, -24));
    grad.addColorStop(0.5, accent(alpha));
    grad.addColorStop(1, accent(alpha * 0.35, 28));

    ctx.strokeStyle = grad;
    ctx.lineWidth = 1 + k * 1.6;
    ctx.shadowBlur = state.glow * 18;
    ctx.shadowColor = state.color.hex;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 6) {
      const y =
        mid +
        mouseY * (0.3 + k * 0.5) +
        Math.sin(x * freq + phase) * a +
        Math.sin(x * freq * 2.1 - phase * 0.7) * a * 0.32;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = accent(alpha * 0.18);
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y =
        mid +
        mouseY * (0.3 + k * 0.5) +
        Math.sin(x * freq + phase) * a +
        Math.sin(x * freq * 2.1 - phase * 0.7) * a * 0.32;
      const ry = mid + (mid - y) * 0.62;
      if (x === 0) ctx.moveTo(x, ry);
      else ctx.lineTo(x, ry);
    }
    ctx.stroke();
  }
}

function initGL() {
  gl = glCanvas.getContext("webgl", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return false;
  const vsSrc = `
    attribute vec2 a_pos;
    void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
  `;
  const fsSrc = `
    precision mediump float;
    uniform vec2 u_res;
    uniform vec2 u_mouse;
    uniform float u_time;
    uniform float u_glow;
    uniform vec3 u_color;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = p * 2.02 + vec2(1.7, 9.2);
        a *= 0.5;
      }
      return v;
    }
    void main() {
      vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
      vec2 m = (u_mouse - 0.5 * u_res) / min(u_res.x, u_res.y);
      float t = u_time * 0.28;
      vec2 q = vec2(fbm(p * 2.1 + vec2(t, -t * 0.5)),
                    fbm(p * 2.1 + vec2(5.2, 1.3) - t * 0.4));
      vec2 r = vec2(fbm(p * 2.5 + 2.1 * q + m * 0.55 + vec2(1.7, 9.2) + t * 0.3),
                    fbm(p * 2.5 + 2.1 * q + vec2(8.3, 2.8) - t * 0.2));
      float f = fbm(p * 1.9 + 2.0 * r);
      float band = smoothstep(0.22, 0.92, f);
      vec3 col = mix(u_color * 0.08, u_color * 0.50, band);
      col += u_color * pow(band, 2.5) * (0.45 + u_glow * 1.3);
      vec2 cell = floor(gl_FragCoord.xy * 0.5);
      float star = step(0.996, hash(cell)) * (0.5 + 0.5 * sin(u_time * 3.0 + hash(cell) * 40.0));
      col += mix(u_color, vec3(1.0), 0.55) * star * 0.75;
      col *= 1.0 - 0.5 * dot(p, p);
      gl_FragColor = vec4(col, 1.0);
    }
  `;
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
    return sh;
  }
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return false;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  glProgram = prog;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  glUniforms = {
    res: gl.getUniformLocation(prog, "u_res"),
    mouse: gl.getUniformLocation(prog, "u_mouse"),
    time: gl.getUniformLocation(prog, "u_time"),
    glow: gl.getUniformLocation(prog, "u_glow"),
    color: gl.getUniformLocation(prog, "u_color"),
  };
  return true;
}

function drawAurora() {
  if (!glProgram) return drawWave();
  gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  gl.useProgram(glProgram);
  gl.uniform2f(glUniforms.res, glCanvas.width, glCanvas.height);
  const mx = state.pointer.active ? state.pointer.x / W : 0.5;
  const my = state.pointer.active ? 1 - state.pointer.y / H : 0.5;
  gl.uniform2f(glUniforms.mouse, mx * glCanvas.width, my * glCanvas.height);
  gl.uniform1f(glUniforms.time, state.time * state.speed);
  gl.uniform1f(glUniforms.glow, state.glow);
  const c = state.color.rgb;
  gl.uniform3f(glUniforms.color, c[0] / 255, c[1] / 255, c[2] / 255);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  ctx.drawImage(glCanvas, 0, 0, W, H);
}

function setMode(mode) {
  if (!MODE_NAMES[mode]) mode = "network";
  state.mode = mode;
  $("mode-label").textContent = MODE_NAMES[mode] || mode.toUpperCase();
  document.querySelectorAll(".mode").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  clearSolid();
  if (mode === "flow") initParticles();
}

document.querySelectorAll(".mode").forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

$("density").addEventListener("input", (e) => {
  state.density = Number(e.target.value) / 100;
  initParticles();
});
$("speed").addEventListener("input", (e) => {
  state.speed = Number(e.target.value) / 100;
});
$("glow").addEventListener("input", (e) => {
  state.glow = Number(e.target.value) / 100;
});

const colorWrap = $("color-wrap");
const palettePop = $("palette-pop");
function togglePalette(force) {
  const open = typeof force === "boolean" ? force : !palettePop.classList.contains("open");
  palettePop.classList.toggle("open", open);
  $("btn-color").setAttribute("aria-expanded", String(open));
}
$("btn-color").addEventListener("click", (e) => {
  e.stopPropagation();
  togglePalette();
});
document.querySelectorAll(".swatch").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyColor(btn.dataset.color);
    togglePalette(false);
  });
});
$("color-picker").addEventListener("input", (e) => applyColor(e.target.value));
document.addEventListener("click", (e) => {
  if (!colorWrap.contains(e.target)) togglePalette(false);
});

$("btn-pause").addEventListener("click", (e) => {
  state.paused = !state.paused;
  e.target.textContent = state.paused ? "继续" : "暂停";
});

$("btn-shot").addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = `edge-render-${state.mode}-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
});

window.addEventListener("pointermove", (e) => {
  state.pointer.x = e.clientX;
  state.pointer.y = e.clientY;
  state.pointer.active = true;
});
window.addEventListener("pointerleave", () => {
  state.pointer.active = false;
});
window.addEventListener("resize", resize);

window.addEventListener("keydown", (e) => {
  const keys = ["network", "flow", "tunnel", "wave", "aurora"];
  if (e.key >= "1" && e.key <= "5") setMode(keys[Number(e.key) - 1]);
  if (e.code === "Space") {
    e.preventDefault();
    $("btn-pause").click();
  }
  if (e.key.toLowerCase() === "s") $("btn-shot").click();
  if (e.key.toLowerCase() === "c") togglePalette();
});

let last = performance.now();
let fpsEma = 60;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  fpsEma = fpsEma * 0.9 + (1 / Math.max(dt, 0.001)) * 0.1;
  $("fps").textContent = String(Math.round(fpsEma));

  if (!state.paused) {
    state.time += dt;
    if (state.mode === "network") drawNetwork(dt);
    else if (state.mode === "flow") drawFlow(dt);
    else if (state.mode === "tunnel") drawTunnel();
    else if (state.mode === "wave") drawWave();
    else drawAurora();
  }
  requestAnimationFrame(frame);
}

async function loadEdge() {
  try {
    const res = await fetch("/api/health", { headers: { Accept: "application/json" } });
    const data = await res.json();
    $("edge").textContent = data.colo || "EDGE";
  } catch {
    $("edge").textContent = "LOCAL";
  }
}

const params = new URLSearchParams(location.search);
let savedColor = "#00CED6";
try { savedColor = localStorage.getItem("edge-render-color") || savedColor; } catch {}
applyColor(params.get("color") || savedColor, false);
resize();
initGL();
setMode(params.get("mode") || "network");
if (params.get("palette") === "1") togglePalette(true);
loadEdge();
requestAnimationFrame(frame);
setTimeout(() => $("hint").classList.add("fade"), 6500);
