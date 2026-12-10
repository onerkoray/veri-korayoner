import * as Plot from "@observablehq/plot";
import { donemAdi, yaz } from "../lib/bicim";
import { tarih } from "../lib/gezgin-cekirdek";

interface Gozlem {
  donem: string; ilk: string; son: string; fark: string;
  ilk_kayit: string; son_kayit: string; ilk_commit: string; son_commit: string;
  ilk_yeni_donem: boolean; revizyon_sayisi: number;
}
interface Sonuc {
  seri: { id: string; ad: string; birim: string; kaynak: string; kaynak_kodu: string; lisans: string };
  gozlemler: Gozlem[];
}

const bolum = document.querySelector<HTMLDetailsElement>(".g-revizyon");
if (bolum) baslat(bolum);

function baslat(bolum: HTMLDetailsElement) {
  const form = bolum.querySelector<HTMLFormElement>(".rev-filtre")!;
  const durum = bolum.querySelector<HTMLElement>(".rev-durum")!;
  const sonuc = bolum.querySelector<HTMLElement>(".rev-sonuc")!;
  const tuval = sonuc.querySelector<HTMLElement>(".rev-tuval")!;
  const tablo = sonuc.querySelector<HTMLTableSectionElement>("tbody")!;
  const kaynak = sonuc.querySelector<HTMLElement>(".rev-kaynak")!;
  const anahtar = sonuc.querySelector<HTMLElement>(".rev-anahtar")!;
  const gorunumler = [...sonuc.querySelectorAll<HTMLButtonElement>("[data-rev-gorunum]")];
  const bitis = form.querySelector<HTMLInputElement>("#rev-bitis")!;
  const baslangic = form.querySelector<HTMLInputElement>("#rev-baslangic")!;
  const eksenTarihi = new Intl.DateTimeFormat("tr-TR", { year: "numeric", month: "short", timeZone: "UTC" });
  const eksenFarki = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 10 });
  let etkinIstek: AbortController | undefined;
  let veri: Sonuc | undefined;
  let genislik = 0;
  let ilkIstek = true;
  let farkGorunumu = true;

  function ciz() {
    if (!veri?.gozlemler.length || !bolum.open) return;
    const w = tuval.clientWidth;
    if (!w || genislik === w) return;
    genislik = w;
    const { birim } = veri.seri;
    const bicim = birim === "yuzde" ? yuzde : ham;
    const gozlemler = veri.gozlemler.map((g) => ({
      ...g, ay: tarih(g.donem), ilkV: Number(g.ilk), sonV: Number(g.son), farkV: Number(g.fark),
    }));
    const isaretler = farkGorunumu ? [
      Plot.ruleY([0], { stroke: "var(--soluk)" }),
      Plot.ruleX(gozlemler, { x: "ay", y1: 0, y2: "farkV", stroke: "var(--dv-2)" }),
      Plot.dot(gozlemler, { x: "ay", y: "farkV", fill: "var(--dv-1)", r: 2.75 }),
    ] : [
      Plot.ruleX(gozlemler, { x: "ay", y1: "ilkV", y2: "sonV", stroke: "var(--dv-2)" }),
      Plot.dot(gozlemler, { x: "ay", y: "sonV", fill: "var(--dv-1)", r: 2.4 }),
      Plot.dot(gozlemler, { x: "ay", y: "ilkV", stroke: "var(--dv-yesil)", r: 3 }),
    ];
    const grafik = Plot.plot({
      width: w, height: w < 450 ? 230 : 270, marginLeft: farkGorunumu ? 67 : 50, marginRight: 22,
      style: { background: "transparent", color: "var(--soluk)", fontSize: "12px" },
      x: { type: "utc", label: null, ticks: Math.max(2, Math.floor(w / 130)), tickFormat: (v: Date) => eksenTarihi.format(v) },
      y: { label: farkGorunumu ? "Fark (puan)" : null, grid: true,
        tickFormat: (v: number) => farkGorunumu ? eksenFarki.format(v) : yaz(birim, v, "eksen") },
      marks: [
        ...isaretler,
        Plot.tip(gozlemler, Plot.pointerX({
          x: "ay", y: farkGorunumu ? "farkV" : "sonV",
          title: (g: Gozlem) => `${donemAdi(g.donem)}\nİlk: ${bicim(g.ilk)}\nSon: ${bicim(g.son)}\nFark: ${ham(g.fark)} puan`,
        })),
      ],
    });
    grafik.setAttribute("role", "img");
    const aciklama = farkGorunumu ? "son değer ile ilk arşiv değeri arasındaki fark" : "ilk ve son arşiv değerleri";
    grafik.setAttribute("aria-label", `${veri.seri.ad}, ${aciklama}. Ayrıntılar alttaki tabloda.`);
    const temizle = () => grafik.querySelectorAll("g[aria-label]").forEach((g) => g.removeAttribute("aria-label"));
    new MutationObserver(temizle).observe(grafik, { childList: true, subtree: true });
    temizle();
    tuval.replaceChildren(grafik);
    anahtar.hidden = farkGorunumu;
  }

  function goster(yanit: Sonuc) {
    const bicim = yanit.seri.birim === "yuzde" ? yuzde : ham;
    const h = (ad: "td" | "th" | "small" | "span", metin: string) =>
      Object.assign(document.createElement(ad), { textContent: metin });
    const bag = (sha: string, gun: string) => {
      if (!/^[a-f0-9]{40}$/.test(sha)) return h("span", gun);
      const a = document.createElement("a");
      a.href = `https://github.com/onerkoray/veri-korayoner/commit/${sha}`;
      a.textContent = gun;
      return a;
    };
    const tarihYaz = new Intl.DateTimeFormat("tr", { dateStyle: "medium", timeZone: "UTC" });
    tablo.replaceChildren(...[...yanit.gozlemler].reverse().map((g) => {
      const tr = document.createElement("tr");
      const donem = h("th", donemAdi(g.donem)) as HTMLTableCellElement;
      donem.scope = "row";
      const ilk = h("td", bicim(g.ilk));
      const son = h("td", bicim(g.son));
      const fark = h("td", ham(g.fark));
      ilk.className = son.className = fark.className = "n";
      const kayit = document.createElement("td");
      const ilkTarih = document.createElement("small");
      ilkTarih.append(g.ilk_yeni_donem ? "Yeni dönem kaydı " : "İlk arşiv kaydı ", bag(g.ilk_commit, tarihYaz.format(new Date(g.ilk_kayit))));
      kayit.append(ilkTarih);
      if (g.revizyon_sayisi) {
        const sonTarih = document.createElement("small");
        sonTarih.append("Son değişiklik ", bag(g.son_commit, tarihYaz.format(new Date(g.son_kayit))));
        kayit.append(sonTarih);
      }
      tr.append(donem, ilk, son, fark, kayit);
      return tr;
    }));
    kaynak.textContent = `Kaynak · ${yanit.seri.kaynak} · ${yanit.seri.kaynak_kodu} · ${yanit.seri.lisans}`;
    const n = yanit.gozlemler.length;
    const revize = yanit.gozlemler.filter((g) => g.revizyon_sayisi > 0).length;
    durum.textContent = n ? (n === revize ? `${revize} revizyonlu dönem` : `${n} dönem · ${revize} revizyonlu`)
      : "Bu seri ve tarih aralığında filtreyle eşleşen arşiv kaydı bulunamadı.";
    veri = yanit;
    genislik = 0;
    sonuc.hidden = !n;
    ciz();
  }

  async function getir() {
    etkinIstek?.abort();
    veri = undefined;
    sonuc.hidden = true;
    if (bitis.valueAsNumber < baslangic.valueAsNumber || bitis.valueAsNumber - baslangic.valueAsNumber > 19) {
      durum.textContent = "En fazla 20 yıllık, başlangıcı bitişten önce olan bir aralık seçin.";
      return;
    }
    const istek = new AbortController();
    etkinIstek = istek;
    durum.textContent = "Revizyon arşivi yükleniyor…";
    const sorgu = new URLSearchParams();
    for (const [ad, deger] of new FormData(form)) sorgu.set(ad, String(deger));
    try {
      const yanit = await fetch(`/api/revizyon?${sorgu}`, {
        credentials: "same-origin", redirect: "error",
        signal: AbortSignal.any([istek.signal, AbortSignal.timeout(10000)]),
      });
      if (istek.signal.aborted) return;
      if (yanit.status === 503) {
        durum.textContent = "Revizyon hizmeti şu anda kullanılamıyor. Daha sonra yeniden deneyin.";
        return;
      }
      if (!yanit.ok) throw new Error();
      const veriler = await yanit.json() as Sonuc;
      if (!istek.signal.aborted) goster(veriler);
    } catch {
      if (!istek.signal.aborted) durum.textContent = "Revizyon arşivi yüklenemedi. Seçimlerinizi koruyarak yeniden deneyebilirsiniz.";
    }
  }

  form.hidden = false;
  for (const dugme of gorunumler) dugme.addEventListener("click", () => {
    farkGorunumu = dugme.dataset.revGorunum === "fark";
    gorunumler.forEach((d) => d.setAttribute("aria-pressed", String(d === dugme)));
    genislik = 0;
    ciz();
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); void getir(); });
  bolum.addEventListener("toggle", () => {
    if (bolum.open && ilkIstek) { ilkIstek = false; void getir(); }
  });
  new ResizeObserver(ciz).observe(tuval);
}

function ham(v: string) {
  return v.replace("-", "−").replace(".", ",");
}

function yuzde(v: string) {
  return v.startsWith("-") ? `−%${ham(v.slice(1))}` : `%${ham(v)}`;
}
