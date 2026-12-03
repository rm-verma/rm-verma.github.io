(function(){
  "use strict";
  var host = document.getElementById("trkScene");
  if(!host) return;

  // Replays the MATLAB runs behind the IEEE JOE paper's figures (data/joe-tracking.json).
  var CSS = ["#2563eb", "#0891b2", "#c026d3", "#d97706", "#64748b"];
  var HULL_L = 1.255, HULL_B = 0.29, PLAYBACK_S = 25;
  var D2R = Math.PI / 180;
  var NAMES = ["Surge force τx (N)", "Sway force τy (N)", "Yaw moment τψ (N·m)"];
  var RNAMES = ["Surge force rate (N/s)", "Sway force rate (N/s)", "Yaw moment rate (N·m/s)"];

  var $ = function(id){ return document.getElementById(id); };
  var ui = {
    play: $("trkPlay"), replay: $("trkReplay"), scen: $("trkScenario"), show: $("trkShow"), showWrap: $("trkShowWrap"),
    legend: $("trkLegend"), t: $("trkT"), e: $("trkE"), epsi: $("trkEpsi"), ok: $("trkOk"),
    chartE: $("trkChartE"), charts: [$("trkChart1"), $("trkChart2"), $("trkChart3")], caps: [$("trkCap1"), $("trkCap2"), $("trkCap3")]
  };
  var canvas = document.createElement("canvas");
  host.appendChild(canvas);
  var ctx = canvas.getContext("2d");

  // reference trajectories (reference.m)
  function ref(kind, t){
    if(kind === "eight") return {x: 4 * Math.cos(0.05 * t) - 4, y: 2.5 * Math.sin(0.1 * t), psi: Math.PI * Math.sin(0.02 * t)};
    return {x: 4 * Math.sin(0.02 * t), y: 2.5 * (1 - Math.cos(0.02 * t)), psi: 0.02 * Math.sin(0.02 * t)};
  }
  function wrap(a){ return Math.atan2(Math.sin(a), Math.cos(a)); }

  var DATA = null, sc = null, runs = [], tEnd = 1, t = 0, playing = false, view = null, eMax = 1;

  function prepare(run, s){
    var n = run.t.length, r = {label: run.label, t: run.t, x: [], y: [], psi: [], tau: [[], [], []], tdot: run.tdot ? [[], [], []] : null, e: [], epsi: [], bad: n};
    for(var k = 0; k < n; k++){
      r.x.push(run.x[k] / 1000); r.y.push(run.y[k] / 1000); r.psi.push(run.psi[k] / 1000);
      var R = ref(s.ref, run.t[k]);
      r.e.push(Math.hypot(r.x[k] - R.x, r.y[k] - R.y));
      r.epsi.push(wrap(r.psi[k] - R.psi));
      var viol = false;
      for(var i = 0; i < 3; i++){
        var v = run.tau[i][k] / 100;
        r.tau[i].push(v);
        if(v < s.lim.lo[i] - 1e-6 || v > s.lim.hi[i] + 1e-6) viol = true;
        if(r.tdot){
          var w = run.tdot[i][k] / 100;
          r.tdot[i].push(w);
          if(Math.abs(w) > s.lim.rate[i] + 1e-6) viol = true;
        }
      }
      if(viol && r.bad === n) r.bad = k;
    }
    return r;
  }

  function build(){
    if(!DATA) return;
    sc = DATA.scenarios.filter(function(s){ return s.key === ui.scen.value; })[0];
    runs = sc.runs.map(function(r){ return prepare(r, sc); });
    tEnd = Math.max.apply(null, runs.map(function(r){ return r.t[r.t.length - 1]; }));
    ui.showWrap.hidden = !sc.rate;
    if(!sc.rate) ui.show.value = "force";
    var b = {n0: 1e9, n1: -1e9, e0: 1e9, e1: -1e9};
    function grow(n, e){ b.n0 = Math.min(b.n0, n); b.n1 = Math.max(b.n1, n); b.e0 = Math.min(b.e0, e); b.e1 = Math.max(b.e1, e); }
    for(var k = 0; k <= 200; k++){ var R = ref(sc.ref, tEnd * k / 200); grow(R.x, R.y); }
    runs.forEach(function(r){ for(var k = 0; k < r.x.length; k++) grow(r.x[k], r.y[k]); });
    view = b;
    eMax = Math.max.apply(null, runs.map(function(r){ return Math.max.apply(null, r.e); }));
    ui.legend.innerHTML = runs.map(function(r, i){
      return '<span class="leg"><i style="background:' + CSS[i] + '"></i>' + r.label + "</span>";
    }).join("") + '<span class="leg"><i class="sq"></i>Start</span><span class="leg"><i class="los"></i>Reference</span><span class="leg"><i class="ghost"></i>Reference pose</span>';
    reset(true);
  }

  function reset(autoplay){
    t = 0;
    playing = !!autoplay;
    ui.play.textContent = playing ? "Pause" : "Play";
    update();
  }

  // index of the last sample with time <= tt
  function idx(r, tt){
    var a = 0, b = r.t.length - 1;
    if(tt >= r.t[b]) return b;
    while(b - a > 1){ var m = (a + b) >> 1; if(r.t[m] <= tt) a = m; else b = m; }
    return a;
  }
  function pose(r, tt){
    var i = idx(r, tt), j = Math.min(i + 1, r.t.length - 1);
    var u = j === i ? 0 : Math.max(0, Math.min(1, (tt - r.t[i]) / (r.t[j] - r.t[i])));
    return {i: i, x: r.x[i] + (r.x[j] - r.x[i]) * u, y: r.y[i] + (r.y[j] - r.y[i]) * u, psi: r.psi[i] + (r.psi[j] - r.psi[i]) * u};
  }

  function update(){
    if(!sc) return;
    var r = runs[0], i = idx(r, t);
    ui.t.textContent = t.toFixed(1) + " s";
    ui.e.textContent = r.e[i].toFixed(3) + " m";
    ui.epsi.textContent = (r.epsi[i] / D2R).toFixed(1) + "°";
    ui.ok.textContent = i < r.bad ? "Yes" : "No";
    draw();
    drawCharts();
  }

  // ── plan view (North up, East right) ──
  function draw(){
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = host.clientWidth, h = host.clientHeight;
    if(!w || !h || !view) return;
    if(canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)){ canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    var c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#f3f7fd"; c.fillRect(0, 0, w, h);
    var pad = 30, sN = view.n1 - view.n0 + 2, sE = view.e1 - view.e0 + 2;
    var s = Math.min((w - 2 * pad) / sE, (h - 2 * pad) / sN);
    var cN = (view.n0 + view.n1) / 2, cE = (view.e0 + view.e1) / 2;
    function X(e){ return w / 2 + (e - cE) * s; }
    function Y(n){ return h / 2 - (n - cN) * s; }
    c.lineWidth = 1; c.strokeStyle = "#e1e7f2";
    for(var e = Math.floor(cE - w / 2 / s); X(e) <= w; e++){ c.beginPath(); c.moveTo(X(e), 0); c.lineTo(X(e), h); c.stroke(); }
    for(var n = Math.floor(cN - h / 2 / s); Y(n) >= 0; n++){ c.beginPath(); c.moveTo(0, Y(n)); c.lineTo(w, Y(n)); c.stroke(); }
    c.fillStyle = "#66768c"; c.strokeStyle = "#66768c"; c.font = "600 12px Inter, system-ui, sans-serif";
    c.beginPath(); c.moveTo(22, 40); c.lineTo(22, 16); c.stroke();
    c.beginPath(); c.moveTo(22, 12); c.lineTo(17, 21); c.lineTo(27, 21); c.closePath(); c.fill();
    c.fillText("N", 32, 22);
    c.lineWidth = 2; c.beginPath(); c.moveTo(16, h - 16); c.lineTo(16 + s, h - 16); c.stroke();
    c.fillText("1 m", 22 + s, h - 12);

    // reference path and reference pose
    c.setLineDash([7, 5]); c.strokeStyle = "#4f46e5"; c.globalAlpha = 0.7; c.lineWidth = 1.6; c.beginPath();
    for(var k = 0; k <= 300; k++){ var R = ref(sc.ref, tEnd * k / 300); if(k) c.lineTo(X(R.y), Y(R.x)); else c.moveTo(X(R.y), Y(R.x)); }
    c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    var hs = Math.max(1, 24 / (HULL_L * s));
    var Rn = ref(sc.ref, t);
    hull(c, X, Y, Rn.x, Rn.y, Rn.psi, HULL_L * hs, HULL_B * hs * 1.3, null);

    runs.forEach(function(r, ri){
      var p = pose(r, t);
      c.strokeStyle = CSS[ri]; c.lineWidth = 2; c.beginPath();
      for(var k = 0; k <= p.i; k++){ if(k) c.lineTo(X(r.y[k]), Y(r.x[k])); else c.moveTo(X(r.y[k]), Y(r.x[k])); }
      c.lineTo(X(p.y), Y(p.x)); c.stroke();
      c.fillStyle = "#d946ef"; c.fillRect(X(r.y[0]) - 4.5, Y(r.x[0]) - 4.5, 9, 9);
    });
    for(var ri = runs.length - 1; ri >= 0; ri--){ var p = pose(runs[ri], t); hull(c, X, Y, p.x, p.y, p.psi, HULL_L * hs, HULL_B * hs * 1.3, CSS[ri]); }
  }
  function hull(c, X, Y, n, e, psi, L, B, color){
    var pts = [[L / 2, 0], [L / 2 - 0.28 * L, B / 2], [-L / 2, B / 2], [-L / 2, -B / 2], [L / 2 - 0.28 * L, -B / 2]];
    var cp = Math.cos(psi), sp = Math.sin(psi);
    c.beginPath();
    pts.forEach(function(pt, k){
      var pn = n + cp * pt[0] - sp * pt[1], pe = e + sp * pt[0] + cp * pt[1];
      if(k) c.lineTo(X(pe), Y(pn)); else c.moveTo(X(pe), Y(pn));
    });
    c.closePath();
    if(color){ c.fillStyle = color; c.fill(); c.lineWidth = 1.2; c.strokeStyle = "rgba(255,255,255,.85)"; c.stroke(); }
    else { c.fillStyle = "rgba(79,70,229,.12)"; c.fill(); c.setLineDash([3, 3]); c.lineWidth = 1.4; c.strokeStyle = "#4f46e5"; c.stroke(); c.setLineDash([]); }
  }

  // ── charts ──
  function chart(cv, opt){
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if(!w || !h) return;
    if(cv.width !== Math.round(w * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    var L = 38, B = 20, T = 10, pw = w - L - 12, ph = h - T - B, y0 = opt.y0, y1 = opt.y1;
    function Yv(v){ return T + ph * (1 - (v - y0) / (y1 - y0)); }
    if(opt.band){
      c.fillStyle = "rgba(37,99,235,.07)"; c.fillRect(L, Yv(opt.band[1]), pw, Yv(opt.band[0]) - Yv(opt.band[1]));
      c.strokeStyle = "#0a2540"; c.setLineDash([5, 4]); c.lineWidth = 1;
      [opt.band[0], opt.band[1]].forEach(function(v){ c.beginPath(); c.moveTo(L, Yv(v)); c.lineTo(L + pw, Yv(v)); c.stroke(); });
      c.setLineDash([]);
    }
    c.strokeStyle = "#e2e8f0"; c.lineWidth = 1; c.fillStyle = "#66768c"; c.font = "11px Inter, system-ui, sans-serif";
    opt.ticks.forEach(function(v){
      var y = Yv(v);
      c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.stroke();
      c.fillText(String(+v.toFixed(2)), 4, y + 4);
    });
    c.fillText("0", L - 4, h - 5);
    c.fillText(Math.round(tEnd) + " s", L + pw - 30, h - 5);
    c.strokeStyle = "#c7cbe0"; c.setLineDash([3, 3]);
    var xt = L + pw * Math.min(t, tEnd) / tEnd;
    c.beginPath(); c.moveTo(xt, T); c.lineTo(xt, T + ph); c.stroke(); c.setLineDash([]);
    c.save(); c.beginPath(); c.rect(L, T - 1, pw, ph + 2); c.clip();
    runs.forEach(function(r, ri){
      var v = opt.get(r);
      c.strokeStyle = CSS[ri]; c.lineWidth = ri ? 1.6 : 2; c.beginPath();
      var n = idx(r, t);
      for(var k = 0; k <= n; k++){
        var x = L + pw * r.t[k] / tEnd, yy = Yv(Math.max(y0 - 1e3, Math.min(y1 + 1e3, v[k])));
        if(k) c.lineTo(x, yy); else c.moveTo(x, yy);
      }
      c.stroke();
    });
    c.restore();
  }
  function niceTicks(a, b){
    var span = b - a, step = Math.pow(10, Math.floor(Math.log10(span / 4)));
    if(span / step > 8) step *= 2;
    if(span / step > 8) step *= 2.5;
    var out = [];
    for(var v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(v);
    return out;
  }
  function drawCharts(){
    if(!sc) return;
    var top = Math.ceil(eMax * 10) / 10;
    chart(ui.chartE, {y0: 0, y1: top, ticks: niceTicks(0, top), get: function(r){ return r.e; }});
    var rate = sc.rate && ui.show.value === "rate";
    for(var i = 0; i < 3; i++){
      var lo = rate ? -sc.lim.rate[i] : sc.lim.lo[i], hi = rate ? sc.lim.rate[i] : sc.lim.hi[i];
      var span = hi - lo, y0 = lo - 0.35 * span, y1 = hi + 0.35 * span;
      (function(k){
        chart(ui.charts[k], {y0: y0, y1: y1, band: [lo, hi], ticks: niceTicks(y0, y1), get: function(r){ return rate ? r.tdot[k] : r.tau[k]; }});
      })(i);
      ui.caps[i].textContent = (rate ? RNAMES[i] : NAMES[i]) + " — limits " + lo + " to " + hi;
    }
  }

  // ── loop ──
  var visible = false, prev = performance.now();
  function frame(now){
    requestAnimationFrame(frame);
    var dt = Math.min((now - prev) / 1000, 0.1);
    prev = now;
    if(!visible || !playing || !sc) return;
    t = Math.min(t + dt * tEnd / PLAYBACK_S, tEnd);
    update();
    if(t >= tEnd){ playing = false; ui.play.textContent = "Play"; }
  }
  function resize(){ draw(); drawCharts(); }
  if("ResizeObserver" in window) new ResizeObserver(resize).observe(host);
  window.addEventListener("resize", resize);

  ui.play.addEventListener("click", function(){
    if(t >= tEnd){ reset(true); return; }
    playing = !playing;
    ui.play.textContent = playing ? "Pause" : "Play";
  });
  ui.replay.addEventListener("click", function(){ reset(true); });
  ui.scen.addEventListener("change", build);
  ui.show.addEventListener("change", drawCharts);

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches, loading = false, started = false;
  function autostart(){ if(sc && visible && !started && !reduce){ started = true; reset(true); } }
  function load(){
    if(loading) return;
    loading = true;
    fetch(host.getAttribute("data-src")).then(function(r){ return r.json(); }).then(function(d){
      DATA = d;
      build();
      playing = false; ui.play.textContent = "Play";
      autostart();
    }).catch(function(){ ui.legend.textContent = "Could not load the simulation data."; });
  }
  if("IntersectionObserver" in window){
    new IntersectionObserver(function(entries){ if(entries[0].isIntersecting) load(); }, {rootMargin: "400px"}).observe(host);
    new IntersectionObserver(function(entries){
      visible = entries[0].isIntersecting;
      if(visible){ draw(); autostart(); }
    }, {threshold: 0.25}).observe(host);
  } else { visible = true; load(); }
  requestAnimationFrame(frame);
})();
