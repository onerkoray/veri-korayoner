// Panorama ana grafiği: aralık (1/3/5/10 yıl, tümü), seri aç/kapa, imleçte üç değer,
// CSV ve bağlantı. Durum yalnız adresin # kısmında (sorgu dizesi yok).
import * as Plot from "@observablehq/plot";
import { tarih, adresParcasi, donemSirasi } from "../lib/gezgin-cekirdek.ts";
import { aralikBaslangici, genisTablo, type AnaSeri } from "../lib/ana-grafik-cekirdek.ts";
import { dosyaIndir, grafikIndir, kaynakliSvg } from "../lib/grafik-indir.ts";
import { ucEtiketleri } from "../lib/grafik-etiket.ts";

const RENK: Record<string, string> = { faiz: "var(--dv-1)", enf: "var(--dv-turuncu)", reel: "var(--dv-yesil)" };
const STIL: Record<string, string> = { enf: "6 3", reel: "2 3" };
const KISA: Record<string, string> = { faiz: "Politika faizi", enf: "Yıllık TÜFE", reel: "Reel faiz" };
const AY = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const n1 = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const n0 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const yuzde = (v: number, f = n1) => (v < 0 ? "−%" : "%") + f.format(Math.abs(v));
const donemAdi = (d: string) => `${AY[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const tuval = document.querySelector<HTMLElement>("[data-ana-grafik]");
if (tuval) kur(tuval);

function kur(tuval: HTMLElement) {
  const bolum = tuval.closest("section")!;
  const { seriler, atif } = JSON.parse(tuval.dataset.anaGrafik!) as { seriler: AnaSeri[]; atif: string };
  const durumP = bolum.querySelector<HTMLElement>(".ana-durum")!;
  const aralikD = [...bolum.querySelectorAll<HTMLButtonElement>(".ana-aralik button")];
  const seriD = [...bolum.querySelectorAll<HTMLButtonElement>(".ana-seri button")];
  const incele = bolum.querySelector<HTMLDetailsElement>(".ana-incele")!;
  const ay = bolum.querySelector<HTMLInputElement>("#ana-ay")!;
  const ayDegerleri = bolum.querySelector<HTMLElement>("#ana-ay-degerleri")!;

  const h = new URLSearchParams(location.hash.slice(1));
  let yil = [0, 1, 3, 5, 10].includes(Number(h.get("aralik"))) && h.has("aralik") ? Number(h.get("aralik")) : 10;
  const istenen = (h.get("seri") ?? "").split(",").filter((k) => seriler.some((s) => s.k === k));
  const acik = new Set(istenen.length ? istenen : seriler.map((s) => s.k));
  // Yalnız varsayılandan farklıysa adrese yazılır (10 yıl, üç seri açık: düz adres).
  const tumu = seriler.map((s) => s.k).join(",");
  const parca = () => adresParcasi([["aralik", String(yil), "10"], ["seri", seriler.filter((s) => acik.has(s.k)).map((s) => s.k).join(","), tumu]]);
  const hashYaz = () => history.replaceState(null, "", parca() || location.pathname);

  let tablo: ReturnType<typeof genisTablo> = [];
  let ayCizgisi: SVGLineElement | undefined;
  let ayKonumu: ((t: Date) => number) | undefined;

  function ayiGoster() {
    const satir = tablo[ay.valueAsNumber];
    if (!satir) return;
    const metin = donemAdi(satir.donem);
    ay.setAttribute("aria-valuetext", metin);
    const hucre = (ad: string, deger: string) => {
      const kutu = document.createElement("div");
      kutu.append(Object.assign(document.createElement("dt"), { textContent: ad }), Object.assign(document.createElement("dd"), { textContent: deger }));
      return kutu;
    };
    ayDegerleri.replaceChildren(hucre("Dönem", metin), ...seriler.filter((s) => acik.has(s.k)).map((s) => {
      const v = satir.v[s.k];
      return hucre(s.ad, v == null ? "Veri yok" : yuzde(v));
    }));
    if (ayCizgisi && ayKonumu) {
      const x = String(ayKonumu(tarih(satir.donem)));
      ayCizgisi.setAttribute("x1", x);
      ayCizgisi.setAttribute("x2", x);
      ayCizgisi.setAttribute("visibility", incele.open ? "visible" : "hidden");
    }
  }
  ay.addEventListener("input", ayiGoster);
  incele.addEventListener("toggle", ayiGoster);

  function ciz() {
    aralikD.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.yil) === yil)));
    seriD.forEach((b) => b.setAttribute("aria-pressed", String(acik.has(b.dataset.seri!))));
    const gorunen = seriler.filter((s) => acik.has(s.k));
    const bas = aralikBaslangici(seriler, yil);
    const eskiDonem = tablo[ay.valueAsNumber]?.donem;
    tablo = genisTablo(gorunen, bas);
    tuval.replaceChildren();
    incele.hidden = !tablo.length;
    if (!gorunen.length) { durumP.textContent = "Grafik için en az bir seri seçin."; return; }
    if (!tablo.length) { durumP.textContent = "Bu aralıkta seçili serilerin gözlemi yok; daha uzun bir aralık seçin."; return; }
    const ilk = tablo[0].donem, son = tablo.at(-1)!.donem;
    durumP.textContent = `${donemAdi(ilk)} – ${donemAdi(son)} · ${tablo.length} ay`;
    const gen = tuval.clientWidth || 900;
    const sag = gen < 420 ? 76 : gen < 530 ? 96 : 116;
    const boy = gen < 520 ? 246 : 288;
    const uzun = gorunen.flatMap((s) => {
      const dolu = tablo.filter((r) => r.v[s.k] != null);
      let parca = 0;
      return dolu.map((r, i) => {
        if (i && donemSirasi(r.donem, "aylik") - donemSirasi(dolu[i - 1].donem, "aylik") !== 1) parca++;
        return { k: s.k, t: tarih(r.donem), v: r.v[s.k]!, parca };
      });
    });
    const p = Plot.plot({
      width: gen, height: boy, marginLeft: 48, marginRight: sag, marginTop: 14,
      style: { background: "transparent", color: "var(--soluk)", fontSize: "11px", fontVariantNumeric: "tabular-nums" },
      x: { type: "utc", label: null, ticks: Math.max(3, Math.floor(gen / 120)) },
      y: { nice: true, label: null, tickFormat: (v: number) => yuzde(v, n0) },
      marks: [
        Plot.gridY({ stroke: "var(--izgara)", strokeOpacity: 1 }),
        Plot.ruleY([0], { stroke: "var(--cizgi)" }),
        ...(acik.has("enf") ? [Plot.areaY(uzun.filter((x) => x.k === "enf"), { x: "t", y: "v", z: "parca", fill: RENK.enf, fillOpacity: .08 })] : []),
        ...gorunen.flatMap((s) => {
          const veri = uzun.filter((x) => x.k === s.k);
          const tek = veri.filter((x, i) => veri[i - 1]?.parca !== x.parca && veri[i + 1]?.parca !== x.parca);
          return [Plot.lineY(veri, { x: "t", y: "v", z: "parca", stroke: RENK[s.k], strokeWidth: 2, strokeDasharray: STIL[s.k] }),
            Plot.dot(tek, { x: "t", y: "v", fill: RENK[s.k], r: 3 })];
        }),
        Plot.ruleX(tablo, Plot.pointerX({ className: "g-imlec", x: (r: { donem: string }) => tarih(r.donem), stroke: "var(--soluk)", strokeDasharray: "3 3" })),
        Plot.tip(tablo, Plot.pointerX({
          className: "g-ipucu", x: (r: { donem: string }) => tarih(r.donem),
          y: (r: { v: Record<string, number | null> }) => Math.max(...Object.values(r.v).filter((x): x is number => x != null)),
          title: (r: { donem: string; v: Record<string, number | null> }) => [donemAdi(r.donem),
            ...gorunen.map((s) => `${s.ad}: ${r.v[s.k] == null ? "yok" : yuzde(r.v[s.k]!)}`)].join("\n"),
        })),
      ],
    });
    // Plot her katmana işaret türünü aria-label olarak yazar ve imleç katmanını her harekette
    // yeniden çizer; role'süz <g>'de aria-label geçersiz (axe). Grafiğin adı svg'de.
    const temizle = () => p.querySelectorAll("g[aria-label]").forEach((g) => g.removeAttribute("aria-label"));
    new MutationObserver(temizle).observe(p, { childList: true, subtree: true });
    temizle();
    p.setAttribute("role", "img");
    const sonSatir = tablo.at(-1)!;
    p.setAttribute("aria-label", `Enflasyon ve politika faizi, ${donemAdi(ilk)}–${donemAdi(son)}. ${gorunen.map((s) => `${s.ad} son: ${sonSatir.v[s.k] == null ? "yok" : yuzde(sonSatir.v[s.k]!)}`).join("; ")}.`);
    ucEtiketleri(p, gorunen.flatMap((s) => {
      const n = uzun.findLast((x) => x.k === s.k);
      return n ? [{ ...n, ad: KISA[s.k], renk: RENK[s.k] }] : [];
    }), boy, sag);
    const x = p.scale("x");
    ayKonumu = x && ((t) => x.apply(t));
    ayCizgisi = document.createElementNS("http://www.w3.org/2000/svg", "line");
    ayCizgisi.setAttribute("data-izci", "");
    ayCizgisi.setAttribute("y1", "14");
    ayCizgisi.setAttribute("y2", String(boy - 30));
    ayCizgisi.setAttribute("stroke", "var(--marka)");
    ayCizgisi.setAttribute("stroke-dasharray", "4 4");
    ayCizgisi.setAttribute("pointer-events", "none");
    p.append(ayCizgisi);
    const indeks = tablo.findIndex((r) => r.donem === eskiDonem);
    ay.max = String(tablo.length - 1);
    ay.value = String(indeks < 0 ? tablo.length - 1 : indeks);
    ayiGoster();
    tuval.append(p);
  }

  aralikD.forEach((b) => b.addEventListener("click", () => { yil = Number(b.dataset.yil); hashYaz(); ciz(); }));
  seriD.forEach((b) => b.addEventListener("click", () => { const k = b.dataset.seri!; acik.has(k) ? acik.delete(k) : acik.add(k); hashYaz(); ciz(); }));
  bolum.querySelector('[data-eylem="csv"]')?.addEventListener("click", () => {
    if (!tablo.length) { durumP.textContent = "İndirilecek veri yok."; return; }
    const gorunen = seriler.filter((s) => acik.has(s.k));
    const sat = [["donem", ...gorunen.map((s) => s.id ?? `${s.k}_bu_sitenin_hesabi`)].join(",")];
    for (const r of tablo) sat.push([r.donem, ...gorunen.map((s) => r.ham[s.k] ?? "")].join(","));
    dosyaIndir(new Blob([sat.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }),
      `turkiye-faiz-enflasyon-${tablo[0].donem}-${tablo.at(-1)!.donem}.csv`);
  });
  for (const tur of ["svg", "png"]) bolum.querySelector(`[data-eylem="${tur}"]`)?.addEventListener("click", async () => {
    const grafik = tuval.querySelector("svg");
    if (!grafik || !tablo.length) { durumP.textContent = "İndirilecek grafik yok."; return; }
    const ilk = tablo[0].donem, son = tablo.at(-1)!.donem;
    const svg = kaynakliSvg(grafik, "Türkiye · Enflasyon ve politika faizi", `${donemAdi(ilk)} – ${donemAdi(son)} · yüzde`, atif, "veri.korayoner.dev");
    const ad = `turkiye-faiz-enflasyon-${ilk}-${son}.${tur}`;
    try {
      await grafikIndir(svg, tur, ad);
    } catch { durumP.textContent = "Görsel hazırlanamadı. Diğer biçimi deneyin."; }
  });
  bolum.querySelector('[data-eylem="bagla"]')?.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}${parca()}`;
    try { await navigator.clipboard.writeText(url); durumP.textContent = "Bağlantı kopyalandı."; }
    catch { durumP.textContent = `Kopyalanamadı; bağlantı: ${url}`; }
  });
  let zaman = 0;
  addEventListener("resize", () => { clearTimeout(zaman); zaman = window.setTimeout(ciz, 200); });
  bolum.querySelectorAll<HTMLElement>("[hidden]").forEach((e) => (e.hidden = false));
  ciz();
}
