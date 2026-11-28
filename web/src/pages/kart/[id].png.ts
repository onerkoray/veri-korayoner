import type { APIRoute, GetStaticPaths } from "astro";
import { join } from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { birimAdi, deger, degerTuru, dolu, grafikKaynagi, seriler, type Seri } from "../../lib/veri";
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
  const alt = `Kaynak · ${grafikKaynagi(s)}`;
  const chart = kisa.map((g) => Number(g.deger));
  const lo = Math.min(...chart), hi = Math.max(...chart);
  const ilk = zaman(kisa[0].donem), bitis = zaman(son.donem);
  const x = (p: string) => 63 + 1074 * ((zaman(p) - ilk) / (bitis - ilk || 1));
  const y = (v: number) => hi === lo ? 431 : 493 - 124 * ((v - lo) / (hi - lo));
  const yol = kisa.map((g, i) => `${i && ardisikDonem(kisa[i - 1].donem, g.donem, s.siklik) ? "L" : "M"}${x(g.donem).toFixed(1)} ${y(chart[i]).toFixed(1)}`).join(" ");
  const grafik = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#faf8f3"/>
    <path d="M63 81h1074m-1074 289h1074m-1074 41h1074m-1074 41h1074m-1074 41h1074m-1074 51h1074" stroke="#dfdbd2"/>
    <path d="${yol}" fill="none" stroke="#aa514c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(son.donem)}" cy="${y(chart.at(-1)!)}" r="5" fill="#aa514c"/>
  </svg>`);
  const katmanlar: OverlayOptions[] = [];
  function satir(metin: string, px: number, renk: string, top: number, yuz: "regular" | "bold" | "serif" = "regular", width = 1074) {
    const font = yuz === "serif" ? "DejaVu Serif Bold" : yuz === "bold" ? "Inter Bold" : "Inter";
    const dosya = yuz === "serif" ? "dejavu-serif-bold.ttf" : `inter-${yuz}.ttf`;
    katmanlar.push({ left: 63, top, input: { text: {
      text: `<span foreground="${renk}">${yazi(metin)}</span>`,
      width, font: `${font} ${px}`, fontfile: join(process.cwd(), "assets", dosya), rgba: true, dpi: 72,
    } } });
  }
  satir("Türkiye Verisi", 21, "#863c38", 43, "bold");
  satir(s.baslik, 45, "#22211e", 100, "serif");
  satir(deger(s, son.deger), 52, "#22211e", 236, "bold");
  satir([donemAdi(son.donem), birimAdi(s.birim), degerTuru(s)].filter(Boolean).join("  ·  "), 21, "#5b5750", 311);
  satir(`${donemAdi(kisa[0].donem)} – ${donemAdi(son.donem)}`, 17, "#5b5750", 512);
  satir(alt, 15, "#5b5750", 552, "regular", 1060);
  satir("veri.korayoner.dev", 16, "#863c38", 600, "bold");
  const png = await sharp(grafik).composite(katmanlar).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
