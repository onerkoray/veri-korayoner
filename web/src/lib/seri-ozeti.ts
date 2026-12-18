import { type Seri, degerTuru, deger, son, siklikAdi } from "./veri";
import { donemAdi } from "./okuma.ts";

// Katalog ve gösterge sayfası aynı veri kümesini aynı kimlikle tanımlar.
export function seriOzeti(s: Seri, kanonik: string) {
  const sn = son(s);
  const model = degerTuru(s);
  const sonBilgi = sn ? `${donemAdi(sn.donem)}: ${deger(s, sn.deger)}${model ? ` (${model.toLocaleLowerCase("tr")})` : ""}. ` : "";
  const aciklama = `${s.baslik}. ${sonBilgi}${s.kaynak.kurum} kaynaklı ${siklikAdi(s.siklik).toLocaleLowerCase("tr")} seri. Grafik ve tablo${s.izin.indirme ? ", CSV" : ""}${s.izin.api ? ", JSON" : ""}.`;
  return {
    "@type": "Dataset", "@id": `${kanonik}#veri`, url: kanonik,
    name: `${s.baslik} — Türkiye`, description: aciklama,
    creator: { "@type": "Organization", name: s.kaynak.kurum, url: s.kaynak.adres },
    license: s.kaynak.lisans_kanit,
  };
}
