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

  var DENS = isMobile ? 0.62 : 1.0;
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
    var shells = 6;
    var perShell = Math.max(70, Math.round(count / shells));
    var ca = Math.cos(lean), sa = Math.sin(lean);

    for (var i = 0; i < shells; i++) {
      var Rl = R * (1.0 - 0.135 * i);
      var yc = R * (0.02 + 0.165 * i);
      var a0 = 0.16 + 0.12 * i;
      var a1 = 1.54 - 0.13 * i;
      var petals = 4 + 2 * i;
      var phase = spin + i * 1.15;
      var tint = 0.80 + 0.30 * (i % 2) + 0.10 * (rnd() - 0.5);

      for (var k = 0; k < perShell; k++) {
        var a = a0 + (a1 - a0) * Math.sqrt(rnd());
        var th = rnd() * 6.2831;
        var lob = 1 + 0.055 * Math.cos(petals * th + phase);
        var rad = Rl * Math.sin(a) * lob;
        var yy = yc + Rl * Math.cos(a) * 0.94;

        var px = rad * Math.cos(th);
        var pz = rad * Math.sin(th);

        var par = px * lx + pz * lz;
        var perpX = px - lx * par, perpZ = pz - lz * par;
        var par2 = par * ca - yy * sa;
        var y2 = par * sa + yy * ca;

        var rim = smoothstep(0.50, 1.45, a);
        var lobe = 0.84 + 0.30 * (0.5 + 0.5 * Math.cos(petals * th + phase));
        var shade = (0.22 + 1.00 * rim) * tint * lobe * (0.90 + 0.18 * rnd());
        pt(cx + lx * par2 + perpX, cy + y2, cz + lz * par2 + perpZ,
           base[0] * shade, base[1] * shade, base[2] * shade,
           rr(0.0080, 0.0135), rnd(), K_STATIC);
      }
    }

    /* dark heart of the flower */
    var core = Math.round(60 * DENS) + 16;
    for (var m = 0; m < core; m++) {
      var a3 = rnd() * 6.2831, rad2 = R * 0.20 * Math.sqrt(rnd());
      var hx = Math.cos(a3) * rad2, hz = Math.sin(a3) * rad2;
      var hy = R * (0.50 + 0.35 * rnd());
      var par3 = hx * lx + hz * lz;
      var pX = hx - lx * par3, pZ = hz - lz * par3;
      var par4 = par3 * ca - hy * sa, y4 = par3 * sa + hy * ca;
      pt(cx + lx * par4 + pX, cy + y4, cz + lz * par4 + pZ,
         base[0] * 0.22, base[1] * 0.22, base[2] * 0.22, 0.011, rnd(), K_STATIC);
    }
  }

  var RED = [0.84, 0.13, 0.15];
  var RED2 = [0.92, 0.24, 0.20];
  var GOLD = [0.98, 0.71, 0.16];
  var GOLD2 = [1.00, 0.84, 0.34];
  var BROWN = [0.54, 0.31, 0.15];
  var BROWN2 = [0.66, 0.42, 0.22];

  var FLOWERS = [
    /* x, y, z, R, colour */
    [  0.00, 1.10,  0.04, 0.405, GOLD],
    [ -0.44, 0.95,  0.10, 0.395, RED],
    [  0.46, 0.93,  0.02, 0.390, RED2],
    [  0.02, 0.92, -0.44, 0.385, RED],
    [ -0.21, 0.66,  0.60, 0.375, GOLD],
    [  0.32, 0.62,  0.58, 0.375, GOLD2],
    [ -0.65, 0.62,  0.28, 0.370, BROWN],
    [  0.69, 0.60,  0.18, 0.370, RED],
    [ -0.44, 0.50, -0.52, 0.365, GOLD],
    [  0.42, 0.46, -0.54, 0.365, RED2],
    [  0.00, 0.52,  0.76, 0.360, BROWN2],
    [ -0.77, 0.30,  0.10, 0.360, RED],
    [  0.79, 0.28,  0.04, 0.360, RED],
    [ -0.30, 0.26,  0.76, 0.350, GOLD],
    [  0.30, 0.24,  0.74, 0.350, GOLD],
    [ -0.58, 0.22, -0.54, 0.345, BROWN],
    [  0.55, 0.20, -0.56, 0.345, RED2],
    [  0.02, 0.22, -0.80, 0.340, GOLD2]
  ];

  var rosePts = Math.round(1250 * DENS);
  for (var f = 0; f < FLOWERS.length; f++) {
    var fl = FLOWERS[f];
    var dx = fl[0], dz = fl[2];
    var len = Math.sqrt(dx * dx + dz * dz) || 1;
    var lean = 0.06 + 0.34 * Math.min(1, len / 0.90);
    addRose(fl[0], fl[1], fl[2], fl[3], fl[4], rosePts, rnd() * 6.2831,
            lean, dx / len, dz / len);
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
      pt(x, y, z, 0.062 * sh, 0.180 * sh, 0.082 * sh, rr(0.0078, 0.0118), rnd(), K_STATIC);
    }
  }

  addLeaf(-2.50, 0.46, 0.14, 0.42, 0.34, 0.55);
  addLeaf(-2.95, 0.50, 0.04, 0.38, 0.30, 0.60);
  addLeaf(-0.60, 0.48, 0.10, 0.40, 0.32, 0.60);
  addLeaf(0.60, 0.50, 0.06, 0.40, 0.32, 0.60);
  addLeaf(2.45, 0.46, 0.12, 0.42, 0.33, 0.55);
  addLeaf(2.95, 0.50, 0.02, 0.38, 0.29, 0.60);

  /* green stems tucked under the flowers */
  for (var st = 0; st < 10; st++) {
    var ang = st / 10 * 6.2831 + 0.35;
    var n2 = Math.round(80 * DENS) + 26;
    for (var q = 0; q < n2; q++) {
      var u2 = rnd();
      var rad = 0.44 + 0.22 * rnd();
      pt(Math.cos(ang) * rad, 0.34 - u2 * 0.24, Math.sin(ang) * rad,
         0.09, 0.24, 0.12, 0.009, rnd(), K_STATIC);
    }
  }

  /* ---------------- paper wrap ---------------- */
  (function addWrap() {
    var yTop = 0.34, yBot = -0.86, rTop = 0.70, rBot = 0.085;
    var n = Math.round(6400 * DENS);
    for (var i = 0; i < n; i++) {
      var v = Math.pow(rnd(), 0.78);
      var a = rnd() * 6.2831;
      var y = yTop + (yBot - yTop) * v;
      var rad = rTop + (rBot - rTop) * Math.pow(v, 0.90);
      var fold = 0.032 * Math.sin(a * 8.0 + 1.3) + 0.016 * Math.sin(a * 16.0 + 0.4);
      rad *= 1 + 0.085 * Math.sin(Math.PI * Math.min(1, v * 0.9));
      rad += fold * (0.30 + 0.70 * v);
      if (v < 0.05) rad *= 1 + 0.060 * Math.sin(a * 6.0);
      var shade = (0.40 + 0.38 * (1 - v)) * (0.88 + 0.24 * rnd());
      var warm = 0.22 * Math.max(0, Math.cos(a - 1.5));
      pt(Math.cos(a) * rad, y, Math.sin(a) * rad,
         0.90 * shade + warm * 0.10, 0.82 * shade + warm * 0.06, 0.66 * shade + warm * 0.02,
         rr(0.0072, 0.0112), rnd(), K_STATIC);
    }
  })();

  /* ---------------- ribbon bow ---------------- */
  var PINK = [0.94, 0.60, 0.71];
  (function addBow() {
    var cy = -0.85, cz = 0.05;
    var loops = [-1, 1];
    for (var li = 0; li < 2; li++) {
      var sign = loops[li];
      var n = Math.round(1700 * DENS);
      for (var i = 0; i < n; i++) {
        var a = rnd() * 6.2831;
        var ex = Math.cos(a) * 0.215 + 0.075;
        var ey = Math.sin(a) * 0.125;
        var px = sign * ex * 0.94;
        var py = cy + ey;
        var pz = cz + ex * 0.58 * sign + 0.030 * Math.sin(a * 2.0);
        var ta = rnd() * 6.2831;
        var tr = 0.052 * (0.45 + 0.55 * rnd());
        var sh = 0.62 + 0.45 * (0.5 + 0.5 * Math.cos(ta)) + 0.10 * (rnd() - 0.5);
        pt(px + Math.cos(ta) * tr, py + Math.sin(ta) * tr * 0.85, pz + Math.sin(ta) * tr * 0.55,
           PINK[0] * sh, PINK[1] * sh, PINK[2] * sh, rr(0.0080, 0.0120), rnd(), K_STATIC);
      }
      var nt = Math.round(900 * DENS);
      for (var j = 0; j < nt; j++) {
        var t = Math.pow(rnd(), 0.85);
        var tx = sign * (0.03 + 0.05 + 0.13 * t * t) + sign * 0.016 * Math.sin(t * 5.2);
        var ty = cy - 0.04 - t * 0.30;
        var tz = cz + 0.03 * Math.sin(t * 3.4);
        var w = 0.034 * (1 - 0.30 * t) * (1 - 0.80 * Math.max(0, t - 0.88) / 0.12);
        var s2 = rnd() * 2 - 1;
        var sh2 = 0.60 + 0.45 * (0.5 + 0.5 * Math.cos(s2 * 1.6)) + 0.10 * (rnd() - 0.5);
        pt(tx + s2 * w, ty + (rnd() - 0.5) * 0.014, tz + (rnd() - 0.5) * 0.02,
           PINK[0] * sh2, PINK[1] * sh2, PINK[2] * sh2, rr(0.0080, 0.0115), rnd(), K_STATIC);
      }
    }
    var nk = Math.round(800 * DENS);
    for (var m = 0; m < nk; m++) {
      var u = rnd() * 2 - 1, th = rnd() * 6.2831;
      var rad = Math.sqrt(1 - u * u);
      var kx = Math.cos(th) * rad * 0.072, ky = u * 0.060, kz = Math.sin(th) * rad * 0.062;
      var sh3 = 0.58 + 0.45 * (0.5 + 0.5 * u) + 0.10 * (rnd() - 0.5);
      pt(kx, cy + ky, cz + kz, PINK[0] * sh3, PINK[1] * sh3, PINK[2] * sh3,
         rr(0.0085, 0.0125), rnd(), K_STATIC);
    }
  })();

  /* ---------------- drifting petals ---------------- */
  var PETAL_COLOURS = [
    [0.88, 0.18, 0.19], [0.98, 0.74, 0.22], [0.58, 0.34, 0.18], [0.94, 0.60, 0.70]
  ];
  (function addPetals() {
    var clusters = Math.round(6 * DENS) + 2;
    for (var i = 0; i < clusters; i++) {
      var px = rr(-0.85, 0.85);
      var pz = rr(-0.10, 0.90);
      var phase = rnd() * FALL_SPAN;
      var col = PETAL_COLOURS[(rnd() * PETAL_COLOURS.length) | 0];
      var spread = rr(0.105, 0.150);
      var n = 14;
      for (var k = 0; k < n; k++) {
        var a = k / n * 6.2831 + rnd() * 0.5;
        var rad = spread * (0.45 + 0.55 * rnd());
        var sh = 0.80 + 0.30 * rnd();
        pt(px + Math.cos(a) * rad * 2.1, phase + Math.sin(a) * rad * 0.45, pz + Math.sin(a) * rad * 0.7,
           col[0] * sh, col[1] * sh, col[2] * sh, rr(0.0130, 0.0185), rnd(), K_PETAL);
      }
    }
  })();

  /* ---------------- background dust ---------------- */
  (function addDust() {
    var n = Math.round(230 * DENS) + 50;
    for (var i = 0; i < n; i++) {
      var x = rr(-2.2, 2.2), y = rr(-1.8, 1.8), z = rr(-1.5, 0.5);
      var sh = 0.18 + 0.26 * rnd();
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
  var camZ = 4.2, fov = 0.92, aspect = 1, pxScale = 800, shiftY = 0, glowY = 0.5;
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
      'void main() {',
      '  vec3 p = a_pos;',
      '  float alpha = 1.0;',
      '  if (a_kind > 0.5 && a_kind < 1.5) {',
      '    float speed = 0.10 + 0.11 * fract(a_seed * 7.13);',
      '    float fall = mod(a_pos.y + u_time * speed, u_fallSpan);',
      '    p = vec3(a_pos.x + sin(u_time * 0.55 + a_seed * 6.2831) * 0.13,',
      '             1.45 - fall,',
      '             a_pos.z + cos(u_time * 0.41 + a_seed * 4.1) * 0.07);',
      '    alpha = 0.72;',
      '  } else if (a_kind > 1.5) {',
      '    alpha = 0.28 + 0.42 * (0.5 + 0.5 * sin(u_time * 0.8 + a_seed * 6.2831));',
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
      '  float ao = mix(0.50, 1.0, smoothstep(0.10, 1.02, hd));',
      '  ao = mix(1.0, ao, smoothstep(0.05, 0.55, a_pos.y));',
      '  float lit = (0.46 + 0.66 * smoothstep(-1.15, 1.30, a_pos.y)) * ao;',
      '  float dz = clamp(1.10 - (depth - u_camZ) * 0.16, 0.42, 1.12);',
      '  v_col = a_col * lit * dz;',
      '  v_a = alpha * u_alphaMul;',
      '}'
    ].join('\n');

    var fs = [
      'precision mediump float;',
      'varying vec3 v_col;',
      'varying float v_a;',
      'void main() {',
      '  vec2 d = gl_PointCoord - vec2(0.5);',
      '  float r2 = dot(d, d);',
      '  if (r2 > 0.25) discard;',
      '  float a = smoothstep(0.25, 0.02, r2);',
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
      'void main() {',
      '  vec2 uv = v_uv - u_center;',
      '  uv.x *= u_aspect;',
      '  float d = length(uv * vec2(0.92, 1.15));',
      '  vec3 base = vec3(0.030, 0.016, 0.013);',
      '  vec3 glow = vec3(0.150, 0.064, 0.028) * exp(-d * d * 5.0);',
      '  vec3 col = base + glow;',
      '  col += vec3(0.045, 0.022, 0.009) * smoothstep(0.10, -0.85, v_uv.y);',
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
      center: gl.getUniformLocation(bprog, 'u_center')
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

      gl.uniform1f(U.u_sizeMul, 2.8);
      gl.uniform1f(U.u_alphaMul, 0.100 * intro);
      gl.drawArrays(gl.POINTS, 0, TOTAL);

      gl.uniform1f(U.u_sizeMul, 1.0);
      gl.uniform1f(U.u_alphaMul, 0.92 * intro);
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
        var fall = (DATA[o + 7] * FALL_SPAN + t * (0.10 + 0.11 * (DATA[o + 7] * 7.13 % 1))) % FALL_SPAN;
        y = 1.75 - fall;
        x = x + Math.sin(t * 0.55 + DATA[o + 7] * 6.2831) * 0.13;
      }
      var wx = x * zoom, wy = y * zoom, wz = z * zoom;
      var x1 = cy * wx - sy * wz;
      var z1 = sy * wx + cy * wz;
      var y1 = cp * wy - sp * z1;
      var z2 = sp * wy + cp * z1;
      var depth = camZ - z2;
      if (depth < 0.25) continue;
      var sx = (x1 * f / aspect) / depth * half + w * 0.5;
      var sy2 = h * 0.5 - ((y1 * f) / depth + shiftY) * half;
      var size = Math.max(1, (DATA[o + 6] * pxScale) / depth * 0.7);
      var lit = 0.46 + 0.66 * Math.min(1, Math.max(0, (y + 1.15) / 2.45));
      ctx2d.fillStyle = 'rgba(' + ((DATA[o + 3] * lit * 255) | 0) + ',' +
        ((DATA[o + 4] * lit * 255) | 0) + ',' + ((DATA[o + 5] * lit * 255) | 0) + ',' +
        (kind === K_DUST ? 0.32 : 0.80) + ')';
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
    var needH = BOX.halfH * 2 * 1.12;
    var needW = BOX.halfW * 2 * 0.99;
    camZ = Math.max(needH / (2 * tanHalf * bandFrac), needW / (2 * tanHalf * aspect));
    pxScale = (h * 0.5) / tanHalf;
    shiftY = 1 - 2 * (bandCenter / vh);
    glowY = 1 - bandCenter / vh;
  }

  /* ================= loop ================= */
  function loop(now) {
    if (!running) return;
    if (!last) last = now;
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    t += dt;

    intro += (1 - intro) * Math.min(1, dt * 1.5);
    if (intro > 0.999) intro = 1;

    if (!pointerActive) yawIdle += dt * (reduceMotion ? 0.025 : 0.11);

    var ease = Math.min(1, dt * 3.2);
    yaw += (yawIdle + yawTarget - yaw) * ease;
    pitch += (pitchTarget - pitch) * ease;

    var breathe = reduceMotion ? 1 : 1 + 0.009 * Math.sin(t * 0.70);
    zoom = breathe * (0.90 + 0.10 * (1 - Math.pow(1 - intro, 2)));

    if (window.__ashraqatDraw) window.__ashraqatDraw();

    if (!canvas.classList.contains('ready') && t > 0.12) {
      canvas.classList.add('ready');
      topLine.classList.add('show');
      setTimeout(function () { bottomLine.classList.add('show'); }, 300);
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
