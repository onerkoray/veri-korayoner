// Derleme sonrası denetim: yayına çıkmadan önce kırmızı olmalı.
//  - satır içi betik yok (CSP script-src 'self'); JSON-LD hariç
//  - "NaN", "undefined", "Infinity" yazılmış sayfa yok
//  - her yayımlanmış seri için sayfa var; API izni olmayan serinin API dosyası yok
//  - her sayfada tek <h1>, <title>, canonical
//  - her Dataset düğümünde name, 50-5000 karakter description, creator ve license var
//    (Search Console 18 Kasım 2026: iç içe açıklamasız düğüm ve lisanssız panel)
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(WEB, "dist");
const hatalar = [];
const manifest = JSON.parse(readFileSync(join(DIST, "api", "v1", "manifest.json"), "utf8"));
function gez(d, out = []) {
  for (const a of readdirSync(d)) { const y = join(d, a); statSync(y).isDirectory() ? gez(y, out) : out.push(y); }
  return out;
}
// Google, DataCatalog.dataset içindeki yalın @id başvurularını da veri kümesi sayar.
const anaSeriler = new Map();
const detaySeriler = new Map();
function veriKumeleri(x, out = []) {
  if (Array.isArray(x)) { for (const v of x) veriKumeleri(v, out); return out; }
  if (!x || typeof x !== "object") return out;
  const t = x["@type"];
  if (t === "DataCatalog" && x.dataset != null) {
    const liste = Array.isArray(x.dataset) ? x.dataset : [x.dataset];
    if (liste.some((d) => d?.["@type"] !== "Dataset")) hatalar.push("DataCatalog içinde eksik Dataset tanımı");
  }
  if (t === "Dataset" || (Array.isArray(t) && t.includes("Dataset"))) out.push(x);
  for (const v of Object.values(x)) veriKumeleri(v, out);
  return out;
}
const sayfalar = gez(DIST).filter((y) => y.endsWith(".html"));
for (const y of sayfalar) {
  const s = readFileSync(y, "utf8"), ad = y.slice(DIST.length + 1);
  for (const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/type="application\/ld\+json"/.test(m[1])) {
      let j; try { j = JSON.parse(m[2]); } catch { hatalar.push(ad + ": geçersiz JSON-LD"); continue; }
      for (const d of veriKumeleri(j)) {
        if (!d.name?.trim()) hatalar.push(ad + ": Dataset name yok");
        if (!d.creator?.name?.trim() && !d.creator?.["@id"]) hatalar.push(ad + ": Dataset creator yok");
        const hedef = ad === "index.html" ? anaSeriler : /^gosterge[\\/]/.test(ad) ? detaySeriler : null;
        if (hedef) {
          const id = d["@id"];
          if (!id || hedef.has(id)) hatalar.push(ad + ": eksik veya yinelenen Dataset kimliği " + id);
          hedef.set(id, JSON.stringify([d.url, d.name, d.description, d.creator, d.license]));
        }
        const n = (d.description || "").length;
        if (n < 50 || n > 5000) hatalar.push(ad + ": Dataset description " + n + " karakter (50-5000 olmalı)");
        if (!d.license) hatalar.push(ad + ": Dataset license yok");
        // Google Dataset: spatialCoverage metin veya Place olmalı.
        if ("spatialCoverage" in d) {
          const yerler = Array.isArray(d.spatialCoverage) ? d.spatialCoverage : [d.spatialCoverage];
          if (!yerler.length || yerler.some((yer) =>
            typeof yer === "string" ? !yer.trim() : yer?.["@type"] !== "Place"
          )) hatalar.push(ad + ": Dataset spatialCoverage metin veya Place olmalı");
        }
        for (const dagitim of d.distribution ?? []) {
          const url = new URL(dagitim.contentUrl);
          if (url.origin === "https://veri.korayoner.dev" && !existsSync(join(DIST, url.pathname))) {
            hatalar.push(ad + ": Dataset dağıtım dosyası yok " + url.pathname);
          }
        }
      }
      continue;
    }
    if (!/\bsrc=/.test(m[1]) && m[2].trim()) hatalar.push(ad + ": satır içi betik");
    const src = m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (src && (/^(?:[a-z][a-z\d+.-]*:)?[\/\\]{2}/i.test(src) || /^[a-z][a-z\d+.-]*:/i.test(src))) {
      hatalar.push(ad + ": dış kaynaklı betik");
    }
  }
  const metin = s.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
  for (const k of ["NaN", "undefined", "Infinity"]) if (new RegExp("\\b" + k + "\\b").test(metin)) hatalar.push(ad + ": '" + k + "' yazılmış");
  // Yinelenen id: getElementById ilkini döndürür, betik yanlış öğeye bağlanır (API deneme aracında oldu).
  const idler = [...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  for (const i of new Set(idler.filter((x, j) => idler.indexOf(x) !== j))) hatalar.push(ad + `: id="${i}" birden fazla`);
  if (ad !== "404.html") {
    if ((s.match(/<h1\b/g) || []).length !== 1) hatalar.push(ad + ": tek <h1> değil");
    if (!/<link rel="canonical"/.test(s)) hatalar.push(ad + ": canonical yok");
    if (!s.includes(`<meta name="veri-release" content="${manifest.release_id}"`)) hatalar.push(ad + ": yayın kimliği API manifestiyle farklı");
  }
}
const katalog = JSON.parse(readFileSync(join(WEB, "..", "yayin", "site-veri", "seriler.json"), "utf8"));
for (const s of katalog.seriler) {
  if (!existsSync(join(DIST, "gosterge", s.id, "index.html"))) hatalar.push("sayfa yok: " + s.id);
  const api = join(DIST, "api", "v1", "seri", s.id + ".json");
  if (!s.izin.api && existsSync(api)) hatalar.push("API izni yok ama dosya yayında: " + s.id);
  if (!s.izin.indirme && existsSync(api.replace(/\.json$/, ".csv"))) hatalar.push("indirme izni yok ama CSV yayında: " + s.id);
}
if (existsSync(join(DIST, "site-veri"))) hatalar.push("site-veri/ yayına çıkmamalı");
// Emsal API dosyası yalnız API izni olan seriye ait olabilir.
const emsalDizin = join(DIST, "api", "v1", "emsal");
const apiIzinli = new Set(katalog.seriler.filter((s) => s.izin.api).map((s) => s.id));
if (existsSync(emsalDizin)) for (const a of readdirSync(emsalDizin)) {
  if (!apiIzinli.has(a.replace(/\.json$/, ""))) hatalar.push("API izni yok ama emsal dosyası yayında: " + a);
}
// Değişiklik günlüğünün API kopyasında API izni olmayan seri olmamalı.
const gunluk = join(DIST, "api", "v1", "degisiklikler.json");
if (existsSync(gunluk)) for (const k of JSON.parse(readFileSync(gunluk, "utf8")).kayitlar) {
  if (!apiIzinli.has(k.seri)) hatalar.push("API izni yok ama günlükte: " + k.seri);
}
// Gömülen grafikler asıl gösterge sayfasına kanonik bağlanır ve dizine kapalıdır.
for (const y of sayfalar) {
  const ad = y.slice(DIST.length + 1), s = readFileSync(y, "utf8");
  const gomec = /^embed[\\/]([a-z0-9-]+)[\\/]index\.html$/.exec(ad);
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(s);
  if (gomec) {
    if (!noindex || !s.includes(`rel="canonical" href="https://veri.korayoner.dev/gosterge/${gomec[1]}"`)) hatalar.push(ad + ": gömülü sayfa dizin ayarı");
    if (!katalog.seriler.some((x) => x.id === gomec[1] && x.izin.indirme && x.izin.api)) hatalar.push(ad + ": gömülü grafik için dağıtım izni yok");
  } else if (noindex) hatalar.push(ad + ": noindex");
}
for (const seri of katalog.seriler) {
  const id = `https://veri.korayoner.dev/gosterge/${seri.id}#veri`;
  if (!anaSeriler.has(id) || anaSeriler.get(id) !== detaySeriler.get(id))
    hatalar.push("Katalog ve gösterge sayfasında eksik veya farklı Dataset: " + seri.id);
}
if (anaSeriler.size !== katalog.seriler.length) hatalar.push("Katalog Dataset sayısı seri sayısıyla uyuşmuyor");
const harita = existsSync(join(DIST, "sitemap.xml")) ? readFileSync(join(DIST, "sitemap.xml"), "utf8") : "";
if (!harita) hatalar.push("sitemap.xml yok");
for (const s of katalog.seriler) if (harita && !harita.includes(`/gosterge/${s.id}</loc>`)) hatalar.push("site haritasında yok: " + s.id);
if (!/Sitemap: https:\/\/veri\.korayoner\.dev\/sitemap\.xml/.test(readFileSync(join(DIST, "robots.txt"), "utf8"))) hatalar.push("robots.txt site haritasını göstermiyor");
if (hatalar.length) { console.error(hatalar.map((h) => "  HATA  " + h).join("\n")); process.exit(1); }
console.log(`denetim: ${sayfalar.length} sayfa, ${katalog.seriler.length} seri — temiz`);
