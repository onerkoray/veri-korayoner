import type { APIRoute } from "astro";

const nesne = { type: "object", additionalProperties: true };
const metin = { type: "string" };
const seri = { name: "id", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9][a-z0-9-]*$" }, example: "bis-tufe-yillik-tr" };
const siklik = { name: "siklik", in: "path", required: true, schema: { type: "string", enum: ["aylik", "ceyreklik", "yillik"] } };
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
    "/seriler.json": uc("listSeries", "Seri kataloğu ve dosya adresleri"),
    "/kaynaklar.json": uc("listSources", "Veri kurumları ve kullanım koşulları"),
    "/durum.json": uc("getHealth", "Son veri kontrolleri ve gözlem güncelliği"),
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
