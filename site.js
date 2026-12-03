(function(){
  "use strict";

  var toggle = document.querySelector(".nav-toggle");
  var menu = document.getElementById("siteNav");
  if(toggle && menu){
    toggle.addEventListener("click", function(){
      var open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function(e){
      if(e.key === "Escape" && menu.classList.contains("open")){
        menu.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  var els = document.querySelectorAll(".rv");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduce || !("IntersectionObserver" in window)){
    els.forEach(function(el){ el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, {rootMargin:"0px 0px -8% 0px", threshold:0.05});
    els.forEach(function(el){ io.observe(el); });
  }

  var tabs = document.querySelectorAll(".tab[data-filter]");
  if(tabs.length){
    var groups = document.querySelectorAll(".pub-group[data-type]");
    tabs.forEach(function(tab){
      tab.addEventListener("click", function(){
        var f = tab.getAttribute("data-filter");
        tabs.forEach(function(t){ t.setAttribute("aria-selected", t === tab ? "true" : "false"); });
        groups.forEach(function(g){
          g.hidden = !(f === "all" || g.getAttribute("data-type") === f);
          if(!g.hidden) g.querySelectorAll(".rv").forEach(function(el){ el.classList.add("in"); });
        });
      });
    });
  }

  var yr = document.getElementById("yr");
  if(yr) yr.textContent = new Date().getFullYear();
})();
