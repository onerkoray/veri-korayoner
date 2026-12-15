// Sayfa sayacı. Her sayfa için tek bir sayı tutar, başka hiçbir şey: IP adresi,
// çerez, tarayıcı kimliği, kullanıcı aracısı, yönlendiren adres ya da konum
// okunup saklanmaz veya kaydedilmez. Sayılar Vercel üzerinden bağlı Upstash
// Redis veritabanına (KV_REST_API_URL, KV_REST_API_TOKEN) tek bir karma olarak
// yazılır: views:veri.korayoner.dev -> { <yol>: <sayı> }. Toplamlar GET
// /sayac adresinde açıktır. Değişkenler yoksa (yerel derleme, önizleme) hiçbir
// şey sayılmaz.

const SAYFALAR = new Set([
  "/", "/en", "/gezgin", "/karsilastir", "/kaynaklar", "/temalar", "/yontem", "/api", "/koray-oner",
]);
// Gösterge, tema ve hesap sayfaları kayıttaki kimlikle açılır; kimlik biçimi
// sınırlı tutulur ki uydurma adresler sayaç anahtarı açamasın.
const ALT = /^\/(gosterge|tema|hesap)\/[a-z0-9-]{1,60}$/;

export const config = {
  matcher: ["/", "/en", "/gezgin", "/karsilastir", "/kaynaklar", "/temalar", "/yontem", "/api", "/koray-oner",
    "/gosterge/:id", "/tema/:id", "/hesap/:id", "/sayac"],
};

const KEY = "views:veri.korayoner.dev";

const redis = (command) =>
  fetch(process.env.KV_REST_API_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(command),
  });

export default function middleware(request, context) {
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) return;
  const url = new URL(request.url);
  const yol = url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : url.pathname;
  if (yol === "/sayac") return toplamlar();
  // Yalnız gerçek sayfa açılışları: tarayıcı gezintisi; ön yükleme, botların
  // düz isteği ya da HEAD sayılmaz.
  if (request.method !== "GET") return;
  if (request.headers.get("sec-fetch-dest") !== "document") return;
  if (/prefetch|prerender/i.test(`${request.headers.get("sec-purpose") || ""} ${request.headers.get("purpose") || ""}`)) return;
  if (!SAYFALAR.has(yol) && !ALT.test(yol)) return;
  context?.waitUntil?.(redis(["HINCRBY", KEY, yol, 1]).catch(() => {}));
}

async function toplamlar() {
  const sayilar = {};
  try {
    const { result } = await (await redis(["HGETALL", KEY])).json();
    for (let i = 0; i + 1 < (result || []).length; i += 2) sayilar[result[i]] = Number(result[i + 1]);
  } catch {
    return Response.json({ hata: "Sayılar şu an okunamıyor" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
  return Response.json({ sayfa_acilislari: sayilar, not: "Sayfa başına açılış sayısı. Kişisel veri saklanmaz." },
    { headers: { "cache-control": "no-store" } });
}
