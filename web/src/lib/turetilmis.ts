// Bu sitenin hesapladığı seriler. Kaynak serileri değiştirmez; formül sayfasında yazılı,
// API'de yayımlanmaz (kurumların serisi değildir), hesap her derlemede yeniden yapılır.
import { seriler, emsal, emsalNoktalari, noktalar, deger, grafikKaynagi, type Seri } from "./veri.ts";
import { ardisikDonem, reelFaiz, sirala, type Nokta, type Sira } from "./okuma.ts";
import { medyanSerisi } from "./karsilastir-cekirdek.ts";

export const REEL_ID = "reel-politika-faizi";

export function ayniDonemFarki(sol: Nokta[], sag: Nokta[]): Nokta[] {
  const eslesme = new Map(sag.map((p) => [p.donem, p.v]));
  return sol.flatMap((p) => {
    const v = eslesme.get(p.donem);
    return v == null ? [] : [{ donem: p.donem, v: p.v - v }];
  });
}

export function ortalamadanSapma(d: Nokta[], pencere: number): Nokta[] {
  let adet = 0, toplam = 0;
  const sonuc: Nokta[] = [];
  for (const [i, p] of d.entries()) {
    if (i && !ardisikDonem(d[i - 1].donem, p.donem, "aylik")) { adet = 0; toplam = 0; }
    if (adet === pencere) {
      if (toplam > 0) sonuc.push({ donem: p.donem, v: 100 * (p.v / (toplam / pencere) - 1) });
      toplam -= d[i - pencere].v;
      adet--;
    }
    toplam += p.v;
    adet++;
  }
  return sonuc;
}

const HESAPLAR = [
  { id: "enflasyon-emsal-farki", baslik: "Türkiye enflasyonunun emsal medyanından farkı", birim: "yuzde-puan",
    ids: ["bis-tufe-yillik-tr"], formul: "Türkiye’nin yıllık TÜFE değişimi − aynı ayın emsal ülke medyanı.",
    yontem: "Türkiye ve bölge toplamları medyan dışında kalır. Emsal grubunun en az %60’ı ve en az iki ülke için gözlem bulunan aylar hesaplanır. Gözlemi bulunan ülkeler aydan aya değişebilir." },
  { id: "reel-kur-10-yil-sapma", baslik: "Reel efektif kurun 10 yıllık ortalamasından sapması", birim: "yuzde",
    ids: ["bis-reel-efektif-kur-tr"], formul: "100 × (ayın reel efektif kur endeksi ÷ önceki 120 ayın ortalaması − 1).",
    yontem: "Hesapta cari ay ortalamaya girmez. Geçmiş 120 takvim ayının tümü mevcut olmalıdır. Sonuç, tarihsel referansa göre sapmayı ölçer. Kurun denge değerini tahmin etmez." },
  { id: "tasarruf-yatirim-farki", baslik: "Yurt içi tasarruf ile yatırım arasındaki fark", birim: "yuzde-puan",
    ids: ["wb-ny-gds-totl-zs-tur", "wb-ne-gdi-ftot-zs-tur"], formul: "Brüt yurt içi tasarrufun GSYH payı − brüt sabit sermaye oluşumunun GSYH payı.",
    yontem: "İki Dünya Bankası serisi takvim yılına göre eşleştirilir. Yurt içi tasarruf, millî tasarruftan farklıdır. Sabit sermaye oluşumu stok değişimini kapsamaz. Bu yüzden hesap cari dengeyle birebir örtüşmez." },
] as const;

export function ekHesaplar(ss: Seri[] = seriler()) {
  const katalog = new Map(ss.map((s) => [s.id, s]));
  return HESAPLAR.flatMap((h) => {
    const girdiler = h.ids.map((id) => katalog.get(id)).filter((s): s is Seri => Boolean(s?.izin.gosterim));
    if (girdiler.length !== h.ids.length) return [];
    const [a, b] = girdiler;
    const n = noktalar(a);
    const d = (() => {
      if (h.id === "reel-kur-10-yil-sapma") return ortalamadanSapma(n, 120);
      if (h.id === "tasarruf-yatirim-farki") return ayniDonemFarki(n, noktalar(b));
      const e = emsal(a.id);
      return e ? ayniDonemFarki(n, medyanSerisi(n, emsalNoktalari(e)).map((p) => ({ donem: p.donem, v: p.medyan }))) : [];
    })();
    if (d.length < 2) return [];
    const seri: Seri = {
      ...a, id: h.id, baslik: h.baslik, birim: h.birim, carpan: 1,
      kaynak_kod: girdiler.map((s) => s.kaynak_kod).join(", "),
      kaynak_adi: null, kaynak_guncelleme: null, kaynak_not: null,
      cekildi: girdiler.map((s) => s.cekildi).sort().at(-1)!,
      izin: { gosterim: true, indirme: false, api: false },
      gozlemler: d.map((p) => ({ donem: p.donem, deger: p.v.toFixed(6) })),
    };
    return [{ ...h, seri, girdiler }];
  });
}

