interface Uc { t: Date; v: number; ad: string; renk: string }
const NS = "http://www.w3.org/2000/svg";

export function ucEtiketleri(grafik: Element, uc: Uc[], yukseklik: number, bosluk: number) {
  if (!(grafik instanceof SVGSVGElement)) return;
  const plot = grafik as SVGSVGElement & { scale: (ad: "x" | "y") => { apply: (v: number | Date) => number } | undefined };
  const x = plot.scale("x"), y = plot.scale("y");
  if (!x || !y) return;
  const noktalar = uc.map((s) => ({ ...s, x: x.apply(s.t), y: y.apply(s.v) }))
    .filter((s) => Number.isFinite(s.x) && Number.isFinite(s.y)).sort((a, b) => a.y - b.y);
  const grup = document.createElementNS(NS, "g");
  grup.classList.add("grafik-uc-etiketleri");
  const sabit = noktalar.map((s) => Math.max(14, Math.min(s.y, yukseklik - 33)));
  for (let i = 1; i < sabit.length; i++) sabit[i] = Math.max(sabit[i], sabit[i - 1] + 15);
  for (let i = sabit.length - 1, sinir = yukseklik - 33; i >= 0; i--, sinir -= 15) {
    sabit[i] = Math.min(sabit[i], sinir);
    sinir = sabit[i];
  }
  const kes = Math.floor((bosluk - 13) / 5.7);
  noktalar.forEach((s, i) => {
    const cizgi = document.createElementNS(NS, "path");
    const metin = document.createElementNS(NS, "text");
    const ad = s.ad.length > kes ? s.ad.slice(0, kes - 1).trimEnd() + "…" : s.ad;
    cizgi.setAttribute("d", `M${s.x} ${s.y} L${s.x + 7} ${sabit[i]}`);
    cizgi.setAttribute("stroke", s.renk);
    cizgi.setAttribute("fill", "none");
    metin.setAttribute("x", String(s.x + 10));
    metin.setAttribute("y", String(sabit[i] + 4));
    metin.setAttribute("text-anchor", "start");
    metin.setAttribute("font-size", "11");
    metin.setAttribute("font-variant-numeric", "tabular-nums");
    metin.setAttribute("fill", "var(--metin)");
    metin.textContent = ad;
    if (ad !== s.ad) {
      const tam = document.createElementNS(NS, "title");
      tam.textContent = s.ad;
      metin.append(tam);
    }
    grup.append(cizgi, metin);
  });
  grafik.append(grup);
}
