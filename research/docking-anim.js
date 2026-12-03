(function(){
  "use strict";
  var host = document.getElementById("dockScene");
  if(!host || typeof THREE === "undefined") return;

  var DEG = Math.PI / 180;
  var COLORS = [0x2563eb, 0x0891b2, 0xc026d3];
  var CSS_COLORS = ["#2563eb", "#0891b2", "#c026d3"];
  var STARTS = [
    {R: 11, th: -15 * DEG, ps: -70 * DEG},
    {R: 12, th:  45 * DEG, ps: 110 * DEG},
    {R: 10, th:   5 * DEG, ps: 200 * DEG}
  ];
  // Visual gains: range decays more slowly than the LOS angles so the paths curve onto the approach axis.
  var K = {R: 0.32, th: 0.85, ps: 0.85};
  var SPEEDUP = 2.2, R_STOP = 0.02;
  var T_END = Math.log(12 / R_STOP) / K.R;

  var $ = function(id){ return document.getElementById(id); };
  var ui = {
    play: $("dockPlay"), replay: $("dockReplay"), count: $("dockCount"),
    az: $("dockAz"), azOut: $("dockAzOut"), el: $("dockEl"), elOut: $("dockElOut"),
    t: $("dockT"), R: $("dockR"), V: $("dockV"), ang: $("dockAng"),
    chartR: $("dockChartR"), chartV: $("dockChartV")
  };

  var thF = +ui.el.value * DEG, psF = +ui.az.value * DEG;

  function dir(th, ps){ return new THREE.Vector3(Math.cos(th) * Math.cos(ps), Math.sin(th), Math.cos(th) * Math.sin(ps)); }

  function posAt(s, t){
    var R = s.R * Math.exp(-K.R * t);
    var th = thF + (s.th - thF) * Math.exp(-K.th * t);
    var ps = psF + (s.ps - psF) * Math.exp(-K.ps * t);
    return dir(th, ps).multiplyScalar(R);
  }

  // ── scene ──
  var renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf6f7fc);
  var camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
  camera.position.set(-15, 8, 15);
  var controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 6;
  controls.maxDistance = 45;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe4f2, 0.95));
  var sun = new THREE.DirectionalLight(0xffffff, 0.65);
  sun.position.set(8, 14, 6);
  scene.add(sun);
  var grid = new THREE.GridHelper(30, 30, 0xc7cbe0, 0xe2e6f0);
  grid.position.y = -6;
  scene.add(grid);

  var navy = new THREE.MeshStandardMaterial({color: 0x0a2540, roughness: 0.5, metalness: 0.3});
  var station = new THREE.Group();
  station.add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 16, 48), navy));
  var plate = new THREE.CylinderGeometry(0.9, 0.9, 0.12, 40);
  plate.rotateX(Math.PI / 2); plate.translate(0, 0, -0.35);
  station.add(new THREE.Mesh(plate, new THREE.MeshStandardMaterial({color: 0x312e81, roughness: 0.6})));
  var post = new THREE.BoxGeometry(0.2, 0.2, 1.4);
  post.translate(0, 0, -1.05);
  station.add(new THREE.Mesh(post, navy));
  scene.add(station);

  var axisGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 9)]);
  var axisLine = new THREE.Line(axisGeom, new THREE.LineDashedMaterial({color: 0x4f46e5, dashSize: 0.35, gapSize: 0.22}));
  axisLine.computeLineDistances();
  var coneGeom = new THREE.ConeGeometry(1.5, 9, 40, 1, true);
  coneGeom.rotateX(-Math.PI / 2); coneGeom.translate(0, 0, 4.5);
  var corridor = new THREE.Mesh(coneGeom, new THREE.MeshBasicMaterial({color: 0x6366f1, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false}));
  var approach = new THREE.Group();
  approach.add(axisLine, corridor);
  scene.add(approach);

  function orientStation(){
    var d = dir(thF, psF);
    station.lookAt(d);
    approach.lookAt(d);
  }

  var MAX_PTS = 2000;
  var vehicles = STARTS.map(function(s, i){
    var mat = new THREE.MeshStandardMaterial({color: COLORS[i], roughness: 0.4, metalness: 0.2});
    var g = new THREE.Group();
    var body = new THREE.CylinderGeometry(0.14, 0.14, 0.8, 20); body.rotateX(Math.PI / 2);
    var nose = new THREE.ConeGeometry(0.14, 0.3, 20); nose.rotateX(Math.PI / 2); nose.translate(0, 0, 0.55);
    var finH = new THREE.BoxGeometry(0.55, 0.03, 0.16); finH.translate(0, 0, -0.33);
    var finV = new THREE.BoxGeometry(0.03, 0.55, 0.16); finV.translate(0, 0, -0.33);
    [body, nose, finH, finV].forEach(function(geo){ g.add(new THREE.Mesh(geo, mat)); });
    g.scale.setScalar(1.6);
    scene.add(g);
    var buf = new Float32Array(MAX_PTS * 3);
    var tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(buf, 3));
    tg.setDrawRange(0, 0);
    var trail = new THREE.Line(tg, new THREE.LineBasicMaterial({color: COLORS[i], transparent: true, opacity: 0.8}));
    scene.add(trail);
    return {s: s, g: g, trail: trail, buf: buf, n: 0, last: null, samples: []};
  });

  // ── simulation state ──
  var t = 0, playing = false, lastSample = -1;
  function active(){ return ui.count.value === "1" ? vehicles.slice(0, 1) : vehicles; }

  function speedAt(s, tt){
    return posAt(s, tt + 1e-3).sub(posAt(s, tt)).length() / 1e-3;
  }

  function place(v, tt){
    var p = posAt(v.s, tt);
    v.g.position.copy(p);
    var ahead = posAt(v.s, tt + 0.05);
    if(ahead.distanceTo(p) > 1e-4) v.g.lookAt(ahead.add(ahead.clone().sub(p).multiplyScalar(10)));
    if(!v.last || v.last.distanceTo(p) > 0.03){
      if(v.n < MAX_PTS){
        v.buf[v.n * 3] = p.x; v.buf[v.n * 3 + 1] = p.y; v.buf[v.n * 3 + 2] = p.z;
        v.n++;
        v.trail.geometry.setDrawRange(0, v.n);
        v.trail.geometry.attributes.position.needsUpdate = true;
      }
      v.last = p.clone();
    }
  }

  function reset(autoplay){
    t = 0; lastSample = -1;
    vehicles.forEach(function(v, i){
      v.n = 0; v.last = null; v.samples = [];
      v.trail.geometry.setDrawRange(0, 0);
      var on = i === 0 || ui.count.value === "3";
      v.g.visible = v.trail.visible = on;
      place(v, 0);
    });
    sample();
    playing = !!autoplay;
    dirty = true;
    ui.play.textContent = playing ? "Pause" : "Play";
    drawCharts();
    readout();
  }

  function sample(){
    active().forEach(function(v){
      v.samples.push({t: t, R: posAt(v.s, t).length(), V: speedAt(v.s, t)});
    });
    lastSample = t;
  }

  function readout(){
    var v = vehicles[0], p = posAt(v.s, t);
    var R = p.length();
    var ang = R > 1e-6 ? Math.acos(Math.min(1, p.clone().normalize().dot(dir(thF, psF)))) / DEG : 0;
    ui.t.textContent = t.toFixed(1) + " s";
    ui.R.textContent = R.toFixed(2);
    ui.V.textContent = speedAt(v.s, t).toFixed(2);
    ui.ang.textContent = ang.toFixed(1) + "°";
  }

  // ── charts ──
  function drawChart(canvas, key, maxY){
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if(!w || !h) return;
    if(canvas.width !== Math.round(w * dpr)){ canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    var c = canvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    var L = 34, B = 20, T = 10, Rm = 10, pw = w - L - Rm, ph = h - T - B;
    c.strokeStyle = "#e2e8f0"; c.lineWidth = 1; c.fillStyle = "#66768c"; c.font = "11px Inter, system-ui, sans-serif";
    for(var i = 0; i <= 4; i++){
      var y = T + ph * i / 4;
      c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.stroke();
      c.fillText((maxY * (1 - i / 4)).toFixed(maxY < 5 ? 1 : 0), 4, y + 4);
    }
    c.fillText("0", L - 4, h - 5);
    c.fillText(T_END.toFixed(0) + " s", L + pw - 22, h - 5);
    active().forEach(function(v, idx){
      if(v.samples.length < 2) return;
      c.strokeStyle = CSS_COLORS[vehicles.indexOf(v)]; c.lineWidth = 2; c.beginPath();
      v.samples.forEach(function(s, k){
        var x = L + pw * s.t / T_END, yy = T + ph * (1 - Math.min(s[key], maxY) / maxY);
        if(k) c.lineTo(x, yy); else c.moveTo(x, yy);
      });
      c.stroke();
    });
  }
  var maxV = Math.max.apply(null, STARTS.map(function(s){ return speedAt(s, 0); }));
  function drawCharts(){
    drawChart(ui.chartR, "R", 12);
    drawChart(ui.chartV, "V", Math.ceil(maxV * 1.1 * 2) / 2);
  }

  // ── loop ──
  var visible = false, prev = performance.now(), dirty = true;
  controls.addEventListener("change", function(){ dirty = true; });
  function frame(now){
    requestAnimationFrame(frame);
    var dt = Math.min((now - prev) / 1000, 0.1);
    prev = now;
    if(!visible) return;
    var moving = controls.update();
    if(!playing && !moving && !dirty) return;
    dirty = false;
    if(playing){
      t = Math.min(t + dt * SPEEDUP, T_END);
      active().forEach(function(v){ place(v, t); });
      if(t - lastSample >= 0.08 || t === T_END){ sample(); drawCharts(); }
      readout();
      if(t >= T_END){ playing = false; ui.play.textContent = "Play"; }
    }
    renderer.render(scene, camera);
  }

  function resize(){
    var w = host.clientWidth, h = host.clientHeight;
    if(!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
    drawCharts();
  }
  if("ResizeObserver" in window) new ResizeObserver(resize).observe(host);
  window.addEventListener("resize", resize);

  // ── controls ──
  ui.play.addEventListener("click", function(){
    if(t >= T_END){ reset(true); return; }
    playing = !playing;
    ui.play.textContent = playing ? "Pause" : "Play";
  });
  ui.replay.addEventListener("click", function(){ reset(true); });
  ui.count.addEventListener("change", function(){ reset(true); });
  function onAngle(){
    thF = +ui.el.value * DEG; psF = +ui.az.value * DEG;
    ui.azOut.textContent = ui.az.value + "°";
    ui.elOut.textContent = ui.el.value + "°";
    orientStation();
    reset(true);
  }
  ui.az.addEventListener("input", onAngle);
  ui.el.addEventListener("input", onAngle);

  orientStation();
  resize();
  reset(false);
  renderer.render(scene, camera);

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var started = false;
  if("IntersectionObserver" in window){
    new IntersectionObserver(function(entries){
      visible = entries[0].isIntersecting;
      if(visible && !started && !reduce){ started = true; reset(true); }
    }, {threshold: 0.25}).observe(host);
  } else {
    visible = true;
    if(!reduce) reset(true);
  }
  requestAnimationFrame(frame);
})();
