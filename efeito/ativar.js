/* VOSTY DESIGN - efeito "projeto a nascer" (linhas de desenho técnico sobre fotos de interiores).
   Autónomo: acrescenta-se à página sem alterar o resto do site. Usa WebGL2 e as imagens efeito-*.jpg/png na raiz do site.
   Se algo falhar, o desenho de linhas original do site continua visível. */
(function () {
  var cs = document.currentScript;
  var ROOT = cs ? cs.src.replace(/[^\/]*$/, '') : 'efeito/';
  var BASE = ROOT.replace(/efeito\/$/, '') + 'efeito-';
  var S = 11, O = 1.6, STEP = S - O;
  var W0 = 1080, H0 = 1935, CROP = 4, OH0 = 1920;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var params = new URLSearchParams(location.search);
  var freezeAt = params.has('t') ? parseFloat(params.get('t')) : null;
  if (params.get('efeito') === '0') return;           // ?efeito=0 desliga (para comparar)

  /* ---------- 1) CSS ---------- */
  var css = '' +
    '.ef{position:absolute;pointer-events:none;overflow:hidden;z-index:0;opacity:0;transition:opacity 1.2s ease}' +
    '.ef.pronto{opacity:1}' +
    '.ef canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block}' +
    '.ef-on > svg.bp,.ef-on > .vp{opacity:0!important;transition:opacity 1s}' +
    /* moldura suave: as bordas desvanecem para o fundo */
    '.ef.quadro{-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent),linear-gradient(180deg,transparent,#000 6%,#000 94%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent),linear-gradient(180deg,transparent,#000 6%,#000 94%,transparent);mask-composite:intersect}' +
    /* faixa "Soluções completas": janela mais pequena à direita, mostra o ambiente inteiro e fica nítida */
    '@media(min-width:901px){#especialidades{min-height:660px}}' +
    '#especialidades > .ef.quadro{top:0;height:100%;width:auto;aspect-ratio:1/1;max-width:56vw;left:auto;right:max(var(--pad),calc((100vw - var(--maxw)) / 2 + var(--pad)));-webkit-mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent),linear-gradient(180deg,transparent,#000 4%,#000 96%,transparent);mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent),linear-gradient(180deg,transparent,#000 4%,#000 96%,transparent)}' +
    '@media(max-width:900px){#especialidades > .ef.quadro{top:0;left:0;right:0;bottom:0;height:auto;-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,.42));mask-image:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,.42));-webkit-mask-composite:source-over;mask-composite:add}}' +
    /* cartão no fim do portfólio, ao lado das fotos das obras */
    '.ef-card{break-inside:avoid;margin:0 0 12px;position:relative;aspect-ratio:4/5;border-radius:6px;overflow:hidden;background:#F4F0EC;box-shadow:0 22px 44px -22px rgba(0,0,0,.35)}' +
    '.ef-card > .ef.quadro{inset:0;-webkit-mask-image:none;mask-image:none}' +
    /* coluna ao lado dos 3 vídeos: janela mais pequena e centrada, em vez de ocupar a coluna toda */
    '#videos .vart > .ef{top:3%;height:94%;width:auto;aspect-ratio:5/6;max-width:100%;left:50%;transform:translateX(-50%)}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- 2) onde entra ---------- */
  var SLOTS = [
    { host: '#especialidades', scenes: ['cozinha2', 'cozinha2'], fx: .5, fy: .5, fit: { h: 1080, cy: 815 } },
    { host: '#portfolio-grid > .ef-card', scenes: ['banho', 'cozinha', 'escritorio'], fx: .5, fy: .55 },
    { host: '#videos .vart',   scenes: ['sala', 'oficina'],               fx: .5, fy: .5 }
  ];

  /* ---------- 3) o efeito (um por zona) ---------- */
  function createFx(stage, gl, txt, cfg) {
  var ctx = txt.getContext('2d');
  var g = gl.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: freezeAt !== null });
  if (!g) return null;

  var VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = '#version 300 es\nprecision highp float;precision highp int;\n' +
    'uniform vec2 uCanvas,uC;uniform float uK;uniform float uTA,uTB,uMix,uTwo,uFade,uDirA,uDirB,uEdge;\n' +
    'uniform sampler2D phA,idA,alA,tmA,phB,idB,alB,tmB,uNoise;\n' +
    'out vec4 o;\n' +
    'const vec3 NAVY=vec3(22.,35.,59.)/255.;const vec3 PAPER=vec3(244.,240.,236.)/255.;\n' +
    'const vec2 R=vec2(1080.,1935.);\n' +
    'float ss(float x,float a,float b){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n' +
    'float ez(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}\n' +
    'vec3 scene(sampler2D ph,sampler2D idt,sampler2D alt,sampler2D tm,float t,float dir,vec2 px){\n' +
    '  float u=t/' + S.toFixed(1) + ';float sc=1.+0.07*u;vec2 c0=vec2(540.,1935.*0.58);\n' +
    '  vec2 dr=vec2(-22.*u*dir,18.*u);\n' +
    '  vec2 src=(px-dr-c0)/sc+c0;vec2 uv=src/R;\n' +
    '  vec3 col=texture(ph,uv).rgb;float gy=dot(col,vec3(.299,.587,.114));\n' +
    '  float sat=.15+.85*ss(t,.4,3.6);float pa=.25+.75*ss(t,.4,3.2);\n' +
    '  vec3 v=vec3(gy)+(col-vec3(gy))*sat;v=PAPER+(v-PAPER)*pa;\n' +
    '  float diag=src.x/R.x*.45+src.y/R.y*.55;float nz=texture(uNoise,uv).r;\n' +
    '  float prog=t/3.4*1.5-.1;float rev=1.-ss(diag+(nz-.5)*.35,prog-.12,prog);\n' +
    '  float a=texture(alt,uv).r;float la=a*rev*.30;\n' +
    '  vec3 idc=texture(idt,uv).rgb*255.;float gid=floor(idc.r+.5)+256.*floor(idc.g+.5);\n' +
    '  if(gid<65000.&&a>.05){\n' +
    '    vec4 q4=texelFetch(tm,ivec2(int(gid),0),0);float ts=q4.x,P=q4.y,dd=q4.z,ee=q4.w;\n' +
    '    float tau=t-ts;\n' +
    '    if(tau>=0.){\n' +
    '      float cc=mod(tau,P);float cyc=floor(tau/P);bool fl=mod(cyc,2.)>.5;\n' +
    '      float s=idc.b/255.;float sg=fl?1.-s:s;\n' +
    '      float v0=cc<dd?0.:(cc<P-ee?0.:ez((cc-(P-ee))/ee));float v1=cc<dd?ez(cc/dd):1.;\n' +
    '      bool hold=cc>=dd&&cc<P-ee;float q=clamp((cc-dd)/max(P-ee-dd,.001),0.,1.);\n' +
    '      bool vis=sg>=v0-.0004&&sg<=v1+.0004;\n' +
    '      bool pul=vis&&hold&&sg>=q-.10&&sg<=q;\n' +
    '      if(vis){float val=pul?min(1.,a*1.5):a*.88;la=max(la,val);}\n' +
    '    }\n' +
    '  }\n' +
    '  vec3 res=mix(v,NAVY,clamp(la,0.,1.));\n' +
    '  if(uEdge>.5){float e=ss(uv.x,0.,.05)*ss(1.-uv.x,0.,.05)*ss(uv.y,0.,.03)*ss(1.-uv.y,0.,.03);res=mix(PAPER,res,e);}\n' +
    '  return res;\n' +
    '}\n' +
    'void main(){\n' +
    '  vec2 px=uC+(vec2(gl_FragCoord.x,uCanvas.y-gl_FragCoord.y)-uCanvas*.5)/uK;\n' +
    '  vec3 A=scene(phA,idA,alA,tmA,uTA,uDirA,px);vec3 outc=A;\n' +
    '  if(uTwo>.5){\n' +
    '    vec3 B=scene(phB,idB,alB,tmB,uTB,uDirB,px);\n' +
    '    float dg=px.x/R.x*.45+px.y/R.y*.55;float nz=texture(uNoise,px/R).r;\n' +
    '    float e=uMix*1.5-.25;float m=1.-ss(dg+(nz-.5)*.2,e-.15,e);\n' +
    '    outc=mix(A,B,m);\n' +
    '  }\n' +
    '  outc=PAPER+(outc-PAPER)*uFade;\n' +
    '  o=vec4(outc,1.);\n' +
    '}';

  function sh(type, s) {
    var o = g.createShader(type); g.shaderSource(o, s); g.compileShader(o);
    if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o));
    return o;
  }
  var prog = g.createProgram();
  g.attachShader(prog, sh(g.VERTEX_SHADER, VS)); g.attachShader(prog, sh(g.FRAGMENT_SHADER, FS));
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) { console.error(g.getProgramInfoLog(prog)); return null; }
  g.useProgram(prog);
  var buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  var loc = g.getAttribLocation(prog, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  var U = {}; ['uCanvas', 'uC', 'uK', 'uTA', 'uTB', 'uMix', 'uTwo', 'uFade', 'uDirA', 'uDirB', 'uEdge'].forEach(function (n) { U[n] = g.getUniformLocation(prog, n); });
  var units = { phA: 0, idA: 1, alA: 2, tmA: 3, phB: 4, idB: 5, alB: 6, tmB: 7, uNoise: 8 };
  Object.keys(units).forEach(function (n) { g.uniform1i(g.getUniformLocation(prog, n), units[n]); });

  function tex2d(img, nearest) {
    var t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    var f = nearest ? g.NEAREST : g.LINEAR;
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, f); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, f);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.MIRRORED_REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.MIRRORED_REPEAT);
    return t;
  }
  function texData(n, arr) {
    var t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, n, 1, 0, g.RGBA, g.FLOAT, new Float32Array(arr));
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return t;
  }
  (function () {
    var w = 48, h = 86, d = new Uint8Array(w * h * 4), r = 7;
    function rnd() { r = (r * 16807) % 2147483647; return r / 2147483647; }
    var raw = []; for (var i = 0; i < w * h; i++) raw.push(rnd());
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var s = 0, c = 0;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy)); s += raw[yy * w + xx]; c++;
      }
      var v = Math.round(255 * Math.min(1, Math.max(0, (s / c - .3) / .4))); var k = (y * w + x) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
    }
    var t = g.createTexture(); g.activeTexture(g.TEXTURE0 + 8); g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, d);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.MIRRORED_REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.MIRRORED_REPEAT);
  })();

  function loadImg(url) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = url; }); }
  var scenes = [];
  function loadScene(name) {
    return Promise.all([loadImg(BASE + name + '.jpg'), loadImg(BASE + name + '-id.png'), loadImg(BASE + name + '-a.png'),
      fetch(BASE + name + '.json').then(function (r) { return r.json(); })]).then(function (a) {
      g.activeTexture(g.TEXTURE0);
      return { name: name, ph: tex2d(a[0], false), id: tex2d(a[1], true), al: tex2d(a[2], false), tm: texData(a[3].n, a[3].tm), meta: a[3] };
    });
  }

  /* o quadro mostra uma janela da foto (modo "cover"), centrada em (fx, fy) */
  var cw = 0, ch = 0, K = 1, CX = 540, CY = 964;
  function resize() {
    var r = stage.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var k0 = Math.max(r.width / W0, r.height / OH0) * dpr, f = k0 > 1.1 ? 1.1 / k0 : 1;
    var w = Math.round(r.width * dpr * f), h = Math.round(r.height * dpr * f);
    if (w !== cw || h !== ch) { cw = w; ch = h; gl.width = txt.width = cw; gl.height = txt.height = ch; g.viewport(0, 0, cw, ch); }
    if (cfg.fit) {                                   /* imagem inteira dentro do quadro */
      K = Math.min(cw / W0, ch / cfg.fit.h); CX = W0 / 2; CY = cfg.fit.cy;
    } else {
      K = Math.max(cw / W0, ch / OH0);
      var hw = cw / 2 / K, hh = ch / 2 / K;
      CX = Math.min(W0 - hw, Math.max(hw, cfg.fx * W0));
      CY = Math.min(H0 - hh, Math.max(hh, cfg.fy * H0)) + CROP * 0;
    }
    return true;
  }

  function hash(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
  function labelText(it, t) {
    var cur = it.v, ts = it.t0;
    for (var i = 0; i < it.ch.length; i++) if (t >= it.ch[i][0]) { cur = it.ch[i][1]; ts = it.ch[i][0]; }
    var s = String(cur), age = t - ts;
    if (age < .5) {
      var n = Math.floor(age / .5 * s.length), o = '';
      for (var k = 0; k < s.length; k++) o += k < n ? s[k] : Math.floor(hash(Math.floor(t * 18) + k * 3.1 + it.x) * 10);
      return o;
    }
    return s;
  }
  function drawLabels(sc, t, alpha) {
    var u = t / S, z = 1 + .07 * u, dx = -22 * u * sc.meta.dir, dy = 18 * u, cx0 = 540, cy0 = 1935 * .58;
    ctx.font = '300 ' + Math.max(11, Math.round(22 * K)) + 'px ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace';
    ctx.textBaseline = 'alphabetic';
    sc.meta.plan.forEach(function (it) {
      if (t < it.t0 || t > S - .2) return;
      var X = z * (it.x - cx0) + cx0 + dx, Y = z * (it.y - cy0) + cy0 + dy;
      var x = (X - CX) * K + cw / 2, y = (Y - (CY + CROP)) * K + ch / 2;
      if (x < -60 || x > cw || y < 0 || y > ch + 20) return;
      var a = Math.min(1, (t - it.t0) / .6) * alpha * .92;
      ctx.fillStyle = 'rgba(22,35,59,' + a.toFixed(3) + ')';
      ctx.fillText(labelText(it, t), x, y);
    });
  }

  var t0 = null, running = false, visible = false, ready = false;
  function frame(now) {
    running = false;
    if (!ready || !visible) return;
    if (!resize()) return;
    var T;
    if (freezeAt !== null) T = freezeAt; else { if (t0 === null) t0 = now; T = (now - t0) / 1000; }
    if (reduced && freezeAt === null) T = 5.2;
    var n = scenes.length, cyc = STEP * n, tt = T % cyc, act = [];
    for (var i = 0; i < n; i++) { var tl = ((tt - i * STEP) % cyc + cyc) % cyc; if (tl < S) act.push({ i: i, t: tl }); }
    var A = act[0], B = act.length > 1 ? act[1] : null;
    if (B && B.t > A.t) { var tmp = A; A = B; B = tmp; }
    var fade = Math.min(1, T / .8);
    g.uniform2f(U.uCanvas, cw, ch); g.uniform2f(U.uC, CX, CY + CROP); g.uniform1f(U.uK, K); g.uniform1f(U.uEdge, cfg.fit ? 1 : 0);
    function bind(sc, off) {
      g.activeTexture(g.TEXTURE0 + off); g.bindTexture(g.TEXTURE_2D, sc.ph);
      g.activeTexture(g.TEXTURE0 + off + 1); g.bindTexture(g.TEXTURE_2D, sc.id);
      g.activeTexture(g.TEXTURE0 + off + 2); g.bindTexture(g.TEXTURE_2D, sc.al);
      g.activeTexture(g.TEXTURE0 + off + 3); g.bindTexture(g.TEXTURE_2D, sc.tm);
    }
    var sa = scenes[A.i]; bind(sa, 0);
    g.uniform1f(U.uTA, A.t); g.uniform1f(U.uDirA, sa.meta.dir);
    ctx.clearRect(0, 0, cw, ch);
    if (B) {
      var sb = scenes[B.i]; bind(sb, 4);
      g.uniform1f(U.uTB, B.t); g.uniform1f(U.uDirB, sb.meta.dir);
      g.uniform1f(U.uMix, Math.min(1, B.t / O)); g.uniform1f(U.uTwo, 1);
      var r = Math.min(1, B.t / O);
      drawLabels(sa, A.t, (1 - r) * fade); drawLabels(sb, B.t, r * fade);
    } else {
      g.uniform1f(U.uTwo, 0); g.uniform1f(U.uMix, 0);
      drawLabels(sa, A.t, fade);
    }
    g.uniform1f(U.uFade, fade);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    stage.setAttribute('data-quadro', '1');
    if (!stage.classList.contains('pronto')) { stage.classList.add('pronto'); stage.parentNode.classList.add('ef-on'); }
    if (freezeAt === null && !reduced) { running = true; requestAnimationFrame(frame); }
  }
  function kick() { if (!running && ready && visible) { running = true; requestAnimationFrame(frame); } }

  Promise.all(cfg.scenes.map(loadScene)).then(function (all) {
    scenes = all; ready = true; kick();
  }).catch(function (e) { console.error(e); stage.parentNode.removeChild(stage); });

  return { setVisible: function (v) { visible = v; if (v) { t0 = t0; kick(); } }, kick: kick };
  }

  /* ---------- 4) arranque: só carrega quando a zona está perto do ecrã ---------- */
  function start() {
    var grid = document.getElementById('portfolio-grid');
    if (grid && !grid.querySelector('.ef-card')) { var card = document.createElement('div'); card.className = 'ef-card'; card.setAttribute('aria-hidden', 'true'); grid.appendChild(card); }
    SLOTS.forEach(function (cfg) {
      var host = document.querySelector(cfg.host);
      if (!host) return;
      var stage = document.createElement('div'); stage.className = 'ef quadro'; stage.setAttribute('aria-hidden', 'true');
      var gl = document.createElement('canvas'), tx = document.createElement('canvas');
      stage.appendChild(gl); stage.appendChild(tx); host.insertBefore(stage, host.firstChild);
      var fx = null;
      function boot() {
        if (fx !== null) return;
        fx = createFx(stage, gl, tx, cfg) || false;
        if (!fx) { stage.parentNode && stage.parentNode.removeChild(stage); }
      }
      if (!('IntersectionObserver' in window)) { boot(); if (fx) fx.setVisible(true); return; }
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { boot(); if (fx) fx.setVisible(true); } else if (fx) fx.setVisible(false);
        });
      }, { rootMargin: '200px 0px' }).observe(host);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
