(function(){
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── reveal on scroll ──────────────────────────────────────── */
  (function reveal(){
    var els = document.querySelectorAll(".rv");
    if(reduce || !("IntersectionObserver" in window)){
      for(var i=0;i<els.length;i++) els[i].classList.add("in");
      return;
    }
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, {rootMargin:"0px 0px -9% 0px", threshold:0.06});
    for(var j=0;j<els.length;j++) io.observe(els[j]);
  })();

  /* ── day / night ───────────────────────────────────────────── */
  (function theme(){
    var btn = document.getElementById("themeBtn");
    if(!btn) return;
    var KEY = "rmv-theme";
    try{ var saved = localStorage.getItem(KEY); if(saved) document.documentElement.setAttribute("data-theme", saved); }catch(e){}
    btn.addEventListener("click", function(){
      var cur = document.documentElement.getAttribute("data-theme");
      if(!cur) cur = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      var next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try{ localStorage.setItem(KEY, next); }catch(e){}
    });
  })();

  /* ── year ──────────────────────────────────────────────────── */
  var yr = document.getElementById("yr");
  if(yr) yr.textContent = new Date().getFullYear();

  /* ── scroll progress bar ───────────────────────────────────── */
  (function pgbar(){
    var bar = document.getElementById("pgbar");
    if(!bar) return;
    function update(){
      var doc = document.documentElement;
      var pct = window.scrollY / ((doc.scrollHeight - window.innerHeight) || 1) * 100;
      bar.style.width = Math.min(100,pct).toFixed(1) + "%";
    }
    window.addEventListener("scroll", update, {passive:true});
    update();
  })();

  /* ── top nav: active page highlight + hamburger ────────────── */
  (function tnav(){
    var nav = document.getElementById("tnavLinks");
    var toggle = document.getElementById("navToggle");
    if(!nav) return;

    /* multi-page: highlight by current filename */
    var page = window.location.pathname.split("/").pop() || "index.html";
    if(page === "") page = "index.html";
    nav.querySelectorAll("li").forEach(function(li){
      var a = li.querySelector("a");
      if(!a) return;
      var href = a.getAttribute("href");
      if(href === page || (page === "index.html" && (href === "index.html" || href === "./" || href === "/"))) {
        li.classList.add("on");
      }
    });

    /* hamburger */
    if(toggle){
      toggle.addEventListener("click", function(){
        nav.classList.toggle("open");
        toggle.textContent = nav.classList.contains("open") ? "✕" : "☰";
      });
      nav.querySelectorAll("a").forEach(function(a){
        a.addEventListener("click", function(){
          nav.classList.remove("open");
          toggle.textContent = "☰";
        });
      });
    }
  })();

})();
