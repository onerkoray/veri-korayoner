import type { APIRoute } from "astro";
import { degisiklikler, seriler } from "../lib/veri";
import { donemAdi } from "../lib/okuma";

const xml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const GET: APIRoute = ({ site }) => {
  const katalog = new Map(seriler().filter((s) => s.izin.api).map((s) => [s.id, s]));
  const kok = new URL("/", site);
  const akis = new URL("/feed.xml", site).href;
  const kayitlar = degisiklikler().filter((olay) => katalog.has(olay.seri)).slice(0, 40);
  const maddeler = kayitlar.map((olay) => {
    const seri = katalog.get(olay.seri)!;
    const adres = new URL(`/gosterge/${seri.id}`, site).href;
    const tur = olay.tur === "revizyon" ? "Revizyon" : "Yeni veri";
    const donem = olay.donem ? donemAdi(olay.donem) : olay.ilk && olay.son ? `${donemAdi(olay.ilk)} – ${donemAdi(olay.son)}` : "";
    const kimlik = [olay.seri, olay.gun, olay.tur, olay.donem ?? olay.ilk, olay.son].filter(Boolean).join("/");
    const aciklama = [tur, donem, olay.adet ? `${olay.adet} gözlem` : "", `Kaynak: ${seri.kaynak.kurum} (${seri.kaynak_kod})`].filter(Boolean).join(" · ");
    return `    <item><title>${xml(`${seri.baslik} · ${tur}`)}</title><link>${xml(adres)}</link><guid isPermaLink="false">${xml(`${kok.hostname}/${kimlik}`)}</guid><pubDate>${new Date(olay.gun).toUTCString()}</pubDate><description>${xml(aciklama)}</description></item>`;
  });
  const icerik = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel><title>Türkiye Verisi — Veri değişiklikleri</title>',
    `    <link>${xml(kok.href)}</link><atom:link href="${xml(akis)}" rel="self" type="application/rss+xml"/>`,
    '    <description>Türkiye göstergelerinde yeni gözlemler ve geçmiş veri revizyonları.</description><language>tr</language>',
    ...maddeler,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
  return new Response(icerik, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
};