export interface ReelPaket { faiz: Seri; enf: Seri; r: Nokta[]; seri: Seri; emsal: Record<string, Nokta[]> | null }

export function reelPaket(): ReelPaket | null {
  const ss = seriler();
  const faiz = ss.find((s) => s.id === "bis-politika-faizi-tr"), enf = ss.find((s) => s.id === "bis-tufe-yillik-tr");
  if (!faiz || !enf) return null;
  const r = reelFaiz(noktalar(faiz), noktalar(enf));
  if (r.length < 2) return null;
  const ef = emsal(faiz.id), ee = emsal(enf.id);
  let em: Record<string, Nokta[]> | null = null;
  if (ef && ee) {
    const a = emsalNoktalari(ef), b = emsalNoktalari(ee);
    em = Object.fromEntries(Object.keys(a).filter((k) => b[k]).map((k) => [k, reelFaiz(a[k], b[k])]).filter(([, d]) => (d as Nokta[]).length));
  }
  const seri: Seri = {
    id: REEL_ID, baslik: "Reel politika faizi (gerçekleşen enflasyonla, ex post)", ulke: "TUR", siklik: "aylik", birim: "yuzde", carpan: 1, tema: "para-politikasi",
    kaynak: faiz.kaynak, kaynak_kod: `${faiz.kaynak_kod} ve ${enf.kaynak_kod}`, kaynak_adi: null, kaynak_not: null,
    kaynak_guncelleme: null, cekildi: faiz.cekildi > enf.cekildi ? faiz.cekildi : enf.cekildi,
    izin: { gosterim: true, indirme: false, api: false },
    gozlemler: r.map((p) => ({ donem: p.donem, deger: p.v.toFixed(6) })),
  };
  return { faiz, enf, r, seri, emsal: em };
}

/** Sondaki aynı işaretli dönem sayısı (reel faiz kaç aydır pozitif/negatif). */
export function isaretSuresi(d: Nokta[]): { isaret: number; ay: number; bas: string } {
  const s = Math.sign(d.at(-1)!.v);
  let i = d.length - 1;
  while (i > 0 && Math.sign(d[i - 1].v) === s) i--;
  return { isaret: s, ay: d.length - i, bas: d[i].donem };
}

// "Türkiye nerede": emsali olan her gösterge (ve reel faiz hesabı) için sıralama satırı.
const SIRA = ["bis-politika-faizi-tr", "bis-tufe-yillik-tr", "eurostat-hicp-yillik-tr", "wb-fp-cpi-totl-zg-tur",
  "wb-ny-gdp-mktp-kd-zg-tur", "wb-ny-gdp-pcap-cd-tur", "wb-ny-gdp-pcap-pp-kd-tur", "wb-ne-gdi-ftot-zs-tur", "wb-ny-gds-totl-zs-tur",
  "eurostat-asgari-ucret-pps-tr", "ilo-emek-payi-tr", "eurostat-issizlik-aylik-tr", "ilo-issizlik-tr", "wb-sl-uem-totl-zs-tur",
  "ilo-isgucune-katilim-tr", "ilo-kadin-isgucune-katilim-tr", "ilo-neet-tr", "ilo-kayitdisi-istihdam-tr",
  "wb-bn-cab-xoka-gd-zs-tur", "wb-ne-exp-gnfs-zs-tur", "wb-ne-imp-gnfs-zs-tur", "wb-bx-klt-dinv-wd-gd-zs-tur",
  "bis-ozel-kredi-gsyh-tr", "bis-borc-servis-orani-tr", "wb-si-pov-gini-tur", "wb-sp-dyn-le00-in-tur"];
export interface Satir { baslik: string; href: string; sira: Sira; yaz: (v: number) => string; kaynak: string; atif: string; trSon: string; trSonDeger: number }
export function emsalSatirlari(): Satir[] {
  const satirlar: Satir[] = [];
  const reel = reelPaket();
  if (reel?.emsal) {
    const s = sirala(reel.r, reel.emsal);
    if (s) satirlar.push({ baslik: "Reel politika faizi (hesap)", href: "/hesap/reel-politika-faizi", sira: s, yaz: (v) => deger(reel.seri, v), kaynak: "BIS verisiyle", atif: grafikKaynagi(reel.seri), trSon: reel.r.at(-1)!.donem, trSonDeger: reel.r.at(-1)!.v });
  }
  for (const s of [...seriler()].sort((a, b) => (SIRA.indexOf(a.id) + 1 || 99) - (SIRA.indexOf(b.id) + 1 || 99))) {
    const e = emsal(s.id);
    if (!e) continue;
    const n = noktalar(s), sr = sirala(n, emsalNoktalari(e));
    if (sr) satirlar.push({ baslik: s.baslik, href: `/gosterge/${s.id}`, sira: sr, yaz: (v) => deger(s, v, true), kaynak: s.kaynak.kurum, atif: grafikKaynagi(s), trSon: n.at(-1)!.donem, trSonDeger: n.at(-1)!.v });
  }
  return satirlar;
}
