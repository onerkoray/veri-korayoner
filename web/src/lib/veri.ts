// Derleme zamanı veri katmanı: yayin/site-veri (kanonik) ve yayin/api (katalog).
import { readFileSync, existsSync } from "node:fs";
import { FARK_BIRIM, ardisikDonem, type Nokta } from "./okuma.ts";
import { join } from "node:path";

const YAYIN = join(process.cwd(), "..", "yayin");

export interface Izin { gosterim: boolean; indirme: boolean; api: boolean }
export interface Gozlem { donem: string; deger: string | null; durum?: string | null }
export interface KaynakOzet {
  id: string; ad: string; kurum: string; adres: string; belge: string | null;
  lisans: string | null; lisans_kanit: string | null; lisans_inceleme: string | null; atif_zorunlu: boolean;
  kosullar?: string[];
}
export interface Seri {
  id: string; baslik: string; ulke: string; siklik: string; birim: string; carpan: number; tema: string;
  kaynak: KaynakOzet; kaynak_kod: string; kaynak_adi: string | null; kaynak_not: string | null;
  kaynak_guncelleme: string | null; cekildi: string; izin: Izin; gozlemler: Gozlem[];
  /** Katalogdan: kaynağın gözlemi mi, kaynağın kendi model tahmini mi (kayıtta beyan). */
  deger_turu?: "gozlem" | "model_tahmini";
}
export interface Kaynak extends KaynakOzet { durum: string; erisim: string; yayin: Izin }

const oku = (y: string) => JSON.parse(readFileSync(join(YAYIN, y), "utf8"));

export function seriler(): Seri[] {
  const k = oku("site-veri/seriler.json");
  return k.seriler.map((s: { id: string; deger_turu?: Seri["deger_turu"] }) =>
    ({ ...oku(`site-veri/seri/${s.id}.json`), deger_turu: s.deger_turu ?? "gozlem" }) as Seri);
}
/** Model tahmini etiketi (denetim D-06): kaynağın modelle ürettiği seri; son değer içinde
 *  bulunulan ya da gelecek bir yıla aitse projeksiyondur. Gözlem serisinde null. */
export function degerTuru(s: Pick<Seri, "deger_turu" | "gozlemler" | "cekildi">): string | null {
  if (s.deger_turu !== "model_tahmini") return null;
  const sn = [...s.gozlemler].reverse().find((g) => g.deger != null);
  const proj = sn && Number(sn.donem.slice(0, 4)) >= Number(s.cekildi.slice(0, 4));
  return proj ? `Model tahmini · ${sn!.donem.slice(0, 4)} projeksiyon` : "Model tahmini";
}

export function gozlemEtiketi(s: Pick<Seri, "deger_turu" | "cekildi">, g: Gozlem): string | null {
  if (g.deger == null) return null;
  if (s.deger_turu === "model_tahmini") {
    return Number(g.donem.slice(0, 4)) >= Number(s.cekildi.slice(0, 4)) ? "Projeksiyon" : "Model serisi";
  }
  return g.durum && g.durum !== "A" ? `Kaynak bayrağı: ${g.durum}` : null;
}
export function kaynaklar(): Kaynak[] { return oku("api/v1/kaynaklar.json").kaynaklar; }
export function kisaKurum(kurum: string): string {
  return kurum.replace(/\s*\(.*\)$/, "").replace("Uluslararası Ödemeler Bankası", "BIS")
    .replace("Avrupa Birliği İstatistik Ofisi", "Eurostat").replace("Uluslararası Çalışma Örgütü", "ILO")
    .replace("Avrupa Merkez Bankası", "ECB").replace("UNESCO Institute for Statistics", "UNESCO UIS");
}
/** Kayıttaki okuma bilgisi (site-veri/seriler.json): bağlam metni, not, ilişkili göstergeler. */
export interface Baglam { baglam: string | null; not: string | null; iliskili: string[] }
export function baglamlar(): Map<string, Baglam> {
  return new Map((oku("site-veri/seriler.json").seriler as ({ id: string } & Partial<Baglam>)[])
    .map((s) => [s.id, { baglam: s.baglam ?? null, not: s.not ?? null, iliskili: s.iliskili ?? [] }]));
}

