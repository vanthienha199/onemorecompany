/* Faith & Hope demo, v3: the scroll journey.
   One WebGL canvas shows 12 sharp pictures: five painted keyframes (the Bible story) and seven real photographs (today).
   - At each stop: a slow Ken Burns camera move tied to the scroll while the stop is read.
   - Between stops: a zoom-through. The camera flies into a focal point of picture N while picture N+1 grows out of it
     through a widening soft opening. Outside the new picture the old one darkens away (no giant smeared edges).
     Stop 5 to 6 (painting to the first real photo) flies deep into the stained-glass star with a white flash.
   - The giant word of each stop: letters rise out of a hard edge as you arrive (scrubbed by the scroll), and the word
     grows and fades as you fly through it. On stops 3 and 9 the word is placed in the picture and a cut-out of the
     picture (the cross and the hill, the pastor) sits in front of it.
   Hand-written WebGL2, no libraries. Falls back to the static layout without WebGL2 or with reduced motion. */
(function () {
  'use strict';
  var CFG = window.STOPS, L = CFG.list, N = L.length, W = CFG.W, H = CFG.H;
  var root = document.documentElement;
  var params = new URLSearchParams(location.search);
  var CAPTURE = params.has('capture');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var stops = Array.prototype.slice.call(document.querySelectorAll('.stop'));
  var panels = stops.map(function (s) { return s.querySelector('.panel'); });
  var giants = stops.map(function (s) { return s.querySelector('.giant'); });
  var railLinks = Array.prototype.slice.call(document.querySelectorAll('.rail a'));
  var footer = document.querySelector('.footer');

  /* ---------- helpers ---------- */
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
  function smoother(t) { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); }
  function easeOut3(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
  function sstep(a, b, x) { return smooth((x - a) / (b - a)); }
  function isPhone() { return window.innerWidth / window.innerHeight < 0.9; }

  splitWords();
  wireCommon();

  var cv = document.getElementById('stage');
  var gl = null;
  if (!reduce.matches && !params.has('static')) {
    try {
      gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: false, preserveDrawingBuffer: CAPTURE, powerPreference: 'high-performance' });
    } catch (e) { gl = null; }
  }
  if (!gl) { startStatic(); return; }
  root.classList.add('scrolly');

  /* ---------- viewport and image set ---------- */
  var Vw = 1, Vh = 1, dpr = 1, phone = false, cropW = W;
  function measure() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (CAPTURE) dpr = window.devicePixelRatio || 1;
    var w = window.innerWidth, h = window.innerHeight;
    var wasPhone = phone;
    phone = w / h < 0.9;
    cropW = phone ? CFG.CROPW : W;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    Vw = cv.width; Vh = cv.height;
    return wasPhone !== phone;
  }
  function setDir() { return phone ? 'img/m/' : 'img/d/'; }

  /* ---------- cameras (image px, S = device px per image px) ---------- */
  function cropX0(i) { return phone ? L[i].cropX : 0; }
  function coverS() { return Math.max(Vw / cropW, Vh / H); }
  function kbOf(i) {
    var s = L[i];
    if (!phone) return s.kb;
    if (s.kbM) return s.kbM;
    var cx = (s.cropX + cropW / 2) / W, o = s.out || [cx, 0.5];
    return [[cx, 0.5, 1.0], [cx + (o[0] - cx) * 0.3, 0.5 + (o[1] - 0.5) * 0.25, 1.07]];
  }
  function clampCam(i, x, y, S) {
    var hw = Vw / 2 / S, hh = Vh / 2 / S, x0 = cropX0(i);
    x = hw * 2 >= cropW ? x0 + cropW / 2 : Math.min(x0 + cropW - hw, Math.max(x0 + hw, x));
    y = hh * 2 >= H ? H / 2 : Math.min(H - hh, Math.max(hh, y));
    return { x: x, y: y, S: S };
  }
  function camAt(i, h) {
    var kb = kbOf(i), e = smooth(h);
    return clampCam(i, lerp(kb[0][0], kb[1][0], e) * W, lerp(kb[0][1], kb[1][1], e) * H, coverS() * lerp(kb[0][2], kb[1][2], e));
  }
  function anchor(i, key) {
    var s = L[i], a = (phone && s[key + 'M']) || s[key] || [0.5, 0.5], x0 = cropX0(i);
    return [Math.min(x0 + cropW - 40, Math.max(x0 + 40, a[0] * W)), a[1] * H];
  }
  function toScreen(c, p) { return [Vw / 2 + (p[0] - c.x) * c.S, Vh / 2 + (p[1] - c.y) * c.S]; }
  function camLooking(p, ps, S) { return { x: p[0] - (ps[0] - Vw / 2) / S, y: p[1] - (ps[1] - Vh / 2) / S, S: S }; }

  /* ---------- scroll layout: a hold (read) and a transition (fly) per stop ---------- */
  var HOLD = 1.15, TRANS = 1.35, LAST = 0.75;     // viewport heights
  var vhCss = 1, starts = [], holdPx = 0, transPx = 0;
  function layout() {
    vhCss = window.innerHeight;
    holdPx = Math.round(HOLD * vhCss); transPx = Math.round(TRANS * vhCss);
    stops.forEach(function (s, i) { s.style.height = (i < N - 1 ? holdPx + transOf(i) : holdPx + Math.round(LAST * vhCss)) + "px"; });
    var y = 0;
    starts = stops.map(function (s) { var t = y; y += s.offsetHeight; return t; });
    fitGiants();
    measureAnchors();
    followPanels();
  }
  function stateAt(y) {
    var i = N - 1;
    while (i > 0 && y < starts[i]) i--;
    var l = y - starts[i];
    if (i === N - 1 || l <= holdPx) return { i: i, hold: true, h: clamp01(l / holdPx), t: 0 };
    return { i: i, hold: false, h: 1, t: clamp01((l - holdPx) / transOf(i)) };
  }
  function stopY(i) { return starts[i] + Math.round(holdPx * 0.4); }
  function yAt(i, hold, x) { return hold ? starts[i] + Math.round(holdPx * x) : starts[i] + holdPx + Math.round(transOf(i) * x); }
  // the turn from the paintings to the photos (stop 5 to 6) gets a longer stretch of scroll
  function transOf(i) { return Math.round(transPx * (L[i].transX || 1)); }

  /* ---------- WebGL ---------- */
  var VS = '#version 300 es\nin vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}';
  var FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec2 uRes, uImg;',
    'uniform sampler2D uTexA, uTexB;',
    'uniform vec4 uCamA, uCamB;',      // x, y (image px), S, on
    'uniform vec2 uCropA, uCropB;',    // crop x0, crop width (image px)
    'uniform vec3 uHole;',             // centre (device px, top-left origin), radius
    'uniform float uHoleW, uBloom, uFade, uTime, uEdge, uVig;',
    'uniform vec3 uEdgeCol;',
    'uniform vec4 uRayA, uRayB;',      // x, y, amount, length (device px)
    'out vec4 o;',
    'vec3 samp(sampler2D t, vec4 c, vec2 cr, vec2 p, out float ins){',
    '  vec2 ip = c.xy + (p - 0.5*uRes)/c.z;',
    '  vec2 uv = vec2((ip.x - cr.x)/cr.y, ip.y/uImg.y);',
    '  vec2 e = min(uv, 1.0 - uv) * vec2(cr.y, uImg.y) * c.z;',
    '  ins = smoothstep(0.0, 40.0, min(e.x, e.y));',
    '  return texture(t, clamp(uv, 0.0, 1.0)).rgb;',
    '}',
    'float rays(vec4 r, vec2 p){',
    '  if (r.z <= 0.0) return 0.0;',
    '  vec2 d = p - r.xy; float dist = length(d)/r.w; float a = atan(d.y, d.x);',
    '  float s = 0.5 + 0.5*sin(a*11.0 + 1.6*sin(a*5.0 + uTime*0.11));',
    '  s *= 0.55 + 0.45*sin(a*27.0 - uTime*0.17 + 2.0);',
    '  s = pow(max(s, 0.0), 2.5);',
    '  float fall = exp(-dist*2.2) * smoothstep(0.0, 0.06, dist);',
    '  return r.z * s * fall;',
    '}',
    'void main(){',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
    '  vec3 base = vec3(0.047);',
    '  float inA = 0.0, inB = 0.0;',
    '  vec3 col = base;',
    '  if (uCamA.w > 0.0) { vec3 ca = samp(uTexA, uCamA, uCropA, p, inA); col = mix(base, ca, inA); }',
    '  float d = distance(p, uHole.xy);',
    '  vec3 lightc = vec3(1.0, 0.96, 0.9);',
    '  if (uCamB.w > 0.0) {',
    '    vec3 cb = samp(uTexB, uCamB, uCropB, p, inB);',
    '    float m = 1.0 - smoothstep(uHole.z - uHoleW, uHole.z, d);',
    // the old picture outside the opening darkens (or whitens on the flash stop) instead of showing huge smeared edges
    '    col = mix(col, uEdgeCol, uEdge * (1.0 - m*inB));',
    '    col = mix(col, cb, m * inB);',
    '  }',
    '  float sig = uHole.z*0.35 + 0.06*uRes.y;',
    '  float g = exp(-d*d/(2.0*sig*sig));',
    '  float ring = exp(-pow((d - uHole.z + uHoleW*0.5)/(uHoleW*0.42 + 1.0), 2.0));',
    '  col += lightc * uBloom * (0.35*g + 0.9*ring);',
    '  col += vec3(1.0, 0.85, 0.6) * (rays(uRayA, p) + rays(uRayB, p));',
    '  vec2 q = p/uRes - 0.5; col *= 1.0 - uVig*dot(q, q);',
    '  o = vec4(mix(base, col, uFade), 1.0);',
    '}'
  ].join('\n');
  var PVS = [
    '#version 300 es',
    'in vec4 aSeed;',
    'uniform float uTime, uScroll, uKind, uAmt, uDpr;',
    'out float vA;',
    'void main(){',
    '  float dep = aSeed.z; vec2 pos; float a;',
    '  if (uKind < 0.5) {',
    '    pos.x = fract(aSeed.x + uTime*0.004*dep + uScroll*0.03*dep);',
    '    pos.y = fract(aSeed.y - uScroll*0.20*dep);',
    '    gl_PointSize = (1.0 + 2.0*dep) * uDpr;',
    '    a = 0.25 + 0.75*(0.5 + 0.5*sin(uTime*(0.7 + 2.0*aSeed.w) + aSeed.w*50.0));',
    '  } else {',
    '    pos.y = fract(aSeed.y - uTime*(0.006 + 0.012*dep) - uScroll*0.32*dep);',
    '    pos.x = aSeed.x + 0.012*sin(uTime*(0.25 + 0.3*aSeed.w) + aSeed.w*30.0);',
    '    gl_PointSize = (2.5 + 7.0*dep*dep) * uDpr;',
    '    a = (0.35 + 0.65*(0.5 + 0.5*sin(uTime*0.6 + aSeed.w*20.0))) * (0.35 + 0.65*dep);',
    '  }',
    '  vA = a * uAmt;',
    '  gl_Position = vec4(pos.x*2.0 - 1.0, 1.0 - pos.y*2.0, 0.0, 1.0);',
    '}'
  ].join('\n');
  var PFS = [
    '#version 300 es',
    'precision highp float;',
    'in float vA; uniform float uKind; out vec4 o;',
    'void main(){',
    '  float r = length(gl_PointCoord - 0.5)*2.0;',
    '  float f; vec3 c;',
    '  if (uKind < 0.5) { f = smoothstep(1.0, 0.15, r); c = vec3(0.86, 0.91, 1.0); }',
    '  else { f = exp(-r*r*3.2) * smoothstep(1.0, 0.75, r) * 0.42; c = vec3(1.0, 0.84, 0.56); }',
    '  float a = vA * f;',
    '  o = vec4(c*a, a);',
    '}'
  ].join('\n');

  var prog, pprog, U = {}, PU = {}, quadBuf, dustBuf, moteBuf, DUST = 170, MOTES = 70;
  function compile(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function link(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  function seeds(n, k) {
    var a = new Float32Array(n * 4), s = 1234567 + k * 7919;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < n; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = 0.2 + 0.8 * r() * r(); a[i * 4 + 3] = r(); }
    return a;
  }
  function initGL() {
    prog = link(VS, FS); pprog = link(PVS, PFS);
    ['uRes', 'uImg', 'uTexA', 'uTexB', 'uCamA', 'uCamB', 'uCropA', 'uCropB', 'uHole', 'uHoleW', 'uBloom', 'uFade', 'uTime',
      'uRayA', 'uRayB', 'uEdge', 'uEdgeCol', 'uVig']
      .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    ['uTime', 'uScroll', 'uKind', 'uAmt', 'uDpr'].forEach(function (n) { PU[n] = gl.getUniformLocation(pprog, n); });
    quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    dustBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf); gl.bufferData(gl.ARRAY_BUFFER, seeds(DUST, 1), gl.STATIC_DRAW);
    moteBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, moteBuf); gl.bufferData(gl.ARRAY_BUFFER, seeds(MOTES, 2), gl.STATIC_DRAW);
    tex = new Array(N); texUse = new Array(N);
  }

  /* ---------- images and textures ---------- */
  var imgs = new Array(N), ready = new Uint8Array(N), tex = new Array(N), texUse = new Array(N), useClock = 0;
  var loaded = 0, gen = 0, firstShown = -1, fadeT = 0;
  var MAXTEX = 5;
  function upload(i) {
    if (tex[i] || !ready[i]) return !!tex[i];
    var live = []; for (var k = 0; k < N; k++) if (tex[k]) live.push(k);
    if (live.length >= MAXTEX) {
      live.sort(function (a, b) { return texUse[a] - texUse[b]; });
      gl.deleteTexture(tex[live[0]]); tex[live[0]] = null;
    }
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgs[i]);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    tex[i] = t;
    return true;
  }
  var bar = document.querySelector('.loadbar span');

  /* ---------- file:// support: Chrome refuses WebGL textures from file:// images, so there they come in as data: URIs from js/data/*.js ---------- */
  var FILEMODE = location.protocol === 'file:';
  window.__imgWait = window.__imgWait || {};
  window.__IMGSET = function (p, uri) { var cb = window.__imgWait[p]; if (cb) { delete window.__imgWait[p]; cb(uri); } };
  function setSrc(im, p) {
    if (!FILEMODE) { im.src = p; return; }
    window.__imgWait[p] = function (uri) { im.src = uri; };
    var sc = document.createElement('script');
    sc.src = 'js/data/' + p.replace(/\//g, '_').replace(/\.webp$/, '') + '.js';
    sc.onerror = function () { delete window.__imgWait[p]; if (im.onerror) im.onerror(); };
    document.head.appendChild(sc);
  }
  function startLoading(first) {
    gen++; var g = gen;
    imgs = new Array(N); ready = new Uint8Array(N); loaded = 0;
    for (var k = 0; k < N; k++) if (tex[k]) { gl.deleteTexture(tex[k]); tex[k] = null; }
    var order = [first];
    for (k = first + 1; k < N; k++) order.push(k);
    for (k = first - 1; k >= 0; k--) order.push(k);
    var next = 0, inflight = 0;
    function pump() {
      while (inflight < 2 && next < order.length) {
        if (next === 1 && loaded === 0) return;
        load(order[next++]);
      }
    }
    function load(i) {
      inflight++;
      var im = new Image(); im.decoding = 'async';
      im.onload = function () {
        var done = function () {
          if (g !== gen) return;
          imgs[i] = im; ready[i] = 1; inflight--; loaded++;
          bar.style.width = (loaded / N * 100).toFixed(1) + '%';
          if (loaded === N) { bar.style.opacity = '0'; if (capWait) capWait(); }
          pump();
        };
        if (im.decode) im.decode().then(done, done); else done();
      };
      im.onerror = function () { if (g !== gen) return; inflight--; loaded++; pump(); };
      setSrc(im, setDir() + L[i].kf + '.webp');
    }
    pump();
  }

  /* ---------- giant words placed in the picture (stops 3 and 9) ---------- */
  var anc = new Array(N);
  function anchOn(i) { return !!L[i].anchor && !(phone && L[i].anchor.noPhone); }
  function measureAnchors() {
    L.forEach(function (s, i) {
      anc[i] = null;
      if (!anchOn(i)) { giants[i].style.transform = ""; giants[i].style.opacity = ""; return; }
      var a = s.anchor, g = giants[i], gw = g.querySelector('.gw');
      var hFrac = phone ? (a.hM || a.h) : a.h;
      var fs = hFrac * H * coverS() / dpr;
      g.style.fontSize = fs.toFixed(2) + 'px';
      var w = gw.offsetWidth, h = gw.offsetHeight, cx = w / 2;
      var gap = gw.querySelector('.gap');
      if (a.gap && gap && !phone) cx = gap.offsetLeft + gap.offsetWidth / 2;
      anc[i] = { s0: coverS(), w: w, h: h, cx: cx,
        x: (phone ? (a.xM || a.x) : a.x) * W, y: (phone ? (a.yM || a.y) : a.y) * H };
      applyMask(i, gw);
    });
  }
  // Holes in the giant word where the picture's cross and hill stand in front of it. The mask lives in the word's own
  // coordinates, and the word is glued to the picture by one transform, so the holes can never drift from the picture.
  // Picture point P sits at word-box point (P - anchor) * s0 / dpr + (cx, h/2).
  function applyMask(i, gw) {
    var s = L[i], A = anc[i], m = s.cut && window.__MASKS && window.__MASKS[s.cut.src];
    if (!m || !A) { gw.classList.remove('masked'); return; }
    var k = A.s0 / dpr;
    var x = (s.cut.x - A.x) * k + A.cx - gw.offsetLeft, y = (s.cut.y - A.y) * k + A.h / 2 - gw.offsetTop;
    gw.style.setProperty('--m', 'url("' + m + '")');
    gw.style.setProperty('--mp', x.toFixed(2) + 'px ' + y.toFixed(2) + 'px');
    gw.style.setProperty('--ms', (s.cut.w * k).toFixed(2) + 'px ' + (s.cut.h * k).toFixed(2) + 'px');
    gw.classList.add('masked');
  }
  // the word box is sized for the cover camera; any other camera scales it, so it stays glued to the picture
  function placeAnchor(i, cam, alpha) {
    var A = anc[i], g = giants[i];
    if (!A || !cam) return;
    var k = cam.S / A.s0, p = toScreen(cam, [A.x, A.y]);
    var sx = p[0] / dpr, sy = p[1] / dpr;
    g.style.transform = 'translate3d(' + (sx - A.cx * k).toFixed(2) + 'px,' + (sy - A.h / 2 * k).toFixed(2) + 'px,0) scale(' + k.toFixed(5) + ')';
    g.style.opacity = clamp01(alpha).toFixed(3);
  }

  /* ---------- frame ---------- */
  var curY = 0, targetY = 0, clock = 0, lastNow = 0;
  var flashEl = document.querySelector('.flash');
  var flashNow = 0;
  function fxAt(st) {
    var a = L[st.i].fx;
    if (st.hold) return a;
    var b = L[st.i + 1].fx, t = smooth(st.t);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0];
  }
  function rayU(loc, i, cam, amt) {
    var r = L[i].rays;
    if (!r || amt <= 0.001 || !cam) { gl.uniform4f(loc, 0, 0, 0, 1); return; }
    var p = toScreen(cam, [r[0] * W, r[1] * H]);
    gl.uniform4f(loc, p[0], p[1], amt, 0.5 * Math.max(Vw, Vh));
  }
  function bindLayer(unit, locTex, locCam, locCrop, i, cam) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (cam && tex[i]) {
      texUse[i] = ++useClock;
      gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      gl.uniform1i(locTex, unit);
      gl.uniform4f(locCam, cam.x, cam.y, cam.S, 1);
      gl.uniform2f(locCrop, cropX0(i), cropW);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.uniform1i(locTex, unit);
      gl.uniform4f(locCam, 0, 0, 1, 0);
    }
  }
  function render() {
    var st = stateAt(curY);
    var i = st.i, camA = null, camB = null, hole = [0, 0, 0], holeW = 1, bloom = 0, edge = 0, flash = 0;
    var flashStop = !st.hold && !!L[st.i].flash;
    var need = [i, Math.min(N - 1, i + 1), Math.max(0, i - 1)], uploads = 0;
    for (var k = 0; k < need.length; k++) if (!tex[need[k]] && ready[need[k]] && uploads < (CAPTURE ? 3 : 1)) { upload(need[k]); uploads++; }
    if (st.hold) {
      camA = camAt(i, st.h);
    } else {
      var t = st.t, A = camAt(i, 1), f = anchor(i, 'out');
      var s = smoother(t), fly = L[i].flyOut || 5;
      var SA = A.S * Math.pow(fly, s);
      var fs0 = toScreen(A, f), fs = [lerp(fs0[0], Vw / 2, s), lerp(fs0[1], Vh / 2, s)];
      var ca = camLooking(f, fs, SA);
      camA = clampCam(i, ca.x, ca.y, SA);
      var fsA = toScreen(camA, f);
      var B = camAt(i + 1, 0), a = anchor(i + 1, 'inn'), asRest = toScreen(B, a);
      var rv = flashStop ? sstep(0.42, 0.98, t) : sstep(0.08, 0.94, t), eb = easeOut3(rv), ep = smoother(rv);
      var SB = B.S * lerp(flashStop ? 0.8 : 0.62, 1, eb);
      var as = [lerp(fsA[0], asRest[0], ep), lerp(fsA[1], asRest[1], ep)];
      camB = camLooking(a, as, SB);
      if (rv >= 1) camB = B;
      var rmax = Math.max(Math.hypot(as[0], as[1]), Math.hypot(Vw - as[0], as[1]), Math.hypot(as[0], Vh - as[1]), Math.hypot(Vw - as[0], Vh - as[1]));
      var R1 = (rmax + 30 * dpr) / 0.78;
      var R = Math.pow(rv, flashStop ? 0.8 : 1.1) * R1;
      hole = [as[0], as[1], R]; holeW = 0.22 * R + 30 * dpr;
      bloom = Math.pow(Math.sin(Math.PI * t), 2) * (flashStop ? 0.5 : 0.22);
      edge = flashStop ? sstep(0.15, 0.45, t) : sstep(0.12, 0.5, t) * 0.92;
      if (flashStop) flash = Math.pow(Math.max(0, 1 - Math.abs(t - 0.44) / 0.2), 1.6) * 0.95;
      if (R < 1) camB = null;
      if (t >= 1) { camA = B; camB = null; i = i + 1; }
    }
    var iB = st.hold ? i : st.i + 1;
    if (CAPTURE) { var cb = {}; if (camA) cb[i] = { x: camA.x, y: camA.y, S: camA.S }; if (camB) cb[iB] = { x: camB.x, y: camB.y, S: camB.S }; window.__camsByPic = cb; }
    if (camB && !tex[iB]) bloom = Math.max(bloom, 0.3);
    if (!tex[i]) camA = null;
    if (firstShown < 0 && camA) firstShown = clock;
    fadeT = firstShown < 0 ? 0 : (CAPTURE ? 1 : clamp01((clock - firstShown) / 0.7));

    gl.viewport(0, 0, Vw, Vh);
    gl.disable(gl.BLEND);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    var loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(U.uRes, Vw, Vh); gl.uniform2f(U.uImg, W, H);
    bindLayer(0, U.uTexA, U.uCamA, U.uCropA, i, camA);
    bindLayer(1, U.uTexB, U.uCamB, U.uCropB, iB, camB);
    gl.uniform3f(U.uHole, hole[0], hole[1], hole[2]); gl.uniform1f(U.uHoleW, holeW);
    gl.uniform1f(U.uBloom, bloom); gl.uniform1f(U.uFade, fadeT); gl.uniform1f(U.uTime, clock);
    gl.uniform1f(U.uEdge, edge);
    if (flashStop) gl.uniform3f(U.uEdgeCol, 1.0, 0.97, 0.92); else gl.uniform3f(U.uEdgeCol, 0.047, 0.047, 0.047);
    var vA = L[st.i].vig || 0, vB = st.hold ? vA : (L[st.i + 1].vig || 0);
    gl.uniform1f(U.uVig, st.hold ? vA : lerp(vA, vB, smooth(st.t)));
    var fxA = L[st.i].fx[2], fxB = st.hold ? 0 : L[st.i + 1].fx[2];
    var rt = st.hold ? 0 : st.t;
    rayU(U.uRayA, st.i, st.hold || rt < 1 ? camA : null, fxA * 0.11 * (1 - sstep(0.0, 0.5, rt)));
    rayU(U.uRayB, st.i + (st.hold ? 0 : 1), camB, fxB * 0.11 * sstep(0.6, 1.0, rt));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(loc);

    var fx = fxAt(st);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(pprog);
    gl.uniform1f(PU.uTime, clock); gl.uniform1f(PU.uScroll, curY / vhCss); gl.uniform1f(PU.uDpr, dpr);
    var ploc = gl.getAttribLocation(pprog, 'aSeed');
    gl.enableVertexAttribArray(ploc);
    [[dustBuf, DUST, 0, fx[0]], [moteBuf, MOTES, 1, fx[1]]].forEach(function (b) {
      if (b[3] * fadeT < 0.01) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, b[0]);
      gl.vertexAttribPointer(ploc, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(PU.uKind, b[2]); gl.uniform1f(PU.uAmt, b[3] * fadeT);
      gl.drawArrays(gl.POINTS, 0, b[1]);
    });
    gl.disableVertexAttribArray(ploc);
    gl.disable(gl.BLEND);

    flashNow = flash;
    flashEl.style.opacity = flash > 0.001 ? flash.toFixed(3) : "0";
    // cameras that draw picture st.i (outgoing) and st.i + 1 (incoming) in this frame
    var camOut = st.hold ? camA : (st.t >= 1 ? null : camA), camIn = st.hold ? null : (st.t >= 1 ? camA : (camB || camAt(st.i + 1, 0)));
    updateWords(st, camOut, camIn);
    updateUI(st);
  }

  /* ---------- giant words, cut-outs ---------- */
  var wordState = new Array(N);
  function setVar(el, name, v, key, i) {
    var r = v.toFixed(3);
    if (!wordState[i]) wordState[i] = {};
    if (wordState[i][key] !== r) { wordState[i][key] = r; el.style.setProperty(name, r); }
  }
  function updateWords(st, camOut, camIn) {
    for (var i = 0; i < N; i++) {
      var inV = 0, outV = 0, vis = false;
      if (st.hold && st.i === i) { inV = 1; vis = true; }
      else if (!st.hold && st.i === i) { inV = 1; outV = sstep(0.0, 0.42, st.t); vis = outV < 0.999; }
      else if (!st.hold && st.i + 1 === i) { inV = sstep(0.62, 0.99, st.t); vis = inV > 0.001; }
      var g = giants[i];
      var was = wordState[i] && wordState[i].vis;
      if (vis !== was) { g.classList.toggle('vis', vis); if (!wordState[i]) wordState[i] = {}; wordState[i].vis = vis; }
      if (!vis) continue;
      setVar(g, '--in', inV, 'in', i);
      setVar(g, '--out', outV, 'out', i);
      if (anchOn(i)) {
        // the word lives in the picture: it rides on the camera that draws this picture now
        var outgoing = i === st.i;
        var cam = outgoing ? camOut : camIn;
        placeAnchor(i, cam || camAt(i, 0), outgoing ? 1 - outV * 1.3 : 1);
      }
    }
  }

  /* ---------- panels, rail, tone ---------- */
  var activeStop = -1, onSet = new Array(N), uiLight = null;
  function updateUI(st) {
    var atFooter = footer.getBoundingClientRect().top < window.innerHeight - 24;
    root.classList.toggle('at-footer', atFooter);
    for (var i = 0; i < N; i++) {
      var on;
      if (st.hold) on = st.i === i;
      else on = (st.i === i && st.t < 0.05) || (st.i + 1 === i && st.t > 0.97);
      if (atFooter && i === N - 1) on = false;
      if (on !== onSet[i]) {
        onSet[i] = on;
        panels[i].classList.toggle('is-on', on);
        stops[i].classList.toggle('is-on', on);
        if (!on && panels[i].classList.contains('open')) setOpen(panels[i], false);
      }
    }
    var u = st.hold ? st.i : st.i + st.t, near = Math.round(u);
    // during the white flash the bar goes dark so the name stays readable
    var light = !atFooter && (stops[near].classList.contains("tone-light") || flashNow > 0.3);
    if (light !== uiLight) { uiLight = light; root.classList.toggle('ui-light', light); }
    if (near !== activeStop) {
      activeStop = near;
      railLinks.forEach(function (a, i) {
        if (i === near) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        a.classList.toggle('passed', i < near);
      });
    }
  }

  /* ---------- loop ---------- */
  function frame(now) {
    if (!CAPTURE) {
      var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0.016; lastNow = now;
      clock += dt;
      targetY = window.scrollY;
      var d = targetY - curY, k = 1 - Math.pow(0.86, dt * 60);
      curY = Math.abs(d) < 0.5 ? targetY : curY + d * k;
      render();
      requestAnimationFrame(frame);
    }
  }

  /* ---------- navigation ---------- */
  function goStop(i, instant) {
    window.scrollTo({ top: stopY(i), behavior: instant || CAPTURE ? 'auto' : 'smooth' });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-demo')) return;
    var h = a.getAttribute('href'), m = /^#stop-(\d+)$/.exec(h), i = -1;
    if (m) i = +m[1] - 1; else if (h === '#visit') i = 5; else if (h === '#top') i = 0;
    if (i < 0) return;
    e.preventDefault();
    var here = stateAt(window.scrollY).i, far = Math.abs(i - here) > 2;
    goStop(i, far);
    if (far) { curY = targetY = stopY(i); render(); }
    if (h === '#visit') setTimeout(function () { document.getElementById('visit').focus({ preventScroll: true }); }, far ? 60 : 900);
    history.replaceState(null, '', h);
  });
  document.addEventListener('focusin', function (e) {
    var p = e.target.closest && e.target.closest('.panel');
    if (!p || p.classList.contains('is-on')) return;
    var i = panels.indexOf(p);
    if (i >= 0) { goStop(i, true); curY = targetY = stopY(i); render(); }
  });

  /* ---------- start ---------- */
  measure();
  try { initGL(); } catch (err) {
    console.warn('WebGL setup failed, static layout used:', err.message);
    root.classList.remove('scrolly'); startStatic(); return;
  }
  layout();
  var h0 = /^#stop-(\d+)$/.exec(location.hash);
  if (h0) window.scrollTo(0, stopY(Math.min(N - 1, +h0[1] - 1)));
  else if (location.hash === '#visit') window.scrollTo(0, stopY(5));
  curY = targetY = window.scrollY;
  startLoading(stateAt(curY).i);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); if (CAPTURE) render(); });
  window.addEventListener('resize', function () {
    var st = stateAt(window.scrollY), changed = measure();
    layout();
    window.scrollTo(0, st.hold ? yAt(st.i, true, st.h) : yAt(st.i, false, st.t));
    curY = targetY = window.scrollY;
    if (changed) startLoading(st.i);
  });
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
  cv.addEventListener('webglcontextrestored', function () { initGL(); startLoading(stateAt(curY).i); });
  if (!CAPTURE) requestAnimationFrame(frame); else render();

  /* ---------- capture hooks (headless recorder only) ---------- */
  var capWait = null;
  if (CAPTURE) {
    root.classList.add("cap");
    window.__cap = {
      ready: function () {
        return new Promise(function (r) { if (loaded >= N) r(); else capWait = r; })
          .then(function () { return document.fonts.ready; })
          .then(function () { layout(); render(); });
      },
      stopY: stopY,
      yAt: yAt,
      render: function () { curY = targetY = window.scrollY; render(); },
      tick: function (ms) {
        clock += ms / 1000;
        document.getAnimations().forEach(function (a) { a.pause(); a.currentTime = (a.currentTime || 0) + ms; });
      },
      info: function () { return { phone: phone, dpr: dpr, Vw: Vw, Vh: Vh, starts: starts, hold: holdPx, trans: transPx, docH: document.documentElement.scrollHeight }; }
    };
  }

  /* ================= shared by both modes ================= */
  // split each giant word into letters (inside the aria-hidden copy), each letter rides in a clip line
  function splitWords() {
    giants.forEach(function (g) {
      var gw = g.querySelector('.gw'); if (!gw) return;
      var parts = gw.querySelectorAll('.wd');
      var targets = parts.length ? Array.prototype.slice.call(parts) : [gw];
      var idx = 0;
      targets.forEach(function (t) {
        var txt = t.textContent; t.textContent = '';
        var ln = document.createElement('span'); ln.className = 'ln';
        for (var c = 0; c < txt.length; c++) {
          var ch = document.createElement('span'); ch.className = 'ch';
          ch.textContent = txt[c]; ch.style.setProperty('--i', idx++);
          ln.appendChild(ch);
        }
        t.appendChild(ln);
      });
    });
  }
  // size each free giant word to a share of the screen width (capped by height)
  function fitGiants() {
    var ph = isPhone(), vw = Math.min(window.innerWidth, document.documentElement.clientWidth || 1e9), vh = window.innerHeight;
    giants.forEach(function (g, i) {
      if (!g || g.classList.contains("g-anchor") && root.classList.contains("scrolly") && !(ph && g.hasAttribute("data-phone-free"))) return;
      var fit = parseFloat(g.getAttribute(ph ? 'data-fitm' : 'data-fit')) || 0.8;
      var gw = g.querySelector('.gw');
      g.style.fontSize = "100px";
      var disp = gw.style.display; gw.style.display = "inline-block";   // measure the word itself, not its box
      var w100 = gw.offsetWidth || 1;
      gw.style.display = disp;
      var fs = fit * vw / w100 * 100;
      var capF = parseFloat(g.getAttribute(ph ? 'data-capm' : 'data-cap')) || (ph ? 0.3 : 0.44);
      var cap = capF * vh / 0.8;
      g.style.fontSize = Math.min(fs, cap).toFixed(1) + 'px';
    });
  }
  // a panel marked p-follow sits just under its giant word
  function followPanels() {
    stops.forEach(function (s, i) {
      if (giants[i]) s.style.setProperty("--gh", giants[i].querySelector(".gw").offsetHeight + "px");
      var p = panels[i], g = giants[i];
      if (!p || !p.classList.contains('p-follow') || !g) return;
      var top = parseFloat(getComputedStyle(g).top) || 0;
      var gw = g.querySelector(".gw");
      p.style.top = Math.round(top + gw.offsetHeight + (isPhone() ? 16 : 28)) + 'px';
    });
  }
  function startStatic() {
    root.classList.add('static');
    var run = function () { fitGiants(); followPanels(); };
    run();
    window.addEventListener("load", run);
    requestAnimationFrame(function () { requestAnimationFrame(run); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
    window.addEventListener('resize', run);
    stops.forEach(function (s) { s.classList.add('is-on'); });
    if (params.has('capture')) {
      window.__cap = { ready: function () { return document.fonts.ready.then(run); }, render: function () {}, tick: function () {}, info: function () { return { static: true }; } };
    }
  }
  function setOpen(p, open) {
    p.classList.toggle('open', open);
    var b = p.querySelector('.more');
    if (!b) return;
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!b.classList.contains('more-cta')) b.textContent = open ? 'Less' : 'More';
    else b.textContent = open ? 'Close' : 'Plan my visit';
  }
  function wireCommon() {
    Array.prototype.forEach.call(document.querySelectorAll('.panel .more'), function (b) {
      b.addEventListener('click', function () { var p = b.closest('.panel'); setOpen(p, !p.classList.contains('open')); });
    });
    var toast = document.getElementById('toast'), tt;
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-demo]');
      if (!a) return;
      e.preventDefault();
      toast.textContent = a.getAttribute('data-demo');
      toast.classList.add('show'); clearTimeout(tt);
      tt = setTimeout(function () { toast.classList.remove('show'); }, 2800);
    });
    var form = document.getElementById('visit-form'), ok = document.getElementById('form-success'), err = document.getElementById('form-error');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.name, email = form.elements.email, sun = form.elements.sunday, bad = [];
      [name, email, sun].forEach(function (el) { el.removeAttribute('aria-invalid'); });
      if (!name.value.trim()) bad.push([name, 'your first name']);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) bad.push([email, 'a valid email']);
      if (!sun.value) bad.push([sun, 'a Sunday']);
      if (bad.length) {
        bad.forEach(function (b) { b[0].setAttribute('aria-invalid', 'true'); });
        err.textContent = 'Please add ' + bad.map(function (b) { return b[1]; }).join(', ') + '.';
        err.hidden = false; bad[0][0].focus({ preventScroll: true }); return;
      }
      err.hidden = true;
      document.getElementById('success-name').textContent = name.value.trim();
      document.getElementById('success-when').textContent = sun.value + ' at ' + form.elements.time.value;
      form.hidden = true; ok.hidden = false; ok.focus({ preventScroll: true });
    });
    document.getElementById('form-reset').addEventListener('click', function () {
      form.reset(); ok.hidden = true; form.hidden = false; form.elements.name.focus({ preventScroll: true });
    });
  }
})();
