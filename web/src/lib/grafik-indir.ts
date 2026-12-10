export function dosyaIndir(dosya: Blob, ad: string) {
  const href = URL.createObjectURL(dosya);
  const a = Object.assign(document.createElement("a"), { href, download: ad });
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export async function grafikIndir(svg: string, tur: string, ad: string) {
  const dosya = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  if (tur === "svg") {
    dosyaIndir(dosya, ad);
    return;
  }
  const resim = new Image();
  resim.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await resim.decode();
  const tuval = document.createElement("canvas");
  tuval.width = resim.width * 2;
  tuval.height = resim.height * 2;
  const cizici = tuval.getContext("2d");
  if (!cizici) throw new Error("Canvas açılamadı");
  cizici.drawImage(resim, 0, 0, tuval.width, tuval.height);
  const png = await new Promise<Blob | null>((bitir) => tuval.toBlob(bitir, "image/png"));
  if (!png) throw new Error("PNG oluşturulamadı");
  dosyaIndir(png, ad);
}

export function kaynakliSvg(grafik: SVGSVGElement, baslik: string, donem: string, kaynak: string, adres: string) {
  const ns = "http://www.w3.org/2000/svg";
  const kok = document.createElementNS(ns, "svg");
  const cizim = grafik.cloneNode(true) as SVGSVGElement;
  const stil = getComputedStyle(grafik);
  const renk = (token: string) => stil.getPropertyValue(token).trim();
  const w = Math.round(grafik.width.baseVal.value || 960);
  const h = Math.round(grafik.height.baseVal.value || 340);
  const W = Math.max(720, w + 32);
  function ekle(ad: string, alanlar: Record<string, number | string>, metin?: string) {
    const n = document.createElementNS(ns, ad);
    for (const [k, v] of Object.entries(alanlar)) n.setAttribute(k, String(v));
    if (metin) n.textContent = metin;
    kok.append(n);
  }
  function satirlar(s: string, sinir: number) {
    const sonuc: string[] = [];
    let satir = "";
    for (const kelime of s.split(/\s+/)) {
      if (satir && satir.length + 1 + kelime.length > sinir) {
        sonuc.push(satir);
        satir = kelime;
      } else satir = satir ? `${satir} ${kelime}` : kelime;
    }
    return [...sonuc, satir];
  }
  const ust = satirlar(baslik, Math.floor((W - 48) / 12));
  const alt = satirlar(kaynak, Math.floor((W - 48) / 8));
  const y = 62 + 24 * (ust.length - 1);
  const H = y + h + 58 + 18 * (alt.length - 1);
  kok.setAttribute("viewBox", `0 0 ${W} ${H}`);
  kok.setAttribute("width", String(W));
  kok.setAttribute("height", String(H));
  ekle("title", {}, baslik);
  ekle("rect", { width: W, height: H, fill: renk("--yuzey") });
  const metin = { x: 24, fill: renk("--metin"), "font-family": "system-ui, sans-serif", "font-size": 13 };
  ust.forEach((s, i) => ekle("text", { ...metin, y: 31 + 24 * i, "font-family": "Inter, system-ui, sans-serif", "font-size": 19, "font-weight": 600 }, s));
  ekle("text", { ...metin, y: y - 11 }, donem);
  cizim.querySelectorAll(".g-imlec, .g-ipucu, .izci, [data-izci]").forEach((el) => el.remove());
  cizim.setAttribute("x", String((W - w) / 2));
  cizim.setAttribute("y", String(y));
  kok.append(cizim);
  alt.forEach((s, i) => ekle("text", { ...metin, y: y + h + 18 + 18 * i }, s));
  ekle("text", { ...metin, y: H - 12, fill: renk("--soluk") }, adres);
  return new XMLSerializer().serializeToString(kok).replace(/var\((--[a-z0-9-]+)\)/g, (_, token: string) => renk(token));
}
