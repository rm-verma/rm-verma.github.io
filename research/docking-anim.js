(function(){
  "use strict";
  var host = document.getElementById("dockScene");
  if(!host || typeof THREE === "undefined") return;

  var D2R = Math.PI / 180;
  // Gains from Section IV of arXiv:2607.02478.
  var G = {kR: 1, kth: 0.1, kps: 0.1, MR: 0.0317, Mth: 0.6963, Mps: 0.7, NR: 0.0766, Nth: 0.0178, Nps: 0.01, a: 0.9};
  var DT = 0.005, REC = 10, R_DOCK = 0.05, T_MAX = 80, SPEEDUP = 5;
  var COLORS = [0x2563eb, 0x0891b2, 0xc026d3], CSS = ["#2563eb", "#0891b2", "#c026d3"];

  function av(x, y, z, V, psU, thU){ return {p: [x, y, z], V: V, psU: psU * D2R, thU: thU * D2R}; }
  function ds(x, y, z, psF, thF){ return {p: [x, y, z], psF: psF * D2R, thF: thF * D2R}; }
  var O = av(0, 0, 0, 1.0, 10, 20);
  var SCENARIOS = {
    c1: [
      {label: "P1", v: O, d: ds(10, 10, 10, -45, -45)},
      {label: "P2", v: av(10, 0, 0, 0.5, 30, 60), d: ds(10, 10, 10, -45, -45)},
      {label: "P3", v: av(0, 10, 0, 1.5, 60, 0), d: ds(10, 10, 10, -45, -45)}
    ],
    c2: [
      {label: "D1", v: O, d: ds(10, 10, 20, -45, -45)},
      {label: "D2", v: O, d: ds(10, 5, 15, -45, -45)},
      {label: "D3", v: O, d: ds(5, 10, 20, -45, -45)}
    ],
    c3: [
      {label: "App1 (θF 10°, ψF 20°)", v: O, d: ds(10, 10, 10, 20, 10)},
      {label: "App2 (θF 30°, ψF 60°)", v: O, d: ds(10, 10, 10, 60, 30)},
      {label: "App3 (θF 60°, ψF 0°)", v: O, d: ds(10, 10, 10, 0, 60)}
    ]
  };

  // ── model: kinematics (1)–(6), control law (29) with F from (36) and G⁻¹ from (28) ──
  function sm(M, N, S){ return M * Math.pow(Math.abs(S), G.a) * Math.sign(S) + N * S; }
  function rates(s, thF, psF, out, acc){
    var R = s[0], th = s[1], ps = s[2], V = s[3], tU = s[4], pU = s[5];
    var ct = Math.cos(th), st = Math.sin(th), tt = Math.tan(th);
    var cU = Math.cos(tU), sU = Math.sin(tU), cp = Math.cos(pU), sp = Math.sin(pU);
    var Rd = -V * cU * cp, thd = -V * sU / R, psd = -V * cU * sp / (R * ct);
    var f1 = V * V / R * (sU * sU + cU * cU * sp * sp) - G.kR * V * cU * cp;
    var f2 = -V * V / (R * R) * (cU * cU * sp * sp * tt + 2 * sU * cU * cp) - G.kth * V * sU / R;
    var f3 = 2 * V * V / (R * R * ct) * sp * cU * (sU * tt - cU * cp) - G.kps * V * cU * sp / (R * ct);
    var w1 = f1 + sm(G.MR, G.NR, Rd + G.kR * R);
    var w2 = f2 + sm(G.Mth, G.Nth, thd + G.kth * (th - thF));
    var w3 = f3 + sm(G.Mps, G.Nps, psd + G.kps * (ps - psF));
    var ax = cU * cp * w1 + R * sU * w2 + R * ct * cU * sp * w3;
    var ay = -sp * w1 + R * ct * cp * w3;
    var az = -sU * cp * w1 + R * cU * w2 - R * ct * sU * sp * w3;
    out[0] = Rd; out[1] = thd; out[2] = psd; out[3] = ax;
    out[4] = az / V - psd * st * sp - thd * cp;
    out[5] = ay / (V * cU) + psd * Math.tan(tU) * cp * st - psd * ct - thd * Math.tan(tU) * sp;
    if(acc){ acc[0] = ax; acc[1] = ay; acc[2] = az; }
  }

  function losBasis(th, ps){
    var ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ps), sp = Math.sin(ps);
    return {x: [ct * cp, ct * sp, st], y: [-sp, cp, 0], z: [-st * cp, -st * sp, ct]};
  }
  // paper frame (z up) → three.js frame (y up)
  function toScene(v){ return new THREE.Vector3(v[0], v[2], -v[1]); }

  function simulate(run){
    var D = run.d.p, P = run.v.p, thF = run.d.thF, psF = run.d.psF;
    var dx = D[0] - P[0], dy = D[1] - P[1], dz = D[2] - P[2];
    var ps = Math.atan2(dy, dx);
    while(ps - psF > Math.PI) ps -= 2 * Math.PI;
    while(ps - psF < -Math.PI) ps += 2 * Math.PI;
    var s = [Math.hypot(dx, dy, dz), Math.atan2(dz, Math.hypot(dx, dy)), ps, run.v.V, run.v.thU, run.v.psU];
    var k1 = [], k2 = [], k3 = [], k4 = [], tmp = [0, 0, 0, 0, 0, 0];
    var samples = [], t = 0, step = 0;
    function record(){
      var b = losBasis(s[1], s[2]), cU = Math.cos(s[4]);
      var dir = [0, 1, 2].map(function(i){ return cU * Math.cos(s[5]) * b.x[i] + cU * Math.sin(s[5]) * b.y[i] + Math.sin(s[4]) * b.z[i]; });
      var p = [D[0] - s[0] * b.x[0], D[1] - s[0] * b.x[1], D[2] - s[0] * b.x[2]];
      var f = losBasis(thF, psF).x;
      var err = Math.acos(Math.min(1, b.x[0] * f[0] + b.x[1] * f[1] + b.x[2] * f[2])) / D2R;
      samples.push({t: t, p: toScene(p), dir: toScene(dir), R: s[0], V: s[3], err: err});
    }
    record();
    while(t < T_MAX && s[0] > R_DOCK){
      rates(s, thF, psF, k1);
      for(var i = 0; i < 6; i++) tmp[i] = s[i] + DT / 2 * k1[i];
      rates(tmp, thF, psF, k2);
      for(i = 0; i < 6; i++) tmp[i] = s[i] + DT / 2 * k2[i];
      rates(tmp, thF, psF, k3);
      for(i = 0; i < 6; i++) tmp[i] = s[i] + DT * k3[i];
      rates(tmp, thF, psF, k4);
      for(i = 0; i < 6; i++) s[i] += DT / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      t += DT; step++;
      if(!s.every(isFinite)) break;
      if(step % REC === 0 || s[0] <= R_DOCK) record();
    }
    return samples;
  }

  // ── UI ──
  var $ = function(id){ return document.getElementById(id); };
  var ui = {
    play: $("dockPlay"), replay: $("dockReplay"), scen: $("dockScenario"), custom: $("dockCustom"),
    az: $("dockAz"), azOut: $("dockAzOut"), el: $("dockEl"), elOut: $("dockElOut"),
    legend: $("dockLegend"), t: $("dockT"), R: $("dockR"), V: $("dockV"), ang: $("dockAng"),
    chartR: $("dockChartR"), chartV: $("dockChartV")
  };

  // ── scene ──
  var renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf6f7fc);
  var camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  var controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe4f2, 0.95));
  var sun = new THREE.DirectionalLight(0xffffff, 0.65);
  sun.position.set(10, 25, 12);
  scene.add(sun);
  var grid = new THREE.GridHelper(60, 60, 0xc7cbe0, 0xe2e6f0);
  scene.add(grid);

  var navy = new THREE.MeshStandardMaterial({color: 0x0a2540, roughness: 0.5, metalness: 0.3});
  var plateMat = new THREE.MeshStandardMaterial({color: 0x312e81, roughness: 0.6});
  var corridorMat = new THREE.MeshBasicMaterial({color: 0x6366f1, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false});
  var axisMat = new THREE.LineDashedMaterial({color: 0x4f46e5, dashSize: 0.35, gapSize: 0.22});
  function makeStation(){
    var g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 16, 48), navy));
    var plate = new THREE.CylinderGeometry(0.9, 0.9, 0.12, 40); plate.rotateX(Math.PI / 2); plate.translate(0, 0, -0.35);
    g.add(new THREE.Mesh(plate, plateMat));
    var post = new THREE.BoxGeometry(0.2, 0.2, 1.4); post.translate(0, 0, -1.05);
    g.add(new THREE.Mesh(post, navy));
    var cone = new THREE.ConeGeometry(1.6, 8, 40, 1, true); cone.rotateX(-Math.PI / 2); cone.translate(0, 0, 4);
    g.add(new THREE.Mesh(cone, corridorMat));
    var axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 8)]), axisMat);
    axis.computeLineDistances();
    g.add(axis);
    return g;
  }
  var stations = [0, 1, 2].map(function(){ var g = makeStation(); scene.add(g); return g; });

  var MAX_PTS = Math.ceil(T_MAX / (DT * REC)) + 4;
  var vehicles = COLORS.map(function(c){
    var mat = new THREE.MeshStandardMaterial({color: c, roughness: 0.4, metalness: 0.2});
    var g = new THREE.Group();
    var body = new THREE.CylinderGeometry(0.14, 0.14, 0.8, 20); body.rotateX(Math.PI / 2);
    var nose = new THREE.ConeGeometry(0.14, 0.3, 20); nose.rotateX(Math.PI / 2); nose.translate(0, 0, 0.55);
    var finH = new THREE.BoxGeometry(0.55, 0.03, 0.16); finH.translate(0, 0, -0.33);
    var finV = new THREE.BoxGeometry(0.03, 0.55, 0.16); finV.translate(0, 0, -0.33);
    [body, nose, finH, finV].forEach(function(geo){ g.add(new THREE.Mesh(geo, mat)); });
    g.scale.setScalar(1.5);
    scene.add(g);
    var tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_PTS * 3), 3));
    var trail = new THREE.Line(tg, new THREE.LineBasicMaterial({color: c, transparent: true, opacity: 0.85}));
    scene.add(trail);
    var start = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), new THREE.MeshStandardMaterial({color: 0xd946ef}));
    scene.add(start);
    return {g: g, trail: trail, start: start, samples: null};
  });

  // ── state ──
  var runs = [], tEnd = 1, t = 0, playing = false, dirty = true, chartMax = {R: 1, V: 1};

  function sampleAt(v, tt){
    var S = v.samples, i = Math.min(Math.floor(tt / (DT * REC)), S.length - 1);
    var a = S[i], b = S[Math.min(i + 1, S.length - 1)];
    if(a === b || tt >= S[S.length - 1].t) return {s: S[S.length - 1], i: S.length - 1, p: S[S.length - 1].p};
    var u = (tt - a.t) / (b.t - a.t);
    return {s: a, i: i, p: a.p.clone().lerp(b.p, u)};
  }

  function build(){
    var key = ui.scen.value;
    runs = key === "custom"
      ? [{label: "AV from origin", v: O, d: ds(10, 10, 10, +ui.az.value, +ui.el.value)}]
      : SCENARIOS[key];
    ui.custom.hidden = key !== "custom";
    var box = new THREE.Box3(), seen = {};
    tEnd = 0; chartMax = {R: 0, V: 0};
    vehicles.forEach(function(v, i){
      var run = runs[i], on = !!run;
      v.g.visible = v.trail.visible = v.start.visible = on;
      var key = run ? [run.d.p.join(","), run.d.thF, run.d.psF].join("|") : "";
      stations[i].visible = on && !seen[key];
      seen[key] = true;
      if(!on){ v.samples = null; return; }
      v.samples = simulate(run);
      var pos = v.trail.geometry.attributes.position;
      v.samples.forEach(function(s, k){ pos.setXYZ(k, s.p.x, s.p.y, s.p.z); box.expandByPoint(s.p); chartMax.R = Math.max(chartMax.R, s.R); chartMax.V = Math.max(chartMax.V, s.V); });
      pos.needsUpdate = true;
      v.start.position.copy(v.samples[0].p);
      tEnd = Math.max(tEnd, v.samples[v.samples.length - 1].t);
      var D = toScene(run.d.p), f = losBasis(run.d.thF, run.d.psF).x;
      stations[i].position.copy(D);
      stations[i].lookAt(D.clone().sub(toScene(f)));
      box.expandByPoint(D);
      box.expandByPoint(D.clone().sub(toScene(f).multiplyScalar(8)));
    });
    var c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2 + 2;
    controls.target.copy(c);
    camera.position.copy(c).add(new THREE.Vector3(-1.1, 0.75, 1.0).normalize().multiplyScalar(r * 2.3));
    controls.minDistance = r * 0.6; controls.maxDistance = r * 6;
    grid.position.set(c.x, box.min.y - 0.01, c.z);
    ui.legend.innerHTML = runs.map(function(run, i){
      return '<span class="leg"><i style="background:' + CSS[i] + '"></i>' + run.label + "</span>";
    }).join("") + '<span class="leg"><i class="sq"></i>Start</span><span class="leg"><i class="cone"></i>Approach corridor</span>';
    reset(true);
  }

  function reset(autoplay){
    t = 0;
    playing = !!autoplay;
    ui.play.textContent = playing ? "Pause" : "Play";
    update();
  }

  function update(){
    vehicles.forEach(function(v){
      if(!v.samples) return;
      var q = sampleAt(v, t);
      v.g.position.copy(q.p);
      v.g.lookAt(q.p.clone().add(q.s.dir));
      v.trail.geometry.setDrawRange(0, q.i + 1);
    });
    var lead = sampleAt(vehicles[0], t).s;
    ui.t.textContent = t.toFixed(1) + " s";
    ui.R.textContent = lead.R.toFixed(2) + " m";
    ui.V.textContent = lead.V.toFixed(2) + " m/s";
    ui.ang.textContent = lead.err.toFixed(1) + "°";
    drawCharts();
    dirty = true;
  }

  // ── charts ──
  function drawChart(canvas, key, maxY, unit){
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if(!w || !h) return;
    if(canvas.width !== Math.round(w * dpr)){ canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    var c = canvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    var L = 34, B = 20, T = 10, pw = w - L - 12, ph = h - T - B;
    c.strokeStyle = "#e2e8f0"; c.lineWidth = 1; c.fillStyle = "#66768c"; c.font = "11px Inter, system-ui, sans-serif";
    for(var i = 0; i <= 4; i++){
      var y = T + ph * i / 4;
      c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.stroke();
      c.fillText((maxY * (1 - i / 4)).toFixed(maxY < 5 ? 1 : 0), 4, y + 4);
    }
    c.fillText("0", L - 4, h - 5);
    c.fillText(Math.round(tEnd) + " s", L + pw - 26, h - 5);
    c.strokeStyle = "#c7cbe0"; c.setLineDash([3, 3]);
    var xt = L + pw * Math.min(t, tEnd) / tEnd;
    c.beginPath(); c.moveTo(xt, T); c.lineTo(xt, T + ph); c.stroke();
    c.setLineDash([]);
    vehicles.forEach(function(v, idx){
      if(!v.samples) return;
      c.strokeStyle = CSS[idx]; c.lineWidth = 2; c.beginPath();
      var S = v.samples, n = sampleAt(v, t).i;
      for(var k = 0; k <= n; k++){
        var x = L + pw * S[k].t / tEnd, yy = T + ph * (1 - S[k][key] / maxY);
        if(k) c.lineTo(x, yy); else c.moveTo(x, yy);
      }
      c.stroke();
    });
  }
  function drawCharts(){
    drawChart(ui.chartR, "R", Math.ceil(chartMax.R / 5) * 5);
    drawChart(ui.chartV, "V", Math.ceil(chartMax.V * 2) / 2);
  }

  // ── loop ──
  var visible = false, prev = performance.now();
  controls.addEventListener("change", function(){ dirty = true; });
  function frame(now){
    requestAnimationFrame(frame);
    var dt = Math.min((now - prev) / 1000, 0.1);
    prev = now;
    if(!visible) return;
    var moving = controls.update();
    if(playing){
      t = Math.min(t + dt * SPEEDUP, tEnd);
      update();
      if(t >= tEnd){ playing = false; ui.play.textContent = "Play"; }
    }
    if(!dirty && !moving) return;
    dirty = false;
    renderer.render(scene, camera);
  }

  function resize(){
    var w = host.clientWidth, h = host.clientHeight;
    if(!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    drawCharts();
  }
  if("ResizeObserver" in window) new ResizeObserver(resize).observe(host);
  window.addEventListener("resize", resize);

  ui.play.addEventListener("click", function(){
    if(t >= tEnd){ reset(true); return; }
    playing = !playing;
    ui.play.textContent = playing ? "Pause" : "Play";
  });
  ui.replay.addEventListener("click", function(){ reset(true); });
  ui.scen.addEventListener("change", build);
  function onAngle(){
    ui.azOut.textContent = ui.az.value + "°";
    ui.elOut.textContent = ui.el.value + "°";
    build();
  }
  ui.az.addEventListener("change", onAngle);
  ui.el.addEventListener("change", onAngle);
  ui.az.addEventListener("input", function(){ ui.azOut.textContent = ui.az.value + "°"; });
  ui.el.addEventListener("input", function(){ ui.elOut.textContent = ui.el.value + "°"; });

  resize();
  build();
  playing = false;
  ui.play.textContent = "Play";
  renderer.render(scene, camera);

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches, started = false;
  if("IntersectionObserver" in window){
    new IntersectionObserver(function(entries){
      visible = entries[0].isIntersecting;
      if(visible){ dirty = true; if(!started && !reduce){ started = true; reset(true); } }
    }, {threshold: 0.25}).observe(host);
  } else {
    visible = true;
    if(!reduce) reset(true);
  }
  requestAnimationFrame(frame);
})();
