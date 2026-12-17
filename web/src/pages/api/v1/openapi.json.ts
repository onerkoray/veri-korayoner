import type { APIRoute } from "astro";

const nesne = { type: "object", additionalProperties: true };
const metin = { type: "string" };
const seri = { name: "id", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9][a-z0-9-]*$" }, example: "bis-tufe-yillik-tr" };
const siklik = { name: "siklik", in: "path", required: true, schema: { type: "string", enum: ["aylik", "ceyreklik", "yillik"] } };
const ondalik = { type: "string", pattern: "^-?[0-9]+(\\.[0-9]+)?(E[+-]?[0-9]+)?$", description: "Kayıpsız ondalık metin" };
const katalog = {
  type: "object", required: ["surum", "uretildi", "seriler"],
  properties: {
    surum: { const: 1 }, uretildi: { type: "string", format: "date-time" },
    seriler: { type: "array", items: { type: "object", required: ["id", "baslik", "tema", "siklik", "birim", "kaynak", "son", "izin", "api", "csv"],
      properties: { id: metin, baslik: metin, tema: metin, siklik: metin, birim: metin, kaynak: metin,
        son: { type: ["object", "null"], properties: { donem: metin, deger: { anyOf: [ondalik, { type: "null" }] } } },
        api: metin, csv: { type: ["string", "null"] } } } },
  },
};
const karsilastirma = {
  type: "object", required: ["surum", "yontem", "kural", "sutunlar", "seriler"],
  properties: {
    surum: { const: 1 }, yontem: metin,
    kural: { type: "object", properties: { kapsama_orani: ondalik, en_az_emsal: { type: "integer" }, toplamlar: { type: "array", items: metin }, guncellik_yili: { type: "integer" }, sira: { const: "yuksekten_dusuge" } } },
    sutunlar: { const: ["donem", "tr", "medyan", "en_dusuk", "en_yuksek", "sira", "toplam"] },
    seriler: { type: "array", items: { type: "object", required: ["id", "baslik", "siklik", "birim", "emsal", "tr_son", "son", "seyir"],
      properties: {
        id: metin, baslik: metin, tema: metin, siklik: metin, birim: metin, kaynak: metin, kaynak_kod: metin, lisans: { type: ["string", "null"] },
        emsal: { type: "array", items: { type: "string", pattern: "^[A-Z]{3}$" } },
        tr_son: { type: "object", properties: { donem: metin, deger: ondalik } },
        son: { type: ["object", "null"], properties: {
          donem: metin, tr: ondalik, medyan: ondalik, en_dusuk: ondalik, en_yuksek: ondalik,
          sira: { type: "integer", minimum: 1, description: "1 en yüksek değer" }, toplam: { type: "integer" },
          ulkeler: { type: "array", items: { type: "object", properties: { kod: metin, deger: ondalik } } },
          eksik: { type: "array", items: metin }, toplamlar: { type: "object", additionalProperties: ondalik }, tarihsel: { type: "boolean" } } },
        seyir: { type: "array", items: { type: "array", prefixItems: [metin, ondalik, ondalik, ondalik, ondalik, { type: "integer" }, { type: "integer" }], minItems: 7, maxItems: 7 } },
      } } },
  },
};
function uc(operationId: string, summary: string, tur = "application/json", schema: Record<string, unknown> = nesne, parametre?: typeof seri | typeof siklik) {
  return {
    get: {
      operationId, summary,
      ...(parametre ? { parameters: [parametre] } : {}),
      responses: {
        "200": { description: summary, content: { [tur]: { schema } } },
        ...(parametre ? { "404": { description: "İstenen seri veya dosya yayımlanmıyor." } } : {}),
      },
    },
  };
}

export const GET: APIRoute = ({ site }) => Response.json({
  openapi: "3.1.0",
  info: {
    title: "Türkiye Verisi API",
    version: "1.0.0",
    description: "Türkiye göstergelerinin sürümlü, salt okunur veri arayüzü. Her seri kendi kurumunun yeniden kullanım koşullarına tabidir. Nicel JSON değerleri ondalık metin olarak saklanır.",
  },
  servers: [{ url: new URL("/api/v1", site).href }],
  externalDocs: { url: new URL("/api", site).href, description: "Örnekler, atıf ve kullanım koşulları" },
  paths: {
    "/manifest.json": uc("getManifest", "Yayın kimliği, dosya boyutları ve SHA-256 özetleri"),
    "/seriler.json": uc("listSeries", "Seri kataloğu ve dosya adresleri", "application/json", katalog),
    "/kaynaklar.json": uc("listSources", "Veri kurumları ve kullanım koşulları"),
    "/durum.json": uc("getHealth", "Son veri kontrolleri ve gözlem güncelliği"),
    "/karsilastirma.json": uc("getPeerComparison", "Türkiye ve emsaller: sıra, emsal medyanı ve aralık, dönem dönem", "application/json", karsilastirma),
    "/degisiklikler.json": uc("listChanges", "Gözlem güncellemeleri ve revizyonlar"),
    "/sema/seri.json": uc("getSeriesSchema", "Seri JSON şeması", "application/json"),
    "/seri/{id}.json": uc("getSeriesJson", "Tek seri ve gözlemleri", "application/json", { $ref: new URL("/api/v1/sema/seri.json", site).href }, seri),
    "/seri/{id}.csv": uc("getSeriesCsv", "Tek serinin UTF-8 CSV dosyası", "text/csv", metin, seri),
    "/emsal/{id}.json": uc("getPeers", "Aynı tanımla yayımlanan emsal ülke serileri", "application/json", nesne, seri),
    "/panel/{siklik}.json": uc("getPanelJson", "Seçili sıklıkta geniş panel ve kapsam işaretleri", "application/json", nesne, siklik),
    "/panel/{siklik}.csv": uc("getPanelCsv", "Seçili sıklıkta geniş panel CSV", "text/csv", metin, siklik),
    "/gozlemler.parquet": uc("getParquet", "İndirmeye açık gözlemlerin uzun biçimli Parquet dosyası", "application/octet-stream", { type: "string", format: "binary" }),
    "/gozlemler.parquet.sha256": uc("getParquetChecksum", "Parquet dosyasının SHA-256 özeti", "text/plain", metin),
  },
});
