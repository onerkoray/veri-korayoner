/* Tema tercihi sayfa ilk kez boyanmadan uygulanır. CSP satır içi betiğe izin vermediği için
 * ayrı, ertelenmeyen küçük bir dosya; <head> içinde. Tercih yalnız bu cihazda (localStorage)
 * durur, hiçbir yere gönderilmez; yoksa sistem teması geçerlidir. Düğme ve telefonda menünün
 * etkin öğeyi göstermesi DOM hazır olunca. korayoner.dev'deki tema-erken.js ile aynı değerler. */
(function () {
  var kok = document.documentElement, ANAHTAR = "veri.tema";
  try {
    var t = localStorage.getItem(ANAHTAR);
    if (t === "light" || t === "dark") kok.setAttribute("data-theme", t);
    if (localStorage.getItem("veri.yan") === "dar") kok.setAttribute("data-yan", "dar");
  } catch (e) { /* depolama kapalı: sistem teması */ }

  document.addEventListener("DOMContentLoaded", function () {
    var b = document.getElementById("tema-dugme");
    if (b) {
      var ing = kok.lang === "en";
      var AD = ing ? { auto: "System", light: "Light", dark: "Dark" } : { auto: "Sistem", light: "Açık", dark: "Koyu" };
      var SIRA = ["auto", "light", "dark"];
      var simdi = function () { return kok.getAttribute("data-theme") || "auto"; };
      var yaz = function () {
        var t = simdi();
        b.querySelector(".tema-ad").textContent = AD[t];
        b.setAttribute("aria-label", ing ? "Theme: " + AD[t] + ". Press to change theme" : "Tema: " + AD[t] + ". Değiştirmek için basın");
        b.setAttribute("data-tema", t);
      };
      b.addEventListener("click", function () {
        var t = SIRA[(SIRA.indexOf(simdi()) + 1) % SIRA.length];
        if (t === "auto") kok.removeAttribute("data-theme"); else kok.setAttribute("data-theme", t);
        try { if (t === "auto") localStorage.removeItem(ANAHTAR); else localStorage.setItem(ANAHTAR, t); } catch (e) { /* yalnız bu sayfa */ }
        yaz();
      });
      yaz();
      b.style.visibility = "visible";
    }
    /* Sol menüyü simgelere daraltma; tercih bu tarayıcıda kalır. */
    var y = document.getElementById("yan-dugme");
    if (y) {
      var dar = function () { return kok.getAttribute("data-yan") === "dar"; };
      y.hidden = false;
      y.setAttribute("aria-pressed", String(dar()));
      y.addEventListener("click", function () {
        var acik = dar();
        if (acik) kok.removeAttribute("data-yan"); else kok.setAttribute("data-yan", "dar");
        y.setAttribute("aria-pressed", String(!acik));
        try { if (acik) localStorage.removeItem("veri.yan"); else localStorage.setItem("veri.yan", "dar"); } catch (e) { /* yalnız bu sayfa */ }
        dispatchEvent(new Event("resize"));
      });
    }
  });
})();
