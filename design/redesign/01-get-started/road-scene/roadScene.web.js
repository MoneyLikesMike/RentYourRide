/**
 * Rent Your Ride — road scene (web reference implementation)
 *
 * This is the exact code that draws the animated road on the design canvas and on
 * ../screens/01-welcome.html. Use it as the source of truth for shapes, colours,
 * speeds and interaction when porting to React Native (see ROAD_SCENE.md).
 * The website can use it as-is.
 *
 * Usage (web):
 *   import { createRoadScene } from './roadScene.web.js';
 *   const scene = createRoadScene();
 *   scene.loop(canvasEl, (ctx, w, h, t) => scene.drawWaves(ctx, w, h, t, {
 *     top: 0.5127, carSize: 64, sunX: 0.86, sunY: 0.28, clear: [0.1, 0.9]   // Welcome screen values
 *   }));
 *   // night: add { night: true }
 */
class RoadSceneEngine {
_eng() {
  if (this.__e) return this.__e;
  let CUR = null;
  let seed = 11;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const PAL = [[58,175,169],[251,175,93],[23,37,42],[43,122,120],[58,175,169],[222,242,241]];
  const WT = [5,2.6,1.4,3,2.6,0.4];
  const pick = () => { let r = rnd() * WT.reduce((a,b)=>a+b,0), i = 0; while (r > WT[i]) { r -= WT[i]; i++; } return PAL[i]; };
  const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0]/l, v[1]/l, v[2]/l]; };
  const reduce = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function crystal(stretch) {
    const t = (1 + Math.sqrt(5)) / 2;
    let V = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(nrm);
    const F = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    const cache = {};
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (cache[k] != null) return cache[k]; V.push(nrm([(V[a][0]+V[b][0])/2, (V[a][1]+V[b][1])/2, (V[a][2]+V[b][2])/2])); return cache[k] = V.length - 1; };
    const F2 = [];
    F.forEach(([a,b,c]) => { const ab = mid(a,b), bc = mid(b,c), ca = mid(c,a); F2.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]); });
    V = V.map(v => { const r = 0.9 + rnd() * 0.16; return [v[0]*r, v[1]*r*(stretch || 1.3), v[2]*r]; });
    return { V, F: F2.map(f => ({ i: f, c: pick() })) };
  }

  function shard() {
    const n = 6, rings = [[-0.7,0.6,0.0],[-0.2,0.72,0.18],[0.35,0.7,0.05],[0.85,0.6,0.22]];
    const V = [], F = [];
    rings.forEach(([y, r, tw]) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + tw, rr = r * (0.94 + rnd() * 0.12); V.push([Math.cos(a) * rr, y, Math.sin(a) * rr]); } });
    const top = V.length; V.push([0.04, 1.75, 0.02]); const bot = V.length; V.push([-0.02, -1.35, 0]);
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = k*n+i, b = k*n+(i+1)%n, c = (k+1)*n+i, d = (k+1)*n+(i+1)%n; F.push([a,b,d],[a,d,c]); }
    const lt = (rings.length - 1) * n; for (let i = 0; i < n; i++) { F.push([lt+i, lt+(i+1)%n, top]); F.push([(i+1)%n, i, bot]); }
    return { V, F: F.map(f => ({ i: f, c: pick() })) };
  }

  function drawCrystal(ctx, cx, cy, R, time, mx, my, geo, glow) {
    const ay = time * 0.32 + mx * 0.9, ax = -0.22 + my * 0.5;
    const ca = Math.cos(ay), sa = Math.sin(ay), cb = Math.cos(ax), sb = Math.sin(ax);
    const P = geo.V.map(([x,y,z]) => { let X = x*ca + z*sa, Z = -x*sa + z*ca; const Y = y*cb - Z*sb; Z = y*sb + Z*cb; const f = 3.4 / (3.4 + Z); return [cx + X*R*f, cy - Y*R*f, Z, X, Y]; });
    if (glow !== false) {
      const g = ctx.createRadialGradient(cx, cy, R*0.2, cx, cy, R*2.1);
      g.addColorStop(0, 'rgba(58,175,169,0.38)'); g.addColorStop(0.45, 'rgba(251,175,93,0.10)'); g.addColorStop(1, 'rgba(58,175,169,0)');
      ctx.fillStyle = g; ctx.fillRect(cx - R*2.2, cy - R*2.2, R*4.4, R*4.4);
    }
    const L = nrm([-0.35, 0.55, -0.85]);
    const faces = geo.F.map(f => {
      const a = P[f.i[0]], b = P[f.i[1]], c = P[f.i[2]];
      const u = [b[3]-a[3], b[4]-a[4], b[2]-a[2]], v = [c[3]-a[3], c[4]-a[4], c[2]-a[2]];
      let n = nrm([u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]);
      const cen = [(a[3]+b[3]+c[3])/3, (a[4]+b[4]+c[4])/3, (a[2]+b[2]+c[2])/3];
      if (n[0]*cen[0] + n[1]*cen[1] + n[2]*cen[2] < 0) n = [-n[0], -n[1], -n[2]];
      return { a, b, c, z: cen[2], n, col: f.c };
    });
    faces.sort((p, q) => q.z - p.z);
    ctx.lineJoin = 'round';
    for (const f of faces) {
      const front = f.n[2] < 0;
      const lum = Math.max(0, -(f.n[0]*L[0] + f.n[1]*L[1] + f.n[2]*L[2]));
      const k = 0.5 + lum * 0.8, spec = Math.pow(lum, 7) * 0.9;
      const r = Math.min(255, f.col[0]*k + 255*spec), gg = Math.min(255, f.col[1]*k + 255*spec), bb = Math.min(255, f.col[2]*k + 255*spec);
      ctx.beginPath(); ctx.moveTo(f.a[0], f.a[1]); ctx.lineTo(f.b[0], f.b[1]); ctx.lineTo(f.c[0], f.c[1]); ctx.closePath();
      ctx.fillStyle = 'rgba(' + (r|0) + ',' + (gg|0) + ',' + (bb|0) + ',' + (front ? 0.9 : 0.2) + ')';
      ctx.fill();
      if (!front) { ctx.strokeStyle = 'rgba(58,175,169,0.18)'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    ctx.beginPath();
    for (const f of faces) { if (f.n[2] >= 0) continue; ctx.moveTo(f.a[0], f.a[1]); ctx.lineTo(f.b[0], f.b[1]); ctx.lineTo(f.c[0], f.c[1]); ctx.closePath(); }
    ctx.save(); ctx.shadowColor = 'rgba(58,175,169,0.9)'; ctx.shadowBlur = 8; ctx.strokeStyle = 'rgba(222,242,241,0.55)'; ctx.lineWidth = 1.1; ctx.stroke(); ctx.restore();
    for (const f of faces) { if (f.n[2] < -0.93) { ctx.fillStyle = 'rgba(254,255,255,0.9)'; ctx.beginPath(); ctx.arc(f.a[0], f.a[1], 1.6, 0, 7); ctx.fill(); } }
  }

  function makeSky(w, h) {
    const bld = []; let x = -10;
    while (x < w + 20) { const bw = 14 + rnd() * 34, bh = 18 + rnd() * (h * 0.16); bld.push({ x, w: bw, h: bh, win: Array.from({ length: Math.floor(bh / 9) }, () => rnd() < 0.3) }); x += bw + rnd() * 6; }
    const stars = Array.from({ length: 70 }, () => ({ x: rnd() * w, y: rnd() * h * 0.5, r: rnd() * 1.2 + 0.2, p: rnd() * 6 }));
    return { bld, stars, w, h };
  }

  function drawRoad(ctx, w, h, t, sky, opts) {
    opts = opts || {};
    const hz = h * (opts.horizon || 0.62), vx = w * (opts.vx || 0.5);
    const sg = ctx.createLinearGradient(0, 0, 0, hz);
    sg.addColorStop(0, '#17252A'); sg.addColorStop(0.7, '#1B3438'); sg.addColorStop(1, '#2B7A78');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, hz + 1);
    for (const s of sky.stars) { ctx.fillStyle = 'rgba(222,242,241,' + (0.25 + 0.35 * Math.sin(t * 1.5 + s.p)) + ')'; ctx.fillRect(s.x * w / sky.w, s.y * h / sky.h, s.r, s.r); }
    if (opts.sun !== false) {
      const sx = w * (opts.sunX || 0.7), sr = Math.min(w, h) * (opts.sunR || 0.3);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, hz); ctx.clip();
      const g = ctx.createLinearGradient(0, hz - sr, 0, hz);
      g.addColorStop(0, '#FBAF5D'); g.addColorStop(0.55, '#FBAF5D'); g.addColorStop(1, '#3AAFA9');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, hz, sr, Math.PI, 0); ctx.fill();
      ctx.fillStyle = sg;
      for (let i = 0; i < 9; i++) { const yy = hz - sr * 0.55 + ((i * 16 + t * 12) % (sr * 0.62)); const th = 1.5 + (yy - (hz - sr * 0.55)) / (sr * 0.62) * 7; ctx.fillRect(sx - sr, yy, sr * 2, th); }
      ctx.restore();
      const hg = ctx.createRadialGradient(sx, hz, sr * 0.5, sx, hz, sr * 2.2); hg.addColorStop(0, 'rgba(251,175,93,0.18)'); hg.addColorStop(1, 'rgba(251,175,93,0)');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, w, hz);
    }
    ctx.fillStyle = '#17252A';
    for (const b of sky.bld) { const bx = b.x * w / sky.w, bw = b.w * w / sky.w; ctx.fillRect(bx, hz - b.h, bw, b.h); b.win.forEach((on, i) => { if (on && Math.sin(t * 0.7 + i + bx) > -0.6) { ctx.fillStyle = i % 3 ? 'rgba(251,175,93,0.75)' : 'rgba(58,175,169,0.7)'; ctx.fillRect(bx + 3 + (i % 2) * (bw / 2 - 2), hz - b.h + 4 + i * 8, 2.4, 2.4); ctx.fillStyle = '#17252A'; } }); }
    const gg = ctx.createLinearGradient(0, hz, 0, h); gg.addColorStop(0, '#1B3438'); gg.addColorStop(1, '#17252A');
    ctx.fillStyle = gg; ctx.fillRect(0, hz, w, h - hz);
    ctx.strokeStyle = 'rgba(58,175,169,0.28)'; ctx.lineWidth = 1;
    for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(vx, hz); ctx.lineTo(vx + i * w * 0.16, h); ctx.stroke(); }
    const sp = (t * 0.55) % 1;
    for (let i = 0; i < 14; i++) { const z = (i + 1 - sp) / 14; const yy = hz + (h - hz) * Math.pow(z, 2.4); ctx.strokeStyle = 'rgba(58,175,169,' + (0.06 + z * 0.3) + ')'; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke(); }
    const rw = w * 0.36;
    ctx.fillStyle = 'rgba(23,37,42,0.85)'; ctx.beginPath(); ctx.moveTo(vx - 4, hz); ctx.lineTo(vx + 4, hz); ctx.lineTo(vx + rw, h); ctx.lineTo(vx - rw, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(58,175,169,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(vx - 4, hz); ctx.lineTo(vx - rw, h); ctx.moveTo(vx + 4, hz); ctx.lineTo(vx + rw, h); ctx.stroke();
    for (let i = 0; i < 12; i++) { const z0 = ((i / 12) + t * 0.5) % 1, z1 = Math.min(1, z0 + 0.035); const y0 = hz + (h - hz) * Math.pow(z0, 2.4), y1 = hz + (h - hz) * Math.pow(z1, 2.4); const w0 = 1 + z0 * 7; ctx.fillStyle = 'rgba(251,175,93,' + (0.25 + z0 * 0.75) + ')'; ctx.beginPath(); ctx.moveTo(vx - w0 / 2, y0); ctx.lineTo(vx + w0 / 2, y0); ctx.lineTo(vx + w0 / 2 * 1.2, y1); ctx.lineTo(vx - w0 / 2 * 1.2, y1); ctx.fill(); }
    for (let k = 0; k < 5; k++) {
      const dir = k % 2 ? 1 : -1, z = ((k * 0.21 + t * (0.18 + k * 0.03) * (dir > 0 ? 1 : 0.7)) % 1), zz = dir > 0 ? z : 1 - z;
      const yy = hz + (h - hz) * Math.pow(zz, 2.4), off = (dir > 0 ? 0.5 : -0.5) * rw * Math.pow(zz, 2.4), s = 1 + zz * 6;
      ctx.fillStyle = dir > 0 ? 'rgba(194,65,45,0.9)' : 'rgba(222,242,241,0.95)';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10 * zz + 2;
      ctx.beginPath(); ctx.arc(vx + off - s * 1.6, yy, s * 0.6, 0, 7); ctx.arc(vx + off + s * 1.6, yy, s * 0.6, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawOrbit(ctx, cx, cy, R, t, parts) {
    for (const p of parts) {
      const a = p.a + t * (0.25 + p.s * 0.03), x = cx + Math.cos(a) * R * (1.25 + p.s * 0.08), z = Math.sin(a), y = cy + z * R * 0.28 + Math.sin(t + p.rot) * 8 - R * 0.1 + (p.s - 5) * 6;
      const sz = p.r * (0.7 + (z + 1) * 0.35), al = 0.45 + (z + 1) * 0.27;
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + t * p.vr * 3);
      ctx.fillStyle = 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + al + ')';
      ctx.beginPath(); ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.9, sz * 0.7); ctx.lineTo(-sz * 0.8, sz * 0.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(222,242,241,' + al * 0.6 + ')'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.restore();
    }
  }


  const hsh = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  function puff(ctx, x, y, s, a) {
    // one solid silhouette: flat rounded base + three domes, each its own closed sub-path (no seams)
    const bw = s * 3.3, bh = s * 0.95, bx = x - bw / 2, by = y + s * 0.05;
    const domes = [[x - s * 0.82, y + s * 0.1, s * 0.62], [x + s * 0.05, y - s * 0.28, s * 0.9], [x + s * 0.9, y + s * 0.08, s * 0.68]];
    const shape = () => {
      ctx.beginPath();
      const r = bh / 2;
      ctx.moveTo(bx + r, by); ctx.lineTo(bx + bw - r, by); ctx.arc(bx + bw - r, by + r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(bx + r, by + bh); ctx.arc(bx + r, by + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
      for (const [cx, cy, cr] of domes) { ctx.moveTo(cx + cr, cy); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.closePath(); }
    };
    ctx.save(); ctx.globalAlpha = a;
    const top = y - s * 1.2, bot = by + bh;
    const g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, '#FEFFFF'); g.addColorStop(0.62, '#FEFFFF'); g.addColorStop(1, '#E6F5F4');
    ctx.shadowColor = 'rgba(23,37,42,0.10)'; ctx.shadowBlur = s * 0.5; ctx.shadowOffsetY = s * 0.12;
    shape(); ctx.fillStyle = g; ctx.fill('nonzero');
    ctx.restore();
  }
  function drawSky(ctx, w, h, t, o, top, H, scroll) {
    const S = top; if (S < 20) return;
    const mx = CUR ? CUR.__mx : 0;
    const r = o.sunR != null ? o.sunR : Math.max(13, Math.min(42, S * 0.11));
    const sx = w * (o.sunX != null ? o.sunX : 0.84) - mx * 10, sy = Math.max(r * 1.6, S * (o.sunY != null ? o.sunY : 0.58));
    if (o.night) {
      const n = Math.round(Math.max(14, Math.min(170, w * S / 2400)));
      for (let i = 0; i < n; i++) {
        const x = ((hsh(i) * w - mx * 5 * (0.4 + hsh(i + 7))) % w + w) % w, y = 4 + hsh(i + 3) * (S * 0.95 - 4);
        if (Math.hypot(x - sx, y - sy) < r * 2.4) continue;
        const sz = 0.6 + hsh(i + 5) * 1.25, a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (0.7 + hsh(i + 9) * 2.4) + i * 1.7));
        ctx.globalAlpha = a; ctx.fillStyle = i % 11 === 0 ? '#FBAF5D' : '#FEFFFF';
        ctx.beginPath(); ctx.arc(x, y, sz, 0, 7); ctx.fill();
        if (sz > 1.6) { ctx.globalAlpha = a * 0.5; ctx.fillRect(x - sz * 2.4, y - 0.4, sz * 4.8, 0.8); ctx.fillRect(x - 0.4, y - sz * 2.4, 0.8, sz * 4.8); }
      }
      ctx.globalAlpha = 1;
      const cyc = 8, k = Math.floor(t / cyc), p = (t % cyc) / 1.2;
      if (p < 1) {
        const x0 = w * (0.12 + 0.45 * hsh(k + 40)), y0 = S * (0.1 + 0.25 * hsh(k + 41)), L = Math.min(w, S) * 0.5;
        const hx = x0 + p * L, hy = y0 + p * L * 0.38, tl = L * 0.35;
        const g = ctx.createLinearGradient(hx - tl, hy - tl * 0.38, hx, hy);
        g.addColorStop(0, 'rgba(254,255,255,0)'); g.addColorStop(1, 'rgba(254,255,255,' + (0.9 * Math.sin(p * Math.PI)) + ')');
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx - tl, hy - tl * 0.38); ctx.lineTo(hx, hy); ctx.stroke();
      }
      ctx.save(); ctx.beginPath(); ctx.rect(-10, -10, w + 20, h + 20); ctx.arc(sx + r * 0.52, sy - r * 0.34, r * 0.88, 0, 7); ctx.clip('evenodd');
      ctx.fillStyle = '#DEF2F1'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(43,122,120,0.16)';
      [[-0.5, 0.25, 0.16], [-0.15, 0.62, 0.11], [-0.66, -0.12, 0.09]].forEach(([dx, dy, rr]) => { ctx.beginPath(); ctx.arc(sx + dx * r, sy + dy * r, rr * r, 0, 7); ctx.fill(); });
      ctx.restore();
      const gl = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 3.4);
      gl.addColorStop(0, 'rgba(222,242,241,0.20)'); gl.addColorStop(1, 'rgba(222,242,241,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, r * 3.4, 0, 7); ctx.fill();
      return;
    }
    const pr = r * (2.7 + 0.25 * Math.sin(t * 1.4));
    const gl = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, pr);
    gl.addColorStop(0, 'rgba(251,175,93,0.38)'); gl.addColorStop(1, 'rgba(251,175,93,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, pr, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.18); ctx.strokeStyle = 'rgba(251,175,93,0.55)'; ctx.lineWidth = Math.max(2, r * 0.11); ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, l0 = r * 1.32, l1 = r * (i % 2 ? 1.58 : 1.75); ctx.beginPath(); ctx.moveTo(Math.cos(a) * l0, Math.sin(a) * l0); ctx.lineTo(Math.cos(a) * l1, Math.sin(a) * l1); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#FBAF5D'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(254,255,255,0.28)'; ctx.beginPath(); ctx.arc(sx - r * 0.28, sy - r * 0.3, r * 0.42, 0, 7); ctx.fill();
    puff(ctx, sx - r * 0.5 + Math.sin(t * 0.32) * r * 1.2, sy + r * 0.62, r * 0.62, 0.96);
    const cs = Math.max(9, Math.min(30, H * 0.085)), n = Math.ceil(w / 210) + 2, span = w + cs * 8, cl = o.clear;
    for (let i = 0; i < n; i++) {
      const x = (((i / n) * span + hsh(i + 20) * 70 - scroll * 0.16 - mx * 14) % span + span) % span - cs * 3;
      const y = top - H * 0.035 + hsh(i + 30) * H * 0.05, s = cs * (0.75 + hsh(i + 31) * 0.5);
      let a = 0.95;
      if (cl) { const fx = x / w; a *= Math.min(1, Math.max(0, (cl[0] - fx) / 0.07, (fx - cl[1]) / 0.07)); }
      if (a > 0.01) puff(ctx, x, y, s, a);
    }
  }
  function waveY(x, w, base, amp, k, ph) { return base + Math.sin(x / w * Math.PI * 2 * k + ph) * amp + Math.sin(x / w * Math.PI * 2 * k * 2.3 + ph * 1.7) * amp * 0.35; }
  function drawWaves(ctx, w, h, t, o) {
    o = o || {}; const NM = { '#DEF2F1': '#1B3438', '#2B7A78': '#24403F', '#FEFFFF': '#DEF2F1', '#3AAFA9': '#2B7A78' }; const cc = (x) => (o.night && NM[x]) || x;
    const top = h * (o.top != null ? o.top : 0.45), H = h - top, sp = o.speed || 1;
    const U = Math.min(Math.max(w, 360), 760), scroll = t * U * 0.11 * sp;
    const wave = (x, b, a, k, ph, par) => {
      const X = (x + scroll * par + (CUR ? CUR.__mx : 0) * 46 * par) / U * Math.PI * 2 * k + ph;
      return top + H * b + H * a * (Math.sin(X) + 0.45 * Math.sin(X * 2.1 + 1.7) + 0.16 * Math.sin(X * 3.4 + 0.4));
    };
    const fillUnder = (c, f) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-2, h + 2); for (let x = -2; x <= w + 4; x += 3) ctx.lineTo(x, f(x)); ctx.lineTo(w + 4, h + 2); ctx.closePath(); ctx.fill(); };
    const band = (c, b, a, k, ph, par) => fillUnder(c, (x) => wave(x, b, a, k, ph, par));
    if (o.sky !== false) drawSky(ctx, w, h, t, o, top, H, scroll);
    band(cc('#DEF2F1'), 0.08, 0.12, 0.55, 0.0, 0.40);
    band(cc('#FBAF5D'), 0.208, 0.10, 0.62, 4.0, 0.80);
    band(cc('#2B7A78'), 0.255, 0.10, 0.62, 4.0, 0.80);
    // road: constant-width white band; the ground scrolls left under a parked car
    const rw = Math.max(14, H * 0.15), ry = (x) => wave(x, 0.46, 0.075, 0.5, 1.0, 1);
    fillUnder(cc('#DEF2F1'), (x) => ry(x) - Math.max(3, rw * 0.16));
    fillUnder(cc('#FEFFFF'), ry);
    if (o.road !== false) {
      const dash = Math.max(10, rw * 0.7), per = dash * 1.9, off = scroll % per;
      ctx.save(); ctx.strokeStyle = o.night ? '#FBAF5D' : '#3AAFA9'; ctx.lineWidth = Math.max(2, rw * 0.09); ctx.lineCap = 'round';
      for (let x0 = -off - per; x0 < w + per; x0 += per) {
        ctx.beginPath(); for (let x = x0; x <= x0 + dash; x += 2) { const y = ry(x) + rw * 0.5; x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
      }
      ctx.restore();
    }
    fillUnder(cc('#2B7A78'), (x) => ry(x) + rw);
    band(cc('#3AAFA9'), 0.74, 0.07, 0.8, 3.0, 1.25);
    band(cc('#DEF2F1'), 0.92, 0.05, 0.66, 5.2, 1.45);
    if (o.road !== false && o.car !== false) {
      const cx = w * (o.carX != null ? o.carX : (w > 700 ? 0.3 : 0.42));
      const cy = ry(cx) + rw * 0.5, ang = Math.atan2(ry(cx + 8) - ry(cx - 8), 16);
      const cs = o.carSize || Math.min(w, h) * 0.12;
      const ht = CUR && CUR.__hop > 0 ? (performance.now() - CUR.__hop) / 1000 : 9, hop = ht < 0.55 ? -Math.sin(ht / 0.55 * Math.PI) * cs * 0.22 : 0;
      drawCar(ctx, cx, cy + 2 + hop, cs, ang + (hop ? -0.06 * Math.sin(ht / 0.55 * Math.PI) : 0), t, scroll / (10.5 * cs / 100));
    }
  }
  function drawCar(ctx, x, y, s, ang, t, spin) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang || 0); ctx.scale(s / 100, s / 100);
    ctx.translate(0, Math.sin(t * 5) * 0.45);
    ctx.fillStyle = 'rgba(23,37,42,0.16)'; ctx.beginPath(); ctx.ellipse(2, 1, 50, 4, 0, 0, 7); ctx.fill();
    const body = [[-50,-9],[-51,-18],[-32,-23],[-14,-30],[12,-31],[38,-19],[50,-15],[52,-10],[50,-6],[-46,-6]];
    ctx.beginPath(); body.forEach(([px,py],i)=> i?ctx.lineTo(px,py):ctx.moveTo(px,py)); ctx.closePath();
    ctx.fillStyle = '#2B7A78'; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = '#3AAFA9'; ctx.beginPath(); ctx.moveTo(-60,-15); ctx.lineTo(60,-11); ctx.lineTo(60,0); ctx.lineTo(-60,0); ctx.fill(); ctx.restore();
    ctx.beginPath(); body.forEach(([px,py],i)=> i?ctx.lineTo(px,py):ctx.moveTo(px,py)); ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#17252A'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-26,-23); ctx.lineTo(-13,-28.5); ctx.lineTo(9,-29); ctx.lineTo(30,-20); ctx.closePath(); ctx.fillStyle = '#FEFFFF'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2,-29); ctx.lineTo(-4,-22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-40,-16.5); ctx.lineTo(40,-14); ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#FEFFFF'; ctx.beginPath(); ctx.moveTo(42,-15); ctx.lineTo(50,-14); ctx.lineTo(47,-11); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#FBAF5D'; ctx.fillRect(-50,-17,4,4);
    for (const wx of [-29, 31]) { ctx.save(); ctx.translate(wx, -6); ctx.fillStyle = '#17252A'; ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, 7); ctx.fill(); ctx.rotate(spin != null ? spin : t * 10); ctx.strokeStyle = '#2B7A78'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 5); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }
  function makePts(n, w, h) { return Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, vx: (rnd() - 0.5) * 0.25, vy: (rnd() - 0.5) * 0.25 })); }
  function drawPts(ctx, w, h, pts, color) {
    for (const p of pts) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > w) p.vx *= -1; if (p.y < 0 || p.y > h) p.vy *= -1; }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y); if (d < 120) { ctx.strokeStyle = 'rgba(' + color + ',' + (0.22 * (1 - d / 120)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke(); } }
    for (const p of pts) { ctx.fillStyle = 'rgba(' + color + ',0.7)'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); }
  }

  function makeBurst(n) { return Array.from({ length: n }, () => { const a = rnd() * Math.PI * 2, s = 2 + rnd() * 6; return { a, s, r: 4 + rnd() * 9, rot: rnd() * 6, vr: (rnd() - 0.5) * 0.3, c: pick() }; }); }
  function drawBurst(ctx, cx, cy, parts, t) {
    const T = t % 4.2; if (T > 3.2) return;
    for (const p of parts) {
      const d = p.s * T * 60 * (1 - T * 0.12), x = cx + Math.cos(p.a) * d, y = cy + Math.sin(p.a) * d + T * T * 40;
      const al = Math.max(0, 1 - T / 3.2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + p.vr * T * 30);
      ctx.fillStyle = 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + al + ')';
      ctx.beginPath(); ctx.moveTo(0, -p.r); ctx.lineTo(p.r * 0.9, p.r * 0.7); ctx.lineTo(-p.r * 0.8, p.r * 0.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  const loop = (el, draw) => {
    if (!el || el.__loop) return;
    el.__loop = true; el.__mx = 0; el.__tx = 0; el.__hop = -1;
    if (typeof window !== 'undefined' && window.addEventListener) {
      const mv = (ev) => { const r = el.getBoundingClientRect(); if (!r.width) return; const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height; el.__tx = (y < -0.8 || y > 1.8) ? 0 : Math.max(-1, Math.min(1, x * 2 - 1)); };
      const dn = (ev) => { const r = el.getBoundingClientRect(); if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top - 40 && ev.clientY <= r.bottom) el.__hop = performance.now(); };
      window.addEventListener('pointermove', mv, { passive: true }); window.addEventListener('pointerdown', dn, { passive: true });
      el.__off = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerdown', dn); };
    }
    const ctx = el.getContext('2d'); const t0 = performance.now();
    const frame = () => {
      if (!el.isConnected) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), cw = el.clientWidth, ch = el.clientHeight;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) { el.width = Math.round(cw * dpr); el.height = Math.round(ch * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
      el.__mx += (el.__tx - el.__mx) * 0.06; CUR = el;
      if (cw > 0 && ch > 0) draw(ctx, cw, ch, (performance.now() - t0) / 1000);
      if (!reduce) el.__raf = requestAnimationFrame(frame);
    };
    frame();
    (this.__els = this.__els || []).push(el);
  };
  this.__e = { crystal, shard, drawOrbit, drawWaves, drawCar, drawCrystal, makeSky, drawRoad, makePts, drawPts, makeBurst, drawBurst, loop, rnd };
  return this.__e;
}
componentWillUnmount() { (this.__els || []).forEach(el => { cancelAnimationFrame(el.__raf); el.__loop = false; if (el.__off) el.__off(); }); }
}

export function createRoadScene() {
  return new RoadSceneEngine()._eng();
}