export interface Emsal { id: string; birim: string; siklik: string; kaynak: string; ulkeler: Record<string, Gozlem[]> }
/** Emsal ülke gözlemleri (yalnız kayıtta `emsal` listesi olan seriler). */
export function emsal(id: string): Emsal | null {
  const y = `site-veri/emsal/${id}.json`;
  return existsSync(join(YAYIN, y)) ? oku(y) : null;
}
export function emsalNoktalari(e: Emsal): Record<string, Nokta[]> {
  return Object.fromEntries(Object.entries(e.ulkeler).map(([u, g]) => [u, g.filter((x) => x.deger != null).map((x) => ({ donem: x.donem, v: Number(x.deger) }))]));
}
export interface Olay { gun: string; seri: string; tur: "yeni-donem" | "revizyon"; donem?: string; onceki?: string | null; yeni?: string | null; adet?: number; ilk?: string; son?: string }
export function degisiklikler(): Olay[] {
  const y = "site-veri/degisiklikler.json";
  return existsSync(join(YAYIN, y)) ? oku(y).kayitlar : [];
}
export interface SeriDurumu {
  id: string; gecikti: boolean; ardisik_hata: number; son_kontrol: string | null; son_basarili_kontrol: string | null;
  son_gozlem: string | null; estimated_release_at?: string | null; source_release_at?: string | null;
  site_published_at?: string | null; error_class?: string | null;
}
export interface KaynakDurumu { id: string; seri: number; son_basarili_kontrol: string | null; hatali: string[]; geciken: string[] }
export interface Durum { son_kontrol: string; last_attempt_at?: string | null; ozet: { seri: number; yayinda: number; hatali: number; geciken: number }; kaynaklar: KaynakDurumu[]; seriler: SeriDurumu[] }
/** api/v1/durum.json: sağlık ve tazelik (yoksa null). */
export function durum(): Durum | null {
  const y = "api/v1/durum.json";
  return existsSync(join(YAYIN, y)) ? oku(y) : null;
}
export function noktalar(s: Seri): Nokta[] { return dolu(s).map((g) => ({ donem: g.donem, v: Number(g.deger) })); }
export function asilKaynak(s: Pick<Seri, "kaynak_not">): string {
  return (s.kaynak_not ?? "").split(/[;\n]/)[0].replace(/,?\s*uri:.*$/, "").trim();
}
export function grafikKaynagi(s: Pick<Seri, "kaynak" | "kaynak_kod" | "kaynak_guncelleme" | "cekildi" | "kaynak_not">): string {
  const asil = asilKaynak(s);
  const guncel = s.kaynak_guncelleme ? `Kaynak güncellemesi ${tarih(s.kaynak_guncelleme)}` : `Sitede son veri değişikliği ${tarih(s.cekildi)}`;
  return [s.kaynak.kurum, s.kaynak_kod, asil, guncel].filter(Boolean).join(" · ");
}

export const ULKE: Record<string, string> = {
  TUR: "Türkiye", BRA: "Brezilya", MEX: "Meksika", ZAF: "Güney Afrika", POL: "Polonya", HUN: "Macaristan",
  IND: "Hindistan", IDN: "Endonezya", CHL: "Şili", COL: "Kolombiya", ROU: "Romanya", EUU: "AB-27",
};
export const ulkeAdi = (k: string) => ULKE[k] ?? k;
export function uretildi(): string { return oku("api/v1/kaynaklar.json").uretildi; }

export const TEMA: Record<string, string> = {
  buyume: "Büyüme ve gelir", enflasyon: "Enflasyon", "dis-sektor": "Dış sektör", isgucu: "İşgücü",
  "doviz-rezerv": "Döviz ve rezervler", "para-politikasi": "Para politikası", "kamu-maliyesi": "Kamu maliyesi",
  bankacilik: "Bankacılık ve kredi", konut: "Konut", "dis-ticaret": "Dış ticaret", toplum: "Nüfus ve toplum", enerji: "Enerji",
};
export const TEMA_SIRA = Object.keys(TEMA);

export const DURUM: Record<string, [string, string]> = {
  aktif: ["Aktif", "iyi"], gelistiriliyor: ["Geliştiriliyor", "bilgi"], planlandi: ["Planlandı", "soluk"],
  "anahtar-gerekli": ["Anahtar gerekli", "uyari"], "lisans-gerekli": ["Lisans gerekli", "uyari"],
  "yalniz-katalog": ["Yalnız katalog", "soluk"],
};

// ---- sayılar: Türkçe biçim ----------------------------------------------------
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
export function sayi(v: number, ondalik = 0): string {
  // Gösterim hassasiyetinde sıfıra yuvarlanan negatif değer "−0,0" yazılmaz (denetim D-09).
  if (Number(Math.abs(v).toFixed(ondalik)) === 0) v = 0;
  return new Intl.NumberFormat("tr-TR", { minimumFractionDigits: ondalik, maximumFractionDigits: ondalik })
    .format(v).replace("-", "−");
}
export function farkYaz(v: number, ondalik: number, onEk = ""): string {
  const isaret = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: ondalik, signDisplay: "exceptZero" })
    .formatToParts(v).find((p) => p.type === "plusSign" || p.type === "minusSign")?.value.replace("-", "−") ?? "";
  return isaret + onEk + sayi(Math.abs(v), ondalik);
}

