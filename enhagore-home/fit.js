/* 엔학고레 — 1440px 기준 화면을 창 너비에 맞춰 꽉 차게 키우거나 줄인다 */
(function(){
  var W = 1440;
  function fit(){
    var el = document.documentElement;
    var vw = el.clientWidth || window.innerWidth;
    var s = vw / W;
    if (s < 0.2) s = 0.2;
    if (s > 2.6) s = 2.6;
    el.style.zoom = (Math.abs(s - 1) < 0.01) ? '' : s;
  }
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
})();
