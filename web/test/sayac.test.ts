// Sayfa sayacı (../../middleware.ts): yalnız bilinen sayfaların gerçek
// açılışlarını sayar ve veritabanına yalnız sayfa yolunu gönderir.
import assert from "node:assert/strict";
import test from "node:test";

test("sayfa sayacı", async (t) => {
  process.env.KV_REST_API_URL = "https://ornek.upstash.io";
  process.env.KV_REST_API_TOKEN = "anahtar";
  const cagrilar: unknown[][] = [];
  const asilFetch = globalThis.fetch;
  globalThis.fetch = (async (_adres: string, secenek: RequestInit) => {
    cagrilar.push(JSON.parse(String(secenek.body)));
    return new Response(JSON.stringify({ result: ["/gezgin", "4"] }));
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = asilFetch;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  });
  const { default: sayac } = await import("../../middleware.ts");
  const baglam = { waitUntil() {} };
  const ac = (yol: string, basliklar: Record<string, string> = { "sec-fetch-dest": "document" }, yontem = "GET") => {
    const once = cagrilar.length;
    sayac(new Request(`https://veri.korayoner.dev${yol}`, { method: yontem, headers: basliklar }), baglam);
    return cagrilar.length > once ? cagrilar.at(-1) : null;
  };

  assert.deepEqual(ac("/gezgin"), ["HINCRBY", "views:veri.korayoner.dev", "/gezgin", 1]);
  assert.deepEqual(ac("/gezgin/"), ["HINCRBY", "views:veri.korayoner.dev", "/gezgin", 1]);
  assert.deepEqual(ac("/gosterge/tufe-yillik"), ["HINCRBY", "views:veri.korayoner.dev", "/gosterge/tufe-yillik", 1]);
  for (const yol of ["/gosterge/X", "/gosterge/a/b", "/embed/tufe", "/api/v1/seriler", "/yok", `/gosterge/${"a".repeat(61)}`]) {
    assert.equal(ac(yol), null, yol);
  }
  assert.equal(ac("/", {}), null, "sec-fetch-dest yok");
  assert.equal(ac("/", { "sec-fetch-dest": "document", "sec-purpose": "prefetch" }), null);
  assert.equal(ac("/", undefined, "HEAD"), null);

  const yanit = await sayac(new Request("https://veri.korayoner.dev/sayac"), baglam);
  assert.deepEqual((await yanit!.json()).sayfa_acilislari, { "/gezgin": 4 });
  assert.equal(yanit!.headers.get("cache-control"), "no-store");
});