export function deger(s: Pick<Seri, "birim" | "carpan">, ham: string | number | null, kisa = false): string {
  if (ham == null) return "—";
  const v = Number(ham) * (s.carpan || 1);
  if (!Number.isFinite(v)) return "—";
  switch (s.birim) {
    case "yuzde": return `${sayi(v, 1).startsWith("−") ? "−" : ""}%${sayi(Math.abs(v), 1)}`;
    case "yuzde-gsyh": return `${deger({ birim: "yuzde", carpan: 1 }, v)}${kisa ? "" : " GSYH"}`;
    // İki oranın farkı (ör. BIS kredi açığı: fiili − eğilim): yüzde değil yüzde puan.
    case "yuzde-puan": return sayi(v, 1) + (kisa ? "" : " yüzde puan");
    case "PPP-2021-USD": return sayi(v, 0) + " SAGP $";
    case "abonelik": return sayi(v, 1) + (kisa ? "" : " hat / 100 kişi");
    case "milyon-kisi-basina": return sayi(v, 1) + (kisa ? "" : " / milyon kişi");
    case "USD": {
      const a = Math.abs(v);
      if (a >= 1e12) return sayi(v / 1e12, 2) + " trilyon $";
      if (a >= 1e9) return sayi(v / 1e9, 1) + " milyar $";
      if (a >= 1e6) return sayi(v / 1e6, 1) + " milyon $";
      return sayi(v, 0) + " $";
    }
    case "TRY/USD": case "TRY/EUR": return sayi(v, 2) + " TL";
    case "endeks": case "puan": return sayi(v, 1);
    case "PPS": return sayi(v, 0) + " PPS";
    case "yil": return sayi(v, 1) + " yıl";
    case "ay": return sayi(v, 1) + (kisa ? "" : " ay");
    case "dogum": return sayi(v, 2) + (kisa ? "" : " çocuk");
    case "kisi": return Math.abs(v) >= 1e6 ? sayi(v / 1e6, 1) + " milyon" : sayi(v, 0);
    default: return sayi(v, 2) + " " + s.birim;
  }
}
export function birimAdi(b: string): string {
  if (b === "milyon-kisi-basina") return "tam zaman eşdeğeri / milyon kişi";
  return ({ yuzde: "yüzde", "yuzde-gsyh": "GSYH'ye oran, yüzde", "yuzde-puan": "yüzde puan (iki oranın farkı)", USD: "ABD doları, cari", "PPP-2021-USD": "sabit 2021 uluslararası doları (SAGP)", abonelik: "100 kişi başına hat aboneliği", "TRY/USD": "1 ABD doları kaç TL", "TRY/EUR": "1 euro kaç TL", PPS: "satın alma gücü standardı (PPS)", yil: "yıl", kisi: "kişi", endeks: "endeks", puan: "puan (0–100 ölçek)", ay: "ay (ithalatı karşılama)", dogum: "kadın başına doğum" } as Record<string, string>)[b] ?? b;
}
export function siklikAdi(s: string): string {
  return ({ yillik: "Yıllık", yariyillik: "Yarıyıllık", ceyreklik: "Çeyreklik", aylik: "Aylık", haftalik: "Haftalık", gunluk: "Günlük" } as Record<string, string>)[s] ?? s;
}
export function tarih(iso: string | null): string {
  if (!iso) return "bilinmiyor";
  const [y, m, g] = iso.slice(0, 10).split("-").map(Number);
  return `${g} ${AYLAR[m - 1]} ${y}`;
}
/** Dönem anahtarını tarihe çevirir: 2025, 2025-03, 2025-Q2, 2025-03-14. */
export function donemTarihi(d: string): Date {
  const y = Number(d.slice(0, 4));
  const q = /-Q([1-4])$/.exec(d.replace(/-S([12])$/, (_: string, s: string) => (s === "1" ? "-Q1" : "-Q3")));
  if (q) return new Date(Date.UTC(y, (Number(q[1]) - 1) * 3, 1));
  const p = d.split("-");
  return new Date(Date.UTC(y, p[1] ? Number(p[1]) - 1 : 0, p[2] ? Number(p[2]) : 1));
}
export function dolu(s: Seri): Gozlem[] { return s.gozlemler.filter((g) => g.deger != null); }
export function son(s: Seri): Gozlem | null { const d = dolu(s); return d.length ? d[d.length - 1] : null; }
export function onceki(s: Seri): Gozlem | null { const d = dolu(s); return d.length > 1 ? d[d.length - 2] : null; }

/** Son değişim: oranlarda puan farkı, düzeylerde yüzde değişim. Formül sayfada yazılı. */
export function degisim(s: Seri): { metin: string; yon: number } | null {
  const a = onceki(s), b = son(s);
  if (!a || !b || !ardisikDonem(a.donem, b.donem, s.siklik)) return null;
  const x = Number(a.deger), y = Number(b.deger);
  if (s.birim.startsWith("yuzde")) {
    const f = y - x;
    return { metin: farkYaz(f, 1) + " puan", yon: Math.sign(f) };
  }
  // Sınırlı ölçekli düzeyler: fark birincil; Gini'de göreli değişim yanında.
  if (s.birim === "puan" || s.birim in FARK_BIRIM) {
    const f = y - x, rel = x ? ` (göreli ${farkYaz(f / x * 100, 1, "%")})` : "";
    return { metin: farkYaz(f, s.birim === "dogum" ? 2 : 1) + (s.birim === "puan" ? " puan" + rel : " " + FARK_BIRIM[s.birim]), yon: Math.sign(f) };
  }
  if (x === 0) return null;
  const f = (y / x - 1) * 100;
  return { metin: farkYaz(f, 1, "%"), yon: Math.sign(f) };
}
