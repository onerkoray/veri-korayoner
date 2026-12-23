import { seriler, TEMA, TEMA_SIRA, type Seri } from "./veri";

const BAGLAM: Record<string, string> = {
  buyume: "Reel büyüme üretim hacmindeki değişimi, cari dolar cinsinden GSYH ise fiyatların ve kurun da etkilediği büyüklüğü ölçer. Yatırım ve tasarruf oranları aynı dönemin gelir yapısıyla birlikte okunabilir.",
  enflasyon: "TÜFE, HICP ve GSYH deflatörü farklı kapsamları ölçer. Ülke kıyaslamasında aynı veri setini ve aynı dönemi kullanın.",
  isgucu: "İşsizlik, istihdam, işgücüne katılım ve eğitimde ya da istihdamda olmayan gençlerin oranı farklı nüfusları tanımlar. Karşılaştırma yaparken yaş aralığına, kaynağa ve mevsimsel düzeltmeye bakın.",
  "doviz-rezerv": "Reel efektif kur bir endekstir. Rezervler ve ithalat karşılama süresi dış tamponu farklı birimlerle ölçer.",
  "para-politikasi": "Nominal politika faizi ile gerçekleşen yıllık enflasyon farklı kavramlardır. Reel faiz hesabı ikisini ortak dönemde birleştirir.",
  "kamu-maliyesi": "Vergi, harcama ve borç oranlarının hangi kamu kesimini kapsadığı önemlidir. Merkezi yönetim ile genel yönetim doğrudan karşılaştırılmaz.",
  bankacilik: "Kredi stoku, borç servisi ve kredi açığı farklı ölçülerdir. Borç servisi geri ödeme yükünü, kredi açığı ise oranın tahmin edilen eğiliminden sapmasını izler.",
  konut: "Reel konut fiyat endeksi, tüketici fiyatlarıyla düzeltilmiş fiyat hareketini gösterir. Endeks seviyesi tek başına bir konutun fiyatını veya erişilebilirliğini vermez.",
  "dis-sektor": "Cari denge ve dış borç sırasıyla akım ve stok ölçüleridir. Birim ve dönem farkları gözetilerek değerlendirilmelidir.",
  "dis-ticaret": "Mal ve hizmet akımlarını incelerken cari değer, hacim ve GSYH payı arasındaki farkı koruyun.",
  toplum: "Nüfus yapısı, bağımlılık, sağlık ve diğer toplumsal göstergelerin kapsamı veri kaynağına ve döneme göre değişir.",
  enerji: "Elektrik üretimindeki kaynak payı, toplam enerji tüketimindeki paydan farklı bir göstergedir.",
};

const ANA = "https://korayoner.dev";
const ILGILI: Record<string, [string, string][]> = {
  "ilo-kayitdisi-istihdam-tr": [["/makaleler/kayit-disi-istihdam-orani/", "Kayıt dışı istihdamda kadın ve erkek oranları nasıl değişti?"]],
  "ilo-isgucune-katilim-tr": [["/makaleler/kayit-disi-istihdam-orani/", "İstihdamda kayıt dışılık nasıl ölçülür?"]],
  "bis-tufe-yillik-tr": [["/enflasyon-hesaplama/", "Enflasyon hesaplama"], ["/makaleler/enflasyon-duserken-fiyatlar-neden-dusmuyor/", "Enflasyon düşerken fiyatlar neden düşmüyor?"]],
  "bis-politika-faizi-tr": [["/makaleler/mevduat-faizi-enflasyon-reel-getiri/", "Mevduat faizi ve enflasyon: reel getiri"]],
  "wb-ny-gds-totl-zs-tur": [["/makaleler/tasarruf-kimde-finansman-kimde/", "Tasarruf kimde, finansman ihtiyacı kimde?"]],
  "wb-gc-dod-totl-gd-zs-tur": [["/makaleler/kesin-hesap-2025-sayistay/", "2025 kesin hesabı: bütçe ve borç sınırı"]],
};

export const ilgiliYazilar = (id: string) => (ILGILI[id] ?? []).map(([yol, ad]) => ({ href: ANA + yol, ad }));
export function temalar(ss: Seri[] = seriler()) {
  return TEMA_SIRA.map((id) => ({ id, ad: TEMA[id], baglam: BAGLAM[id], seriler: ss.filter((s) => s.tema === id) }))
    .filter((t) => t.seriler.length);
}
