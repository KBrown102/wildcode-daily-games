/* ==========================================================================
 * ui/toast.js —— UI 层 · 提示气泡
 * 暴露：window.GT.Toast.show(html, dur?)
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  let _timer = null;
  function show(html, dur){
    const el = document.getElementById("toast");
    if(!el) return;
    el.innerHTML = html;
    el.classList.add("show");
    clearTimeout(_timer);
    _timer = setTimeout(() => el.classList.remove("show"), dur || 2600);
  }

  GT.Toast = { show };
})();