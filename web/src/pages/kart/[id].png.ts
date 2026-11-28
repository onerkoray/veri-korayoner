import type { APIRoute, GetStaticPaths } from "astro";
import { join } from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { asilKaynak, birimAdi, deger, degerTuru, dolu, seriler, type Seri } from "../../lib/veri";
import { ardisikDonem, donemAdi, zaman } from "../../lib/okuma";

export const getStaticPaths: GetStaticPaths = () => seriler()
  .filter((s) => s.izin.indirme && dolu(s).length)
  .map((seri) => ({ params: { id: seri.id }, props: { seri } }));

const yazi = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const GET: APIRoute = async ({ props }) => {
  const s = props.seri as Seri;
  const d = dolu(s);
  const son = d.at(-1)!;
  const kisa = d.slice(-36);
  const asil = asilKaynak(s);
  const alt = `Kaynak: ${s.kaynak.kurum}${asil ? ` · ${asil}` : ""}`;
  const chart = kisa.map((g) => Number(g.deger));
  const lo = Math.min(...chart), hi = Math.max(...chart);
  const ilk = zaman(kisa[0].donem), bitis = zaman(son.donem);
  const x = (p: string) => 63 + 1074 * ((zaman(p) - ilk) / (bitis - ilk || 1));
  const y = (v: number) => hi === lo ? 431 : 493 - 124 * ((v - lo) / (hi - lo));
  const yol = kisa.map((g, i) => `${i && ardisikDonem(kisa[i - 1].donem, g.donem, s.siklik) ? "L" : "M"}${x(g.donem).toFixed(1)} ${y(chart[i]).toFixed(1)}`).join(" ");
  const grafik = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#101e30"/>
    <path d="M0 0h1200v9H0z" fill="#42d6ad"/>
    <path d="M63 370h1074m-1074 41h1074m-1074 41h1074m-1074 41h1074m-1074 51h1074" stroke="#30475d"/>
    <path d="${yol}" fill="none" stroke="#42d6ad" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(son.donem)}" cy="${y(chart.at(-1)!)}" r="7" fill="#42d6ad"/>
  </svg>`);
  const font = (bold: boolean) => join(process.cwd(), "assets", bold ? "inter-bold.ttf" : "inter-regular.ttf");
  const katmanlar: OverlayOptions[] = [];
  function satir(metin: string, px: number, renk: string, top: number, bold = false, width = 1074) {
    katmanlar.push({ left: 63, top, input: { text: {
      text: `<span foreground="${renk}">${yazi(metin)}</span>`,
      width, font: `Inter ${bold ? "Bold " : ""}${px}`, fontfile: font(bold), rgba: true, dpi: 72,
    } } });
  }
  satir("TÜRKİYE VERİSİ  /  EKONOMİK GÖSTERGELER", 21, "#42d6ad", 43, true);
  satir(s.baslik, 45, "#f3f8fb", 100, true);
  satir(deger(s, son.deger), 52, "#f3f8fb", 236, true);
  satir([donemAdi(son.donem), birimAdi(s.birim), degerTuru(s)].filter(Boolean).join("  ·  "), 21, "#b9c8d6", 311);
  satir(`${donemAdi(kisa[0].donem)} – ${donemAdi(son.donem)}`, 17, "#b9c8d6", 512);
  satir(alt, 16, "#b9c8d6", 557, false, 1060);
  satir("veri.korayoner.dev", 18, "#42d6ad", 595, true);
  const png = await sharp(grafik).composite(katmanlar).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
