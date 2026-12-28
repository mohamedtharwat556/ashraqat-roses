/* أشرقت — a point-cloud bouquet.
   Geometry is generated once in JS, then drawn as glowing points in WebGL. */
(function () {
  'use strict';

  var canvas = document.getElementById('c');
  var topLine = document.querySelector('.line-top');
  var bottomLine = document.querySelector('.line-bottom');

  var uaMobile = /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(navigator.userAgent);
  var smallScreen = Math.min(window.screen.width || 999, window.screen.height || 999) < 640;
  var isMobile = uaMobile || smallScreen;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var DENS = isMobile ? 0.66 : 1.0;
  var FALL_SPAN = 2.5;

  /* ---------------- deterministic random ---------------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rnd = mulberry32(20261228);
  function rr(a, b) { return a + (b - a) * rnd(); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smoothstep(a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  /* ---------------- point buffer ---------------- */
  var STRIDE = 9;
  var P = [];
  var K_STATIC = 0, K_PETAL = 1, K_DUST = 2;

  function pt(x, y, z, r, g, b, s, seed, kind) {
    P.push(x, y, z, clamp01(r), clamp01(g), clamp01(b), s, seed, kind);
  }

  /* ---------------- roses ---------------- */
  function addRose(cx, cy, cz, R, base, count, spin, lean, lx, lz) {
    var shells = 8;
    var perShell = Math.max(70, Math.round(count / shells));
    var ca = Math.cos(lean), sa = Math.sin(lean);

    for (var i = 0; i < shells; i++) {
      var Rl = R * (1.0 - 0.125 * i);
      var yc = R * (0.02 + 0.155 * i);
      var a0 = 0.14 + 0.13 * i;
      var a1 = 1.56 - 0.12 * i;
      var petals = 4 + 2 * i;
      var phase = spin + i * 1.15;
      var tint = 0.78 + 0.32 * (i % 2) + 0.08 * (rnd() - 0.5);

      for (var k = 0; k < perShell; k++) {
        var a = a0 + (a1 - a0) * Math.sqrt(rnd());
        var th = rnd() * 6.2831;
        var lob = 1 + 0.075 * Math.cos(petals * th + phase);
        var rad = Rl * Math.sin(a) * lob;
        var yy = yc + Rl * Math.cos(a) * 0.94;

        var px = rad * Math.cos(th);
        var pz = rad * Math.sin(th);

        var par = px * lx + pz * lz;
        var perpX = px - lx * par, perpZ = pz - lz * par;
        var par2 = par * ca - yy * sa;
        var y2 = par * sa + yy * ca;

        var rim = smoothstep(0.55, 1.5, a);
        var edge = Math.pow(rim, 4.0);                    /* bright petal lip */
        var lobe = 0.80 + 0.34 * (0.5 + 0.5 * Math.cos(petals * th + phase));
        var shade = (0.14 + 0.62 * rim + 1.05 * edge) * tint * lobe * (0.90 + 0.16 * rnd());
        pt(cx + lx * par2 + perpX, cy + y2, cz + lz * par2 + perpZ,
           base[0] * shade, base[1] * shade, base[2] * shade,
           rr(0.0072, 0.0125), rnd(), K_STATIC);
      }
    }

    /* dark heart of the flower */
    var core = Math.round(70 * DENS) + 18;
    for (var m = 0; m < core; m++) {
      var a3 = rnd() * 6.2831, rad2 = R * 0.18 * Math.sqrt(rnd());
      var hx = Math.cos(a3) * rad2, hz = Math.sin(a3) * rad2;
      var hy = R * (0.52 + 0.34 * rnd());
      var par3 = hx * lx + hz * lz;
      var pX = hx - lx * par3, pZ = hz - lz * par3;
      var par4 = par3 * ca - hy * sa, y4 = par3 * sa + hy * ca;
      pt(cx + lx * par4 + pX, cy + y4, cz + lz * par4 + pZ,
         base[0] * 0.18, base[1] * 0.18, base[2] * 0.18, 0.010, rnd(), K_STATIC);
    }
  }

  var RED = [0.86, 0.11, 0.13];
  var RED2 = [0.95, 0.26, 0.19];
  var GOLD = [0.97, 0.64, 0.10];
  var GOLD2 = [1.00, 0.82, 0.30];
  var BROWN = [0.56, 0.34, 0.16];
  var BROWN2 = [0.72, 0.49, 0.26];

  /* ring layout: [count, radius, y, R] */
  var RINGS = [
    [1, 0.00, 1.12, 0.350],
    [5, 0.34, 0.94, 0.335],
    [7, 0.60, 0.70, 0.325],
    [8, 0.84, 0.42, 0.315],
    [4, 0.50, 0.16, 0.305]
  ];
  var SEQ = [GOLD, RED, BROWN, RED2, GOLD2, BROWN2, RED, GOLD, BROWN, GOLD, RED, BROWN,
             GOLD2, RED2, BROWN, RED, GOLD, BROWN2, GOLD, RED, BROWN, RED2, GOLD, BROWN];
  var rosePts = Math.round(1300 * DENS);
  var roseIdx = 0;

  for (var ri = 0; ri < RINGS.length; ri++) {
    var ring = RINGS[ri];
    var n = ring[0], rad = ring[1], yy = ring[2], R = ring[3];
    for (var j = 0; j < n; j++) {
      var ang = (j / n) * 6.2831 + ri * 0.9;
      var fx = Math.cos(ang) * rad;
      var fz = Math.sin(ang) * rad * 0.92;
      var len = Math.sqrt(fx * fx + fz * fz) || 1;
      var lean = 0.05 + 0.34 * Math.min(1, len / 0.85);
      addRose(fx, yy, fz, R, SEQ[roseIdx % SEQ.length], rosePts, rnd() * 6.2831,
              lean, fx / len, fz / len);
      roseIdx++;
    }
  }

  /* ---------------- leaves ---------------- */
  function addLeaf(angle, radius, yBase, length, width, droop) {
    var dx = Math.cos(angle), dz = Math.sin(angle);
    var sx = -Math.sin(angle), sz = Math.cos(angle);
    var n = Math.round(420 * DENS) + 70;
    for (var i = 0; i < n; i++) {
      var s = rnd();
      var w = rnd() * 2 - 1;
      var prof = Math.sin(Math.PI * Math.pow(s, 0.68));
      var off = w * width * prof * 0.5;
      var along = radius + s * length;
      var x = dx * along + sx * off;
      var z = dz * along + sz * off;
      var y = yBase - droop * s * s * length * 0.62 + Math.abs(w) * 0.06 * prof + 0.05 * prof;
      var rib = 1 - Math.min(1, Math.abs(w) * 3.4);
      var sh = (0.38 + 0.55 * prof + 0.14 * (rnd() - 0.5)) * (0.85 + 0.35 * rib);
      pt(x, y, z, 0.055 * sh, 0.158 * sh, 0.074 * sh, rr(0.0078, 0.0118), rnd(), K_STATIC);
    }
  }

  addLeaf(-2.50, 0.46, 0.14, 0.42, 0.34, 0.55);
  addLeaf(-2.95, 0.50, 0.04, 0.38, 0.30, 0.60);
  addLeaf(-0.60, 0.48, 0.10, 0.40, 0.32, 0.60);
  addLeaf(0.60, 0.50, 0.06, 0.40, 0.32, 0.60);
  addLeaf(2.45, 0.46, 0.12, 0.42, 0.33, 0.55);
  addLeaf(2.95, 0.50, 0.02, 0.38, 0.29, 0.60);

  for (var st = 0; st < 10; st++) {
    var ang2 = st / 10 * 6.2831 + 0.35;
    var n2 = Math.round(90 * DENS) + 26;
    for (var q = 0; q < n2; q++) {
      var u2 = rnd();
      var rad3 = 0.44 + 0.22 * rnd();
      pt(Math.cos(ang2) * rad3, 0.34 - u2 * 0.24, Math.sin(ang2) * rad3,
         0.09, 0.24, 0.12, 0.009, rnd(), K_STATIC);
    }
  }

  /* ---------------- paper wrap: pleated cone ---------------- */
  (function addWrap() {
    var yTop = 0.34, yBot = -0.86, rTop = 0.70, rBot = 0.085;
    var pleats = 13;
    var n = Math.round(11000 * DENS);
    var perPleat = Math.round(n / pleats);

    for (var p = 0; p < pleats; p++) {
      for (var k = 0; k < perPleat; k++) {
        var v = Math.pow(rnd(), 0.72);
        var u = rnd();
        var a = (p + u) / pleats * 6.2831 + 0.06;
        var y = yTop + (yBot - yTop) * v;
        var rad = rTop + (rBot - rTop) * Math.pow(v, 0.90);
        rad *= 1 + 0.075 * Math.sin(Math.PI * Math.min(1, v * 0.9));

        var crease = Math.cos((u - 0.5) * Math.PI);        /* 1 at pleat edges */
        rad -= 0.030 * (1 - crease) * (0.35 + 0.65 * v);   /* fold dips inward */

        var topEdge = v < 0.03 ? 1.0 : 0.0;
        var shade = (0.30 + 0.30 * crease) * (0.42 + 0.62 * (1 - v));
        shade += topEdge * 0.22;
        var warm = 0.20 * Math.max(0, Math.cos(a - 1.5));
        pt(Math.cos(a) * rad, y, Math.sin(a) * rad,
           0.92 * shade + warm * 0.10, 0.84 * shade + warm * 0.06, 0.68 * shade + warm * 0.02,
           rr(0.0072, 0.0108), rnd(), K_STATIC);
      }
    }
  })();

  /* ---------------- ribbon bow ---------------- */
  var PINK = [0.95, 0.60, 0.71];
  (function addBow() {
    var cy = -0.85, cz = 0.05;
    for (var li = 0; li < 2; li++) {
      var sign = li === 0 ? -1 : 1;
      var n = Math.round(2600 * DENS);
      for (var i = 0; i < n; i++) {
        var a = rnd() * 6.2831;
        var rx = 0.165, ry = 0.115;
        var ex = Math.cos(a) * rx + 0.135;
        var ey = Math.sin(a) * ry;
        var w = rnd() * 2 - 1;
        /* ribbon width across the loop */
        var nx = Math.cos(a) * ry, ny = Math.sin(a) * rx;
        var nl = Math.sqrt(nx * nx + ny * ny) || 1;
        nx /= nl; ny /= nl;
        var off = w * 0.050;
        var px = sign * ex * 0.98 + nx * off;
        var py = cy + ey + ny * off;
        var pz = cz + (ex - 0.135) * 0.85 * sign + off * 0.25;
        var sh = (0.55 + 0.55 * (1 - Math.abs(w))) * (0.75 + 0.45 * (0.5 + 0.5 * Math.cos(a * 2)));
        pt(px, py, pz, PINK[0] * sh, PINK[1] * sh, PINK[2] * sh,
           rr(0.0072, 0.0112), rnd(), K_STATIC);
      }
      var nt = Math.round(1300 * DENS);
      for (var j = 0; j < nt; j++) {
        var t = Math.pow(rnd(), 0.85);
        var tx = sign * (0.03 + 0.05 + 0.13 * t * t) + sign * 0.016 * Math.sin(t * 5.2);
        var ty = cy - 0.04 - t * 0.30;
        var tz = cz + 0.03 * Math.sin(t * 3.4);
        var ww = 0.030 * (1 - 0.30 * t) * (1 - 0.80 * Math.max(0, t - 0.88) / 0.12);
        var s2 = rnd() * 2 - 1;
        var sh2 = 0.50 + 0.55 * (1 - Math.abs(s2)) + 0.08 * (rnd() - 0.5);
        pt(tx + s2 * ww, ty + (rnd() - 0.5) * 0.012, tz + (rnd() - 0.5) * 0.018,
           PINK[0] * sh2, PINK[1] * sh2, PINK[2] * sh2, rr(0.0072, 0.0108), rnd(), K_STATIC);
      }
    }
    var nk = Math.round(1100 * DENS);
    for (var m = 0; m < nk; m++) {
      var u = rnd() * 2 - 1, th = rnd() * 6.2831;
      var rad = Math.sqrt(1 - u * u);
      var kx = Math.cos(th) * rad * 0.050, ky = u * 0.042, kz = Math.sin(th) * rad * 0.045;
      var sh3 = 0.42 + 0.45 * (0.5 + 0.5 * u) + 0.08 * (rnd() - 0.5);
      pt(kx, cy + ky, cz + kz, PINK[0] * sh3, PINK[1] * sh3, PINK[2] * sh3,
         rr(0.0080, 0.0120), rnd(), K_STATIC);
    }
  })();

  /* ---------------- drifting petals (sprites) ---------------- */
  var PETAL_COLOURS = [
    [0.92, 0.18, 0.19], [1.00, 0.74, 0.20], [0.60, 0.36, 0.18], [0.96, 0.60, 0.70]
  ];
  (function addPetals() {
    var count = Math.round(30 * DENS) + 8;
    for (var i = 0; i < count; i++) {
      var px = rr(-0.95, 0.95);
      var pz = rr(-0.30, 0.95);
      var phase = rnd() * FALL_SPAN;
      var col = PETAL_COLOURS[(rnd() * PETAL_COLOURS.length) | 0];
      var sh = 0.85 + 0.25 * rnd();
      pt(px, phase, pz, col[0] * sh, col[1] * sh, col[2] * sh,
         rr(0.026, 0.043), rnd(), K_PETAL);
    }
  })();

  /* ---------------- background dust ---------------- */
  (function addDust() {
    var n = Math.round(240 * DENS) + 50;
    for (var i = 0; i < n; i++) {
      var x = rr(-2.0, 2.0), y = rr(-1.7, 1.7), z = rr(-1.4, 0.4);
      var sh = 0.16 + 0.24 * rnd();
      pt(x, y, z, 0.95 * sh, 0.72 * sh, 0.48 * sh, rr(0.005, 0.009), rnd(), K_DUST);
    }
  })();

  var TOTAL = P.length / STRIDE;
  var DATA = new Float32Array(P);
  P = null;

  /* ================= state ================= */
  var yaw = 0, pitch = 0, yawTarget = 0, pitchTarget = 0;
  var yawIdle = 0, t = 0, last = 0, running = true;
  var zoom = 1, intro = 0;
  var renderScale = 1;
  var camZ = 4.2, fov = 0.92, aspect = 1, pxScale = 800, shiftY = 0, glowY = 0.5, shadowY = 0.2;
  var pointerActive = false;
  var gl = null, ctx2d = null;

  try {
    gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    }) || canvas.getContext('experimental-webgl');
  } catch (e) { gl = null; }

  var BOX = { halfW: 1.21, halfH: 1.34 };

  if (gl) initGL(); else init2D();

  /* ================= WebGL ================= */
  function initGL() {
    var vs = [
      'precision highp float;',
      'attribute vec3 a_pos;',
      'attribute vec3 a_col;',
      'attribute float a_size;',
      'attribute float a_seed;',
      'attribute float a_kind;',
      'uniform float u_time, u_yaw, u_pitch, u_camZ, u_fov, u_aspect, u_pxScale, u_zoom, u_sizeMul, u_alphaMul, u_fallSpan, u_shiftY;',
      'varying vec3 v_col;',
      'varying float v_a;',
      'varying float v_ang;',
      'varying float v_kind;',
      'void main() {',
      '  vec3 p = a_pos;',
      '  float alpha = 1.0;',
      '  v_ang = 0.0;',
      '  v_kind = a_kind;',
      '  if (a_kind > 0.5 && a_kind < 1.5) {',
      '    float speed = 0.085 + 0.075 * fract(a_seed * 7.13);',
      '    float fall = mod(a_pos.y + u_time * speed, u_fallSpan);',
      '    float k = fall / u_fallSpan;',
      '    p = vec3(a_pos.x + sin(u_time * 0.62 + a_seed * 6.2831) * 0.17 * (0.4 + k),',
      '             1.42 - fall,',
      '             a_pos.z + cos(u_time * 0.45 + a_seed * 4.1) * 0.09);',
      '    alpha = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.72, 1.0, k));',
      '    v_ang = u_time * (0.9 + 2.2 * fract(a_seed * 3.1)) + a_seed * 6.2831;',
      '  } else if (a_kind > 1.5) {',
      '    alpha = 0.24 + 0.40 * (0.5 + 0.5 * sin(u_time * 0.8 + a_seed * 6.2831));',
      '  } else {',
      '    float sway = sin(u_time * 0.62 + a_pos.y * 1.7 + a_pos.x * 0.9) * 0.014;',
      '    float w = smoothstep(0.10, 1.30, a_pos.y);',
      '    p.x += sway * w;',
      '    p.z += sway * 0.55 * w;',
      '  }',
      '  p.y -= 0.16;',
      '  p *= u_zoom;',
      '  float cy = cos(u_yaw), sy = sin(u_yaw);',
      '  p = vec3(cy * p.x - sy * p.z, p.y, sy * p.x + cy * p.z);',
      '  float cp = cos(u_pitch), sp = sin(u_pitch);',
      '  p = vec3(p.x, cp * p.y - sp * p.z, sp * p.y + cp * p.z);',
      '  float depth = u_camZ - p.z;',
      '  if (depth < 0.2) {',
      '    gl_Position = vec4(3.0, 3.0, 3.0, 1.0);',
      '    gl_PointSize = 0.0;',
      '    v_col = vec3(0.0); v_a = 0.0;',
      '    return;',
      '  }',
      '  float f = 1.0 / tan(u_fov * 0.5);',
      '  gl_Position = vec4((p.x * f / u_aspect) / depth, (p.y * f) / depth + u_shiftY, 0.0, 1.0);',
      '  gl_PointSize = max(1.0, a_size * u_pxScale * u_sizeMul / depth);',
      '  float hd = length(a_pos.xz);',
      '  float ao = mix(0.46, 1.0, smoothstep(0.10, 1.05, hd));',
      '  ao = mix(1.0, ao, smoothstep(0.05, 0.55, a_pos.y));',
      '  float lit = (0.40 + 0.74 * smoothstep(-1.10, 1.30, a_pos.y)) * ao;',
      '  float dz = clamp(1.22 - (depth - u_camZ) * 0.30, 0.28, 1.22);',
      '  float near = clamp(1.0 - (depth - u_camZ) * 0.30, 0.42, 1.0);',
      '  v_col = a_col * lit * dz;',
      '  v_a = alpha * u_alphaMul * near;',
      '}'
    ].join('\n');

    var fs = [
      'precision mediump float;',
      'varying vec3 v_col;',
      'varying float v_a;',
      'varying float v_ang;',
      'varying float v_kind;',
      'void main() {',
      '  vec2 d = gl_PointCoord - vec2(0.5);',
      '  float a;',
      '  if (v_kind > 0.5 && v_kind < 1.5) {',
      '    float c = cos(v_ang), s = sin(v_ang);',
      '    vec2 e = vec2(d.x * c - d.y * s, d.x * s + d.y * c);',
      '    e.x /= 1.95;',
      '    float r = length(e) * 2.0;',
      '    if (r > 1.0) discard;',
      '    a = smoothstep(1.0, 0.35, r);',
      '  } else {',
      '    float r2 = dot(d, d);',
      '    if (r2 > 0.25) discard;',
      '    a = smoothstep(0.25, 0.02, r2);',
      '  }',
      '  float k = a * v_a;',
      '  gl_FragColor = vec4(v_col * k, k);',
      '}'
    ].join('\n');

    var bvs = [
      'precision highp float;',
      'attribute vec2 a_uv;',
      'varying vec2 v_uv;',
      'void main() { v_uv = a_uv; gl_Position = vec4(a_uv * 2.0 - 1.0, 0.0, 1.0); }'
    ].join('\n');

    var bfs = [
      'precision mediump float;',
      'varying vec2 v_uv;',
      'uniform float u_aspect;',
      'uniform vec2 u_center;',
      'uniform float u_shadowY;',
      'void main() {',
      '  vec2 uv = v_uv - u_center;',
      '  uv.x *= u_aspect;',
      '  float d = length(uv * vec2(0.92, 1.15));',
      '  vec3 base = vec3(0.026, 0.014, 0.011);',
      '  vec3 glow = vec3(0.150, 0.064, 0.028) * exp(-d * d * 5.0);',
      '  vec3 col = base + glow;',
      '  col += vec3(0.045, 0.022, 0.009) * smoothstep(0.10, -0.85, v_uv.y);',
      '  vec2 sc = v_uv - vec2(0.5, u_shadowY);',
      '  sc.x *= u_aspect;',
      '  float sd = length(sc * vec2(1.0, 2.6));',
      '  col *= 1.0 - 0.55 * exp(-sd * sd * 26.0);',
      '  col *= 1.0 - 0.62 * smoothstep(0.34, 1.00, length((v_uv - vec2(0.5)) * vec2(u_aspect, 1.0) * 1.15));',
      '  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
      '  col += (n - 0.5) * 0.010;',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    var prog = makeProgram(vs, fs);
    var bprog = makeProgram(bvs, bfs);
    if (!prog || !bprog) { init2D(); return; }

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, DATA, gl.STATIC_DRAW);

    var aPos = gl.getAttribLocation(prog, 'a_pos');
    var aCol = gl.getAttribLocation(prog, 'a_col');
    var aSize = gl.getAttribLocation(prog, 'a_size');
    var aSeed = gl.getAttribLocation(prog, 'a_seed');
    var aKind = gl.getAttribLocation(prog, 'a_kind');
    var bs = STRIDE * 4;

    var bgBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    var aUv = gl.getAttribLocation(bprog, 'a_uv');

    var U = {};
    ['u_time', 'u_yaw', 'u_pitch', 'u_camZ', 'u_fov', 'u_aspect', 'u_pxScale', 'u_zoom',
     'u_sizeMul', 'u_alphaMul', 'u_fallSpan', 'u_shiftY'].forEach(function (n) {
      U[n] = gl.getUniformLocation(prog, n);
    });
    var BU = {
      aspect: gl.getUniformLocation(bprog, 'u_aspect'),
      center: gl.getUniformLocation(bprog, 'u_center'),
      shadowY: gl.getUniformLocation(bprog, 'u_shadowY')
    };

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    window.__ashraqat = { mode: 'webgl', points: TOTAL };

    resize();
    requestAnimationFrame(loop);

    window.__ashraqatDraw = function draw() {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(bprog);
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(BU.aspect, aspect);
      gl.uniform2f(BU.center, 0.5, glowY);
      gl.uniform1f(BU.shadowY, shadowY);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, bs, 0);
      gl.enableVertexAttribArray(aCol);
      gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, bs, 12);
      gl.enableVertexAttribArray(aSize);
      gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, bs, 24);
      gl.enableVertexAttribArray(aSeed);
      gl.vertexAttribPointer(aSeed, 1, gl.FLOAT, false, bs, 28);
      gl.enableVertexAttribArray(aKind);
      gl.vertexAttribPointer(aKind, 1, gl.FLOAT, false, bs, 32);

      gl.uniform1f(U.u_time, t);
      gl.uniform1f(U.u_yaw, yaw);
      gl.uniform1f(U.u_pitch, pitch);
      gl.uniform1f(U.u_camZ, camZ);
      gl.uniform1f(U.u_fov, fov);
      gl.uniform1f(U.u_aspect, aspect);
      gl.uniform1f(U.u_pxScale, pxScale);
      gl.uniform1f(U.u_zoom, zoom);
      gl.uniform1f(U.u_fallSpan, FALL_SPAN);
      gl.uniform1f(U.u_shiftY, shiftY);

      /* bloom halo */
      gl.uniform1f(U.u_sizeMul, 6.5);
      gl.uniform1f(U.u_alphaMul, 0.017 * intro);
      gl.drawArrays(gl.POINTS, 0, TOTAL);

      /* soft mid glow */
      gl.uniform1f(U.u_sizeMul, 2.6);
      gl.uniform1f(U.u_alphaMul, 0.052 * intro);
      gl.drawArrays(gl.POINTS, 0, TOTAL);

      /* crisp core */
      gl.uniform1f(U.u_sizeMul, 1.0);
      gl.uniform1f(U.u_alphaMul, 0.82 * intro);
      gl.drawArrays(gl.POINTS, 0, TOTAL);
    };
  }

  function makeProgram(vsSrc, fsSrc) {
    var vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc); gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(vs)); return null; }
    var fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc); gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(fs)); return null; }
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
    return p;
  }

  /* ================= 2D fallback ================= */
  function init2D() {
    ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    canvas.classList.add('ready');
    window.__ashraqat = { mode: 'canvas2d', points: TOTAL };
    resize();
    requestAnimationFrame(loop);
    window.__ashraqatDraw = draw2d;
  }

  function draw2d() {
    var w = canvas.width, h = canvas.height;
    var g = ctx2d.createRadialGradient(w * 0.5, h * (1 - glowY), 0, w * 0.5, h * (1 - glowY), Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgb(52,24,11)');
    g.addColorStop(0.55, 'rgb(22,10,7)');
    g.addColorStop(1, 'rgb(9,5,4)');
    ctx2d.globalCompositeOperation = 'source-over';
    ctx2d.fillStyle = g;
    ctx2d.fillRect(0, 0, w, h);
    ctx2d.globalCompositeOperation = 'lighter';

    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var f = 1 / Math.tan(fov * 0.5);
    var half = h * 0.5;

    for (var i = 0; i < TOTAL; i++) {
      var o = i * STRIDE;
      var x = DATA[o], y = DATA[o + 1], z = DATA[o + 2];
      var kind = DATA[o + 8];
      if (kind === K_PETAL) {
        var fall = (DATA[o + 7] * FALL_SPAN + t * (0.085 + 0.075 * (DATA[o + 7] * 7.13 % 1))) % FALL_SPAN;
        y = 1.42 - fall;
        x = x + Math.sin(t * 0.62 + DATA[o + 7] * 6.2831) * 0.17;
      }
      var wx = x * zoom, wy = (y - 0.16) * zoom, wz = z * zoom;
      var x1 = cy * wx - sy * wz;
      var z1 = sy * wx + cy * wz;
      var y1 = cp * wy - sp * z1;
      var z2 = sp * wy + cp * z1;
      var depth = camZ - z2;
      if (depth < 0.25) continue;
      var sx = (x1 * f / aspect) / depth * half + w * 0.5;
      var sy2 = h * 0.5 - ((y1 * f) / depth + shiftY) * half;
      var size = Math.max(1, (DATA[o + 6] * pxScale) / depth * 0.7);
      var lit = 0.40 + 0.74 * Math.min(1, Math.max(0, (y + 1.10) / 2.40));
      ctx2d.fillStyle = 'rgba(' + ((DATA[o + 3] * lit * 255) | 0) + ',' +
        ((DATA[o + 4] * lit * 255) | 0) + ',' + ((DATA[o + 5] * lit * 255) | 0) + ',' +
        (kind === K_DUST ? 0.28 : kind === K_PETAL ? 0.7 : 0.80) + ')';
      ctx2d.fillRect(sx, sy2, size, size);
    }
    ctx2d.globalCompositeOperation = 'source-over';
  }

  /* ================= sizing ================= */
  function resize() {
    var vw = window.innerWidth || document.documentElement.clientWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    var w = Math.max(1, Math.round(vw * dpr * renderScale));
    var h = Math.max(1, Math.round(vh * dpr * renderScale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    var topRect = topLine.getBoundingClientRect();
    var botRect = bottomLine.getBoundingClientRect();
    var bandTop = topRect.bottom + 14;
    var bandBottom = botRect.top - 14;
    var bandH = Math.max(140, bandBottom - bandTop);
    var bandCenter = (bandTop + bandBottom) * 0.5;
    var bandFrac = Math.min(0.94, bandH / vh);

    aspect = vw / vh;
    var tanHalf = Math.tan(fov * 0.5);
    var needH = BOX.halfH * 2 * 1.10;
    var needW = BOX.halfW * 2 * 0.99;
    camZ = Math.max(needH / (2 * tanHalf * bandFrac), needW / (2 * tanHalf * aspect));
    pxScale = (h * 0.5) / tanHalf;
    shiftY = 1 - 2 * (bandCenter / vh);
    glowY = 1 - bandCenter / vh;
    shadowY = Math.max(0.04, glowY - 0.30);
  }

  /* ================= loop ================= */
  function loop(now) {
    if (!running) return;
    if (!last) last = now;
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    t += dt;

    intro += (1 - intro) * Math.min(1, dt * 1.35);
    if (intro > 0.999) intro = 1;

    if (!pointerActive) yawIdle += dt * (reduceMotion ? 0.02 : 0.075);

    var ease = Math.min(1, dt * 3.2);
    yaw += (yawIdle + yawTarget - yaw) * ease;
    pitch += (pitchTarget - pitch) * ease;

    var breathe = reduceMotion ? 1 : 1 + 0.008 * Math.sin(t * 0.62);
    zoom = breathe * (0.92 + 0.08 * (1 - Math.pow(1 - intro, 2)));

    if (window.__ashraqatDraw) window.__ashraqatDraw();

    if (!canvas.classList.contains('ready') && t > 0.12) {
      canvas.classList.add('ready');
      topLine.classList.add('show');
      setTimeout(function () { bottomLine.classList.add('show'); }, 420);
    }

    requestAnimationFrame(loop);
  }

  /* ================= interaction ================= */
  var maxYaw = 0.62, maxPitch = 0.28;

  function pointerMove(clientX, clientY) {
    var w = window.innerWidth || 1, h = window.innerHeight || 1;
    var nx = (clientX / w - 0.5) * 2;
    var ny = (clientY / h - 0.5) * 2;
    yawTarget = Math.max(-1, Math.min(1, nx)) * maxYaw;
    pitchTarget = -Math.max(-1, Math.min(1, ny)) * maxPitch;
    pointerActive = true;
  }

  function pointerReset() { yawTarget = 0; pitchTarget = 0; pointerActive = false; }

  if (window.PointerEvent) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      pointerMove(e.clientX, e.clientY);
    }, { passive: true });
    window.addEventListener('pointerdown', function (e) {
      pointerMove(e.clientX, e.clientY);
    }, { passive: true });
  } else {
    window.addEventListener('mousemove', function (e) { pointerMove(e.clientX, e.clientY); }, { passive: true });
  }

  window.addEventListener('touchstart', function (e) {
    if (e.touches.length) pointerMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  window.addEventListener('touchmove', function (e) {
    if (e.touches.length) {
      pointerMove(e.touches[0].clientX, e.touches[0].clientY);
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('touchend', pointerReset, { passive: true });
  window.addEventListener('touchcancel', pointerReset, { passive: true });
  window.addEventListener('mouseleave', pointerReset);
  window.addEventListener('blur', pointerReset);

  /* ================= lifecycle ================= */
  var rt = null;
  function onResize() {
    if (rt) clearTimeout(rt);
    rt = setTimeout(resize, 90);
  }
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      running = false;
    } else if (!running) {
      running = true; last = 0;
      requestAnimationFrame(loop);
    }
  });

  /* quality guard */
  (function watch() {
    var fCount = 0, fTime = 0, tuned = 0, start = performance.now();
    requestAnimationFrame(function tick(now) {
      fCount++;
      fTime += now - start;
      start = now;
      if (fCount >= 90) {
        var avg = fTime / fCount;
        if (avg > 21 && tuned < 2 && renderScale > 0.55) {
          renderScale = tuned === 0 ? 0.75 : 0.6;
          tuned++;
          resize();
        }
        fCount = 0; fTime = 0;
      }
      if (tuned < 2 && fCount < 600) requestAnimationFrame(tick);
    });
  })();

  /* small state hook for live checks */
  window.__ashraqatState = function () {
    return {
      mode: (window.__ashraqat && window.__ashraqat.mode) || null,
      points: (window.__ashraqat && window.__ashraqat.points) || 0,
      yaw: yaw, pitch: pitch, t: t, camZ: camZ, shiftY: shiftY
    };
  };
})();
