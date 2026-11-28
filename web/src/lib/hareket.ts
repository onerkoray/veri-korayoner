export function konumSeridi() {
  const main = document.querySelector("main");
  if (!main) return;
  const bolumler = [...main.querySelectorAll<HTMLHeadingElement>("h2")]
    .filter((h) => !h.closest("[hidden], .gizli, dialog") && !h.classList.contains("gizli") && h.textContent!.trim());
  const kaydir = (y: number) => scrollTo({ top: y, behavior: "instant" });
  const ustBosluk = () => 16;                      // başlık yapışkan değil: yalnız nefes payı
  const git = (h: HTMLElement) => kaydir(h.getBoundingClientRect().top + scrollY - ustBosluk());

  const nav = document.createElement("nav");
  nav.className = "konum"; nav.inert = true; nav.setAttribute("aria-label", "Sayfada konum");
  const iki = (n: number) => String(n).padStart(2, "0");
  const cok = bolumler.length >= 2;
  nav.innerHTML = `
    <div class="konum-ic">
      <button type="button" class="konum-dugme konum-ust" aria-label="Sayfanın başına dön" title="Başa dön">↑</button>
      ${cok ? `<button type="button" class="konum-dugme konum-onceki" aria-label="Önceki bölüm">‹</button>
      <button type="button" class="konum-ad" aria-label="İçindekiler" aria-expanded="false" aria-controls="konum-liste"><span class="konum-sira"></span><span class="konum-baslik">Giriş</span><span class="konum-satir"></span></button>
      <button type="button" class="konum-dugme konum-sonraki" aria-label="Sonraki bölüm">›</button>` : `<span class="konum-yuzde" aria-live="off"></span><span class="konum-satir"></span>`}
      <span class="konum-cubuk" aria-hidden="true"><i></i></span>
    </div>
    ${cok ? `<ol class="konum-liste" id="konum-liste" hidden>${bolumler.map((h, i) => `<li><button type="button" data-i="${i}"><span>${iki(i + 1)}</span>${h.textContent!.trim().replace(/[<&]/g, (c) => (c === "<" ? "&lt;" : "&amp;"))}</button></li>`).join("")}</ol>` : ""}`;
  document.body.appendChild(nav);
  const sira = nav.querySelector<HTMLElement>(".konum-sira"), baslik = nav.querySelector<HTMLElement>(".konum-baslik");
  const ad = nav.querySelector<HTMLButtonElement>(".konum-ad"), liste = nav.querySelector<HTMLOListElement>(".konum-liste");
  const yuzde = nav.querySelector<HTMLElement>(".konum-yuzde"), cubuk = nav.querySelector<HTMLElement>(".konum-cubuk i")!;
  const satirYeri = nav.querySelector<HTMLElement>(".konum-satir")!;
  let etkin = -1;

  const listeAc = (ac: boolean) => { if (!liste || !ad) return; liste.hidden = !ac; ad.setAttribute("aria-expanded", String(ac)); };
  nav.querySelector(".konum-ust")!.addEventListener("click", () => { listeAc(false); kaydir(0); });
  nav.querySelector(".konum-onceki")?.addEventListener("click", () => {
    const h = bolumler[etkin > 0 ? etkin - 1 : -1];
    if (h) git(h); else kaydir(0);
  });
  nav.querySelector(".konum-sonraki")?.addEventListener("click", () => { const h = bolumler[Math.min(bolumler.length - 1, etkin + 1)]; if (h) git(h); });
  ad?.addEventListener("click", () => listeAc(liste!.hidden));
  liste?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-i]");
    if (!b) return;
    listeAc(false); git(bolumler[Number(b.dataset.i)]);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && liste && !liste.hidden) { listeAc(false); ad?.focus(); } });
  document.addEventListener("click", (e) => { if (liste && !liste.hidden && !nav.contains(e.target as Node)) listeAc(false); });

  /* Etkin bölüm konumdan hesaplanır (ana sitedeki şeridin dersi: gözlemci hızlı
     kaydırmada aradaki bölümleri kaçırabiliyor). */
  let bekliyor = false;
  const guncelle = () => {
    bekliyor = false;
    const uzun = document.documentElement.scrollHeight;
    const yeterli = uzun > innerHeight * 2.2;
    const acik = yeterli && scrollY > innerHeight * 0.5;
    nav.inert = !acik;
    nav.classList.toggle("konum--acik", acik);
    const oran = Math.max(0, Math.min(1, scrollY / Math.max(1, uzun - innerHeight)));
    cubuk.style.transform = `scaleX(${oran.toFixed(3)})`;
    if (yuzde) yuzde.textContent = `%${Math.round(oran * 100)}`;
    const cizgi = innerHeight * 0.4;
    /* Uzun tabloda hangi satırdayız: okuma çizgisinin altındaki satırın ilk
       hücresi (gözlem tablosunda dönem, gezginde yıl). Sonradan çizilen
       tablolarda da çalışsın diye her seferinde noktadan bulunur. */
    const altta = document.elementFromPoint(innerWidth / 2, cizgi);
    const tr = altta?.closest("main tbody tr") as HTMLTableRowElement | null;
    const ilk = tr?.cells[0]?.textContent?.trim() ?? "";
    satirYeri.textContent = ilk && ilk.length <= 24 ? ` · ${ilk}` : "";
    if (!cok) return;
    let i = -1;
    bolumler.forEach((h, j) => { if (h.getBoundingClientRect().top <= cizgi) i = j; });
    if (i === etkin) return;
    etkin = i;
    sira!.textContent = i < 0 ? `00/${iki(bolumler.length)}` : `${iki(i + 1)}/${iki(bolumler.length)}`;
    baslik!.textContent = i < 0 ? "Giriş" : bolumler[i].textContent!.trim();
    ad?.setAttribute("aria-label", `İçindekiler · ${baslik!.textContent}`);
    liste!.querySelectorAll("button").forEach((b, j) => { if (j === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  };
  addEventListener("scroll", () => { if (!bekliyor) { bekliyor = true; requestAnimationFrame(guncelle); } }, { passive: true });
  addEventListener("resize", () => { if (!bekliyor) { bekliyor = true; requestAnimationFrame(guncelle); } }, { passive: true });
  guncelle();
}
