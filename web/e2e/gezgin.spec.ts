// Veri gezgini uçtan uca: varsayılan görünüm, boş aralık, sıklık uygunluğu, başarısız
// istek ve yeniden deneme, klavye, grafik etkileşimi. Konsolda hata olmamalı.
import { test, expect, type Page } from "@playwright/test";

const GINI = "wb-si-pov-gini-tur", TUFE = "bis-tufe-yillik-tr";
function hataTopla(page: Page) {
  const hata: string[] = [];
  page.on("pageerror", (e) => hata.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") hata.push(m.text()); });
  return hata;
}

test("varsayılan görünüm üç grafik çizer", async ({ page }) => {
  const hata = hataTopla(page);
  await page.goto("/gezgin");
  await expect(page.locator(".g-tuval svg")).toHaveCount(3);
  await expect(page.locator("#g-durum")).toContainText("3 gösterge çiziliyor");
  expect(hata).toEqual([]);
});

test("boş aralık: anlamlı mesaj, geçersiz tarih yok, kapsama ayarlanır", async ({ page }) => {
  const hata = hataTopla(page);
  await page.goto(`/gezgin#g=${GINI}&s=yillik&d=ort&b=1961&e=1965&v=grafik`);
  const bos = page.locator(".g-bos");
  await expect(bos).toContainText("1961–1965 aralığında yıllık gözlem yok");
  await expect(bos).toContainText("1987–2023");
  await expect(page.locator(".g-tuval svg")).toHaveCount(0);
  for (const v of ["isi", "tablo"]) {
    await page.locator(`input[name="v"][value="${v}"]`).check({ force: true });
    await expect(bos).toBeVisible();
  }
  await bos.getByRole("button", { name: /Aralığı 1987–2023 yap/ }).click();
  await expect(page).toHaveURL(/b=1987&e=2023/);
  await expect(page.locator(".g-tablo")).toBeVisible();
  expect(hata).toEqual([]);
});

test("sıklık uygunluğu: yıllık seri aylık görünümde ortak sıklığa geçilir", async ({ page }) => {
  await page.goto(`/gezgin#g=${GINI},${TUFE}&s=aylik&d=ort&b=2010&e=2026&v=grafik`);
  await expect(page.locator(".g-tuval svg")).toHaveCount(1);
  const dugme = page.getByRole("button", { name: "Hepsini yıllık görünümde göster" });
  await dugme.click();
  await expect(page).toHaveURL(/s=yillik/);
  await expect(page.locator(".g-tuval svg")).toHaveCount(2);
});

test("başarısız istek önbellekte kalmaz; yeniden dene çalışır", async ({ page }) => {
  let ilk = true;
  await page.route("**/api/v1/panel/aylik.json", (r) => { if (ilk) { ilk = false; return r.fulfill({ status: 503, body: "" }); } return r.continue(); });
  await page.goto("/gezgin");
  await expect(page.locator("#g-durum")).toContainText("yüklenemedi (HTTP 503)");
  await page.getByRole("button", { name: "Yeniden dene" }).click();
  await expect(page.locator(".g-tuval svg")).toHaveCount(3);
});

test("klavye: arama, seçim ve görünüm değişimi", async ({ page }) => {
  await page.goto("/gezgin");
  await page.locator("#g-liste").evaluate((d: HTMLDetailsElement) => (d.open = true));
  await page.locator("#g-ara").fill("gini");
  await expect(page.locator("#g-ara-sonuc")).toContainText("1 gösterge eşleşti");
  await expect(page.locator(".g-sec:visible")).toHaveCount(1);
  await page.locator(`input[value="${GINI}"]`).focus();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(new RegExp(GINI));
  await page.locator('input[name="v"][value="tablo"]').focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".g-tablo")).toBeVisible();
  await page.locator("#g-ara").fill("bulunmayan-sozcuk");
  await expect(page.locator("#g-ara-sonuc")).toContainText("Eşleşen gösterge yok");
});

test("grafik üzerinde gezinme ipucu gösterir", async ({ page, isMobile }) => {
  test.skip(isMobile, "dokunmatikte üzerine gelme yok");
  await page.goto(`/gezgin#g=${TUFE}&s=yillik&d=ort&b=2000&e=2025&v=grafik`);
  const svg = page.locator(".g-tuval svg").first();
  await expect(svg).toBeVisible();
  await svg.scrollIntoViewIfNeeded();
  const k = (await svg.boundingBox())!;
  await page.mouse.move(k.x + k.width * 0.3, k.y + k.height / 2);
  await page.mouse.move(k.x + k.width * 0.6, k.y + k.height / 2, { steps: 8 });
  await expect(page.locator(".g-tuval svg g.g-ipucu").first()).toContainText(/20\d\d/);
  // axe: role'süz <g>'de aria-label olmaz; imleçle yeniden çizilen ipucu katmanı da etiketsiz kalmalı.
  await expect(page.locator(".g-tuval g[aria-label]")).toHaveCount(0);
});

test("seçili seri filtresi ve boş seçim bağlantıda korunur", async ({ page }) => {
  await page.goto(`/gezgin#g=${TUFE}&s=yillik&b=2020`);
  const liste = page.locator("#g-liste");
  const secili = page.getByRole("button", { name: "Yalnız seçili" });
  await secili.click();
  await expect(secili).toHaveAttribute("aria-pressed", "true");
  await expect(liste.locator(".g-sec:visible")).toHaveCount(1);
  await page.getByRole("button", { name: "Filtreleri temizle" }).click();
  await expect(page.getByRole("searchbox", { name: "Gösterge ara" })).toBeFocused();
  await expect(secili).toHaveAttribute("aria-pressed", "false");
  await expect(liste.locator(`input[value="${TUFE}"]`)).toBeChecked();
  await page.getByRole("button", { name: /seçimini kaldır/ }).press("Enter");
  await expect(page).toHaveURL(/#g=none&s=yillik&b=2020$/);
  await expect(page.getByRole("searchbox", { name: "Gösterge ara" })).toBeFocused();
  await page.reload();
  await expect(page.locator("#g-durum")).toContainText("Gösterge seçin.");
  await expect(page.locator('input[name="g"]:checked')).toHaveCount(0);
});

const grafikHazir: Record<string, string> = { "/": ".ana-tuval svg", "/gezgin": ".g-tuval svg", "/karsilastir": ".k-tuval svg" };
for (const yol of ["/", "/gezgin", "/karsilastir", `/gosterge/${GINI}`, "/hesap/reel-politika-faizi", "/api", "/kaynaklar"]) {
  test(`yatay taşma yok: ${yol}`, async ({ page }) => {
    await page.goto(yol);
    await expect(page.locator(grafikHazir[yol] ?? "main h1").first()).toBeVisible();
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw + 1);
  });
}

test.describe("Panorama", () => {
  test("KPI kartları ve ana grafik: aralık, seri aç/kapa, boş seçim", async ({ page }) => {
    const hata = hataTopla(page);
    await page.goto("/");
    await expect(page.locator(".kpi")).toHaveCount(6);
    const tuval = page.locator(".ana-tuval svg");
    await expect(tuval).toHaveCount(1);
    await expect(page.locator(".ana-durum")).toContainText("120 ay");
    await expect(page.locator(".ana-tuval g[aria-label]")).toHaveCount(0);   // axe: role'süz <g>'de aria-label olmaz
    await page.getByRole("button", { name: "1 yıl" }).click();
    await expect(page.locator(".ana-durum")).toContainText("12 ay");
    await expect(page).toHaveURL(/aralik=1/);
    for (const s of ["faiz", "enf", "reel"]) await page.locator(`.ana-seri button[data-seri="${s}"]`).click();
    await expect(page.locator(".ana-durum")).toContainText("en az bir seri");
    await expect(tuval).toHaveCount(0);
    await page.locator('.ana-seri button[data-seri="enf"]').click();
    await expect(page.locator(".ana-seri button[data-seri=\"enf\"]")).toHaveAttribute("aria-pressed", "true");
    await expect(tuval).toHaveCount(1);
    await page.reload();                                           // durum adresten geri kurulur
    await expect(page.locator('.ana-seri button[data-seri="faiz"]')).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator('.ana-seri button[data-seri="enf"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "1 yıl" })).toHaveAttribute("aria-pressed", "true");
    // TÜFE'nin son ayı yeni kaynak verisiyle değişir. Seçim yeniden kurulduğunda
    // grafiğin yalnız TÜFE'yi gösterdiğini ve aralığın 12 ayı aşmadığını sına.
    await expect(tuval).toHaveAttribute("aria-label", /Yıllık TÜFE son:/);
    await expect(tuval).not.toHaveAttribute("aria-label", /Politika faizi son:|Reel faiz \(ex post\) son:/);
    await expect(page.locator(".ana-durum")).toContainText(/· (?:[1-9]|1[0-2]) ay$/);
    expect(hata).toEqual([]);
  });

  test("aylık inceleme klavyeyle ilerler ve gizlenen seriyi okumadan çıkarır", async ({ page }) => {
    await page.goto("/#aralik=1");
    await expect(page.locator(".ana-tuval svg")).toBeVisible();
    await page.getByText("Aylık değerleri incele", { exact: true }).click();
    const ay = page.getByRole("slider", { name: "Grafikte incelenen dönem" });
    const ilkDonem = await ay.getAttribute("aria-valuetext");
    await ay.press("ArrowLeft");
    await expect(ay).not.toHaveAttribute("aria-valuetext", ilkDonem!);
    await expect(page.locator("#ana-ay-degerleri div")).toHaveCount(4);
    await page.getByRole("button", { name: "Yıllık TÜFE", exact: true }).click();
    await expect(page.locator("#ana-ay-degerleri div")).toHaveCount(3);
    await expect(page.locator("#ana-ay-degerleri")).not.toContainText("Yıllık TÜFE");
  });

  test("son açıklanan veriler kurum filtresini tüm göstergelere uygular ve sayfalar", async ({ page }) => {
    await page.goto("/");
    const satirlar = page.locator(".veri-akis-tablosu tbody tr:not([hidden])");
    await expect(satirlar).toHaveCount(10);
    await page.getByRole("button", { name: "Sonraki", exact: true }).click();
    await expect(page.locator(".akis-sayfa [role=status]")).toContainText("11–20");
    await page.getByLabel("Kurum", { exact: true }).selectOption({ label: "ILO" });
    await expect(satirlar.first()).toBeVisible();
    await expect(satirlar.locator(".kaynak-h").filter({ hasNotText: "ILO" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Önceki", exact: true })).toBeDisabled();
  });
});

test("hazır gösterge ve emsal grupları seçimi bağlantıya taşır", async ({ page }) => {
  await page.goto("/gezgin");
  const isgucu = page.getByRole("button", { name: /İşgücü ve gençler/ });
  await isgucu.click();
  await expect(page).toHaveURL(/ilo-issizlik-tr.*s=yillik/);
  await expect(isgucu).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(isgucu).toHaveAttribute("aria-pressed", "true");

  await page.goto("/karsilastir");
  const latin = page.getByRole("button", { name: "Latin Amerika", exact: true });
  await latin.click();
  await expect(latin).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/#x=/);
  await expect(page.locator('.k-ulkeler input[value="BRA"]')).toBeChecked();
  await expect(page.locator('.k-ulkeler input[value="POL"]')).not.toBeChecked();
  await expect(page.locator(".k-metrikler dd")).toHaveCount(3);
});

test("revizyon pilotu arşiv değerlerini ondalık basamaklarıyla ve Git kanıtıyla gösterir", async ({ page }) => {
  // route(), Cookie başlığı ağ katmanına eklenmeden çalışabilir.
  await page.addInitScript(() => {
    const al = window.fetch.bind(window);
    window.fetch = (girdi, secenekler) => {
      const istek = new Request(girdi, secenekler);
      const yol = new URL(istek.url).pathname;
      if ((yol === "/api/revizyon" || yol.startsWith("/api/v1/panel/")) && istek.credentials !== "same-origin") {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return al(istek);
    };
  });
  const sorgular: URL[] = [];
  await page.route("**/api/revizyon?*", async (r) => {
    sorgular.push(new URL(r.request().url()));
    await r.fulfill({ json: {
      seri: { id: TUFE, ad: "Yıllık enflasyon", birim: "yuzde", kaynak: "BIS", kaynak_kodu: "TÜFE", lisans: "BIS" },
      gozlemler: [{
        donem: "2026-09", ilk: "29.7247590110", son: "29.7247590220", fark: "0.0000000110",
        ilk_kayit: "2026-11-17", son_kayit: "2026-11-26", ilk_commit: "a".repeat(40),
        son_commit: "b".repeat(40), ilk_yeni_donem: false, revizyon_sayisi: 1,
      }],
    } });
  });
  await page.goto("/gezgin");
  await expect(page.locator(".g-tuval svg").first()).toBeVisible();
  expect(sorgular).toHaveLength(0);
  await page.getByText("İlk ve son değer karşılaştırması", { exact: true }).click();
  const tablo = page.getByRole("region", { name: "İlk ve son değerler tablosu" });
  await expect(tablo).toContainText("29,7247590110");
  await expect(tablo).toContainText("0,0000000110");
  await expect(tablo).toContainText("İlk arşiv kaydı");
  await expect(tablo.getByRole("link").last()).toHaveAttribute("href", new RegExp("commit/b{40}$"));
  const grafik = page.locator(".rev-tuval svg");
  await expect(grafik).toHaveAttribute("aria-label", /arasındaki fark/);
  await page.getByRole("button", { name: "İlk ve son değer", exact: true }).click();
  await expect(grafik).toHaveAttribute("aria-label", /ilk ve son arşiv değerleri/);
  expect(sorgular[0].searchParams.get("yalniz_revizyon")).toBe("true");
  await page.getByRole("checkbox", { name: "Yalnız revizyonlu dönemler" }).uncheck();
  await page.getByRole("button", { name: "Değerleri karşılaştır" }).click();
  await expect.poll(() => sorgular.length).toBe(2);
  expect(sorgular[1].searchParams.has("yalniz_revizyon")).toBe(false);
});

test.describe("Gezgin 2", () => {
  const NUF = "wb-sp-pop-totl-tur", GSYH = "wb-ny-gdp-mktp-cd-tur";
  test("geri/ileri tuşları görünümler arasında gezer", async ({ page }) => {
    await page.goto(`/gezgin#g=${TUFE}&s=aylik&d=ort&b=2010&e=2026&v=grafik&o=deger`);
    await expect(page.locator(".g-tuval svg")).toHaveCount(1);
    await page.locator('input[name="v"][value="tablo"]').check({ force: true });
    await expect(page.locator(".g-tablo")).toBeVisible();
    await page.locator('input[name="s"][value="yillik"]').check({ force: true });
    await expect(page).toHaveURL(/s=yillik/);
    await page.goBack();
    await expect(page).toHaveURL(/gezgin#g=bis-tufe-yillik-tr&v=tablo$/);   // varsayılanlar (aylık, ortalama…) adrese yazılmaz
    await expect(page.locator('input[name="s"][value="aylik"]')).toBeChecked();
    await page.goBack();
    await expect(page.locator(".g-tuval svg")).toHaveCount(1);
    await page.goForward();
    await expect(page.locator(".g-tablo")).toBeVisible();
  });

  test("baz = 100: düzeyler tek eksende, oran serisi için yol gösterilir", async ({ page }) => {
    const hata = hataTopla(page);
    await page.goto(`/gezgin#g=${NUF},${GSYH},${TUFE}&s=yillik&d=ort&b=2000&e=2025&v=grafik&o=endeks`);
    await expect(page.locator(".g-ortak-bas")).toContainText("2000 = 100");
    await expect(page.locator(".g-tuval .grafik-uc-etiketleri text")).toHaveCount(2);
    await expect(page.locator(".g-bos").first()).toContainText("uygun değil");
    await page.locator('input[name="v"][value="tablo"]').check({ force: true });
    await expect(page.locator(".g-tablo tbody tr").last()).toContainText("100,0");   // dönem azalan: son satır baz yılı
    expect(hata).toEqual([]);
  });

  test("fark ölçeği ve tablo sıralaması", async ({ page }) => {
    await page.goto(`/gezgin#g=${TUFE}&s=yillik&d=ort&b=2015&e=2025&v=tablo&o=fark`);
    await expect(page.locator(".g-tablo thead")).toContainText("fark, puan (baz 2015)");
    const sutun = page.locator(".g-tablo thead th").nth(1);
    await sutun.getByRole("button").click();
    await expect(sutun).toHaveAttribute("aria-sort", "descending");
    const ilk = await page.locator(".g-tablo tbody tr").first().locator("th").textContent();
    expect(ilk).toBe("2022");                                       // en yüksek enflasyon yılı
    await page.locator(".g-tablo thead th").nth(1).getByRole("button").click();
    await expect(page.locator(".g-tablo thead th").nth(1)).toHaveAttribute("aria-sort", "ascending");
  });

  test("kurum ve sıklık süzgeci listeyi daraltır", async ({ page }) => {
    await page.goto("/gezgin");
    await page.locator("#g-liste").evaluate((d: HTMLDetailsElement) => (d.open = true));
    await page.locator("#g-kurum").selectOption("ILO");
    await expect(page.locator(".g-sec:visible")).toHaveCount(6);
    await page.locator("#g-ssuz").selectOption("aylik");
    await expect(page.locator("#g-ara-sonuc")).toContainText("Eşleşen gösterge yok");
    await page.locator("#g-kurum").selectOption("");
    await expect(page.locator(".g-sec:visible").first()).toBeVisible();
    await expect(page).not.toHaveURL(/kurum/);                     // süzgeç adrese yazılmaz
  });
});

test.describe("Karşılaştırma", () => {
  test("varsayılan: sıralama ve zaman grafiği, erişilebilir svg", async ({ page }) => {
    const hata = hataTopla(page);
    await page.goto("/karsilastir");
    await expect(page.locator(".k-tuval svg")).toHaveCount(2);
    await expect(page.locator(".k-cumle")).toContainText(/yüksekten düşüğe \d+ ülke içinde \d+\. sırada/);
    await expect(page.locator(".k-tuval g[aria-label]")).toHaveCount(0);
    await expect(page).toHaveURL(/\/karsilastir$/);                  // varsayılan görünüm: düz adres
    expect(hata).toEqual([]);
  });

  test("gösterge ve dönem değişimi, geri tuşu", async ({ page }) => {
    await page.goto("/karsilastir");
    await expect(page.locator(".k-tuval svg")).toHaveCount(2);
    await page.locator("#k-gosterge").selectOption("eurostat-asgari-ucret-pps-tr");
    await expect(page.locator(".k-cumle")).toContainText("yarıyıl");
    await expect(page.locator('input[name="u"][value="BRA"]')).toBeDisabled();   // Eurostat: yalnız AB üyeleri
    const ikinci = await page.locator("#k-donem option").nth(1).getAttribute("value");
    await page.locator("#k-donem").selectOption(ikinci!);
    await expect(page).toHaveURL(new RegExp(`d=${ikinci}`));
    await page.goBack();
    await expect(page.locator("#k-donem")).not.toHaveValue(ikinci!);
    await page.goBack();
    await expect(page.locator("#k-gosterge")).toHaveValue("wb-ny-gdp-mktp-kd-zg-tur");
  });

  test("ülke çıkarınca dönem kalmazsa anlamlı boş durum", async ({ page }) => {
    await page.goto("/karsilastir#g=eurostat-asgari-ucret-pps-tr&d=&x=POL,HUN,ROU");
    await expect(page.locator(".k-bos")).toContainText("Daha fazla ülke seçin");
    await expect(page.locator(".k-tuval svg")).toHaveCount(0);
    await page.getByRole("button", { name: "Bütün ülkeleri seç" }).click();
    await expect(page.locator(".k-tuval svg")).toHaveCount(2);
  });

  test("eski ortak dönem açıkça seçildiğinde sıralama ve paylaşım çalışır", async ({ page }) => {
    const id = "wb-gc-dod-totl-gd-zs-tur";
    const html = await page.request.get("/karsilastir");
    expect(await html.text()).not.toContain("Emsal verisi alınamadı");
    await page.goto(`/karsilastir#g=${id}`);
    await expect(page.locator("#k-durum")).toContainText("Güncel emsal verisi yetersiz");
    await expect(page.locator(".k-tuval svg")).toHaveCount(0);
    await expect(page.locator("#k-csv")).toBeDisabled();
    const dugme = page.getByRole("button", { name: /tarihsel sıralamasını göster/ });
    const donem = (await dugme.innerText()).match(/^\d{4}/)![0];
    await dugme.click();
    await expect(page.locator("#k-durum")).toContainText("Tarihsel karşılaştırma");
    await expect(page).toHaveURL(new RegExp(`d=${donem}`));
    await expect(page.locator("#k-csv")).toBeEnabled();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Sıralama", exact: true })).toBeVisible();
  });

  test("başarısız istek yeniden denenir", async ({ page }) => {
    let ilk = true;
    await page.route("**/api/v1/emsal/wb-ny-gdp-mktp-kd-zg-tur.json", (r) => { if (ilk) { ilk = false; return r.fulfill({ status: 502, body: "" }); } return r.continue(); });
    await page.goto("/karsilastir");
    await expect(page.locator("#k-durum")).toContainText("HTTP 502");
    await page.getByRole("button", { name: "Yeniden dene" }).click();
    await expect(page.locator(".k-tuval svg")).toHaveCount(2);
  });
});

test.describe("Kaynaklar ve API", () => {
  test("sağlık paneli durum.json'dan; ECB serisiz olarak işaretli", async ({ page }) => {
    await page.goto("/kaynaklar");
    await expect(page.locator(".s-ozet")).toContainText("Yayında seri");
    await expect(page.locator(".saglik tbody tr")).not.toHaveCount(0);
    await expect(page.getByText("İzin var, yayımlanan seri yok").first()).toBeVisible();
  });

  test("API kataloğu yeni Eurostat serisini bulur ve konsolda açar", async ({ page }) => {
    await page.goto("/api");
    await page.getByLabel("Seri veya kod").fill("sts_inpr_m");
    await page.getByLabel("Kurum", { exact: true }).selectOption("Eurostat");
    await page.getByLabel("Sıklık", { exact: true }).first().selectOption("aylik");
    const satir = page.locator("[data-k-seri]:visible");
    await expect(satir).toHaveCount(1);
    await expect(satir.getByRole("link", { name: "CSV", exact: true })).toHaveAttribute("href", "/api/v1/seri/eurostat-sanayi-uretimi-tr.csv");
    await satir.getByRole("button", { name: /Konsolda dene/ }).click();
    await expect(page.locator("#d-adres")).toContainText("/api/v1/seri/eurostat-sanayi-uretimi-tr.json");
    await expect(page.getByRole("heading", { name: "İstek konsolu" })).toBeFocused();
    await page.getByRole("button", { name: "İsteği gönder" }).click();
    await expect(page.locator("#d-durum")).toContainText("HTTP 200");
    await expect(page.locator("#d-yanit")).toContainText("sts_inpr_m");
    await page.getByLabel("Seri veya kod").fill("eşleşmeyen gösterge");
    await expect(page.getByText("Bu filtrelerle eşleşen seri yok.")).toBeVisible();
  });

  test("API kataloğu tema seçimi ve konsol araması bağımsız çalışır", async ({ page }) => {
    await page.goto("/api");
    const seri = page.locator('[data-k-seri="eurostat-sanayi-uretimi-tr"]');
    const tema = (await seri.getAttribute("data-k-tema"))!;
    const satirlar = page.locator("[data-k-seri]:visible");
    const toplam = await satirlar.count();
    await page.getByLabel("Tema", { exact: true }).selectOption(tema);
    await expect(seri).toBeVisible();
    await expect(page.locator(`[data-k-seri]:not([data-k-tema="${tema}"]):visible`)).toHaveCount(0);
    await page.getByRole("button", { name: "Filtreleri temizle" }).click();
    await expect(satirlar).toHaveCount(toplam);
    await expect(page.getByLabel("Seri veya kod")).toBeFocused();
    await page.locator("#d-uc").selectOption("/api/v1/seri/{id}.json");
    const ara = page.getByRole("searchbox", { name: "Konsolda seri ara" });
    await ara.fill("sts_inpr_m");
    await expect(page.locator("#d-id")).toHaveValue("eurostat-sanayi-uretimi-tr");
    await ara.fill("eşleşmeyen-gösterge");
    await expect(page.getByRole("button", { name: "İsteği gönder" })).toBeDisabled();
  });

  test("API konsolu dış yönlendirmeyi takip etmez", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "WebKit route.fulfill ile yönlendirme yanıtı üretemiyor.");
    const dis = "https://example.invalid/istek";
    let disIstek = false;
    await page.route(dis, (r) => { disIstek = true; return r.abort(); });
    await page.route("**/api/v1/seriler.json", (r) => r.fulfill({ status: 302, headers: { location: dis } }));
    await page.goto("/api");
    await page.locator("#d-uc").selectOption("/api/v1/seriler.json");
    await page.getByRole("button", { name: "İsteği gönder" }).click();
    await expect(page.locator("#d-durum")).toContainText("İstek tamamlanamadı");
    expect(disIstek).toBe(false);
  });

  test("API konsolu çerez göndermez ve büyük yanıtı önizlemez", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "deneme", value: "1", url: baseURL! }]);
    let basliklar: Record<string, string> = {};
    await page.route("**/api/v1/seriler.json", async (r) => {
      basliklar = await r.request().allHeaders();
      await r.fulfill({ status: 200, contentType: "text/plain", body: "x".repeat(2 * 1024 * 1024 + 1) });
    });
    await page.goto("/api");
    await page.locator("#d-uc").selectOption("/api/v1/seriler.json");
    await page.getByRole("button", { name: "İsteği gönder" }).click();
    await expect(page.locator("#d-durum")).toContainText("Yanıt önizleme sınırını aşıyor");
    expect(basliklar.cookie).toBeUndefined();
    expect(basliklar.referer).toBeUndefined();
    await expect(page.locator("#d-yanit")).toBeHidden();
    await expect(page.getByRole("button", { name: "Yanıtı kopyala" })).toBeDisabled();
  });

  test("API deneme aracı: seri seçimi, yanıt, 404 açıklaması", async ({ page }) => {
    const hata = hataTopla(page);
    await page.goto("/api");
    await page.locator("#d-uc").selectOption("/api/v1/seri/{id}.json");
    await expect(page.locator("#d-id-alan")).toBeVisible();
    await page.locator("#d-id").selectOption("bis-tufe-yillik-tr");
    await expect(page.locator("#d-adres")).toContainText("/api/v1/seri/bis-tufe-yillik-tr.json");
    await page.getByRole("button", { name: "İsteği gönder" }).click();
    await expect(page.locator("#d-durum")).toContainText("HTTP 200");
    await expect(page.locator("#d-yanit")).toContainText('"kaynak_kod"');
    await expect(page.getByRole("button", { name: "Yanıtı kopyala" })).toBeEnabled();
    await page.route("**/api/v1/seriler.json", (r) => r.fulfill({ status: 404, body: "yok" }));
    await page.locator("#d-uc").selectOption("/api/v1/seriler.json");
    await page.getByRole("button", { name: "İsteği gönder" }).click();
    await expect(page.locator("#d-durum")).toContainText("HTTP 404");
    await expect(page.locator("#d-durum")).toContainText("dosya yok");
    expect(hata.filter((h) => !h.includes("404"))).toEqual([]);
  });
});

test.describe("Tema ve başlık", () => {
  test("tema düğmesi Sistem → Açık → Koyu döner, tercih bu cihazda kalır", async ({ page }) => {
    const hata = hataTopla(page);
    await page.goto("/");
    const d = page.locator("#tema-dugme");
    await expect(d).toBeVisible();
    await expect(d).toHaveAttribute("data-tema", "auto");
    await d.click(); await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const vurgu = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--dv-1").trim());
    const acikVurgu = await vurgu();
    await d.click(); await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const zemin = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(zemin).toBe("rgb(11, 13, 16)");
    expect(await vurgu()).not.toBe(acikVurgu);
    await page.goto("/gezgin");                                    // başka sayfada da ilk boyamadan koyu
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.locator("#tema-dugme").click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
    expect(hata).toEqual([]);
  });

  test("favicon SVG ve tema renkli; menü telefonda altta tek satır, masaüstünde solda ve daraltılabilir", async ({ page, isMobile }) => {
    await page.goto("/kaynaklar");
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute("href", "/favicon.svg");
    await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute("sizes", "96x96");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("sizes", "180x180");
    const menu = page.getByRole("navigation", { name: "Birincil" });
    await expect(menu.locator('a[aria-current="page"]')).toBeInViewport();
    const kutu = (await menu.locator("ul").boundingBox())!, ekran = page.viewportSize()!;
    if (isMobile) {
      expect(kutu.height).toBeLessThan(60);
      expect(kutu.y + kutu.height).toBeGreaterThan(ekran.height - 20);
      return;
    }
    expect(kutu.x + kutu.width).toBeLessThanOrEqual(241);
    await page.getByRole("button", { name: "Menüyü daralt" }).click();
    await page.reload();                                           // tercih bu tarayıcıda kalır
    expect((await menu.locator("ul").boundingBox())!.width).toBeLessThan(60);
    await expect(menu.getByRole("link", { name: "Kaynaklar" })).toBeVisible();   // simgeye inen öğenin adı okunur
  });
});

test.describe("Gösterge sayfası", () => {
  test("güncellik, revizyon geçmişi, yıllık değişim ve gezgin bağlantısı", async ({ page }) => {
    await page.goto(`/gosterge/${GINI}`);
    await expect(page.locator(".guncellik")).toContainText("Kaynağın son güncellemesi");
    await expect(page.locator("#rv")).toHaveText("Revizyon geçmişi");
    await expect(page.locator(".revizyon a[href*='github.com/onerkoray/veri-korayoner/commits']")).toBeVisible();
    await expect(page.locator("table thead").last()).toContainText("Bir yıl önceye göre");
    await expect(page.locator("table tbody tr").filter({ hasText: /^2023/ }).first()).toContainText("puan");   // Gini: puan farkı
    await page.getByRole("link", { name: "Veri gezgininde aç", exact: true }).click();
    await expect(page).toHaveURL(/gezgin#g=wb-si-pov-gini-tur&s=yillik&b=19\d\d$/);
    await expect(page.locator(".g-tuval svg")).toHaveCount(1);
  });
});

test.describe("Bağlam", () => {
  test("nüfus göstergesi ekonomik göstergelerle birlikte okunur", async ({ page }) => {
    await page.goto("/gosterge/wb-sp-pop-dpnd-tur");
    await expect(page.locator("#bg")).toHaveText("Bu gösterge neyi anlatır");
    await expect(page.locator(".baglam p").first()).toContainText("demografik fırsat penceresi");
    await expect(page.locator(".iliskili li")).toHaveCount(3);
    await expect(page.locator(".iliskili")).toContainText("İşgücüne katılım oranı");
    await page.getByRole("link", { name: "Hepsini veri gezgininde birlikte aç →" }).click();
    await expect(page).toHaveURL(/gezgin#g=wb-sp-pop-dpnd-tur,ilo-isgucune-katilim-tr,ilo-kadin-isgucune-katilim-tr,wb-sp-pop-dpnd-ol-tur&s=yillik$/);
    await expect(page.locator(".g-tuval svg")).toHaveCount(4);
  });

  test("doğurganlık birimi ve değişimi", async ({ page }) => {
    await page.goto("/gosterge/wb-sp-dyn-tfrt-in-tur");
    await expect(page.locator(".seri-ozet > div").first()).toContainText("çocuk");
    await expect(page.locator("table thead").last()).toContainText("Bir yıl önceye göre");
  });
});

test.describe("Konum şeridi ve grafik hareketi", () => {
  test("uzun sayfada şerit bölümü, satırı ve ilerlemeyi gösterir; adres durumuna dokunmaz", async ({ page }) => {
    await page.goto("/gosterge/bis-politika-faizi-tr");
    const serit = page.locator("nav.konum");
    await expect(serit).not.toHaveClass(/konum--acik/);
    // Gözlem tablosu kendi kutusunda kayar; kutunun üstü okuma çizgisinin biraz üstüne gelsin.
    await page.evaluate(() => { const k = document.querySelector(".gozlem-kutu")!; scrollTo(0, k.getBoundingClientRect().top + scrollY - innerHeight * 0.3); });
    await expect(serit).toHaveClass(/konum--acik/);
    await expect(serit.locator(".konum-sira")).toHaveText("08/08");
    await expect(serit.locator(".konum-baslik")).toHaveText("Gözlemler");
    await expect(serit.locator(".konum-satir")).toHaveText(/ · \d{4}-\d{2}/);
    await serit.locator(".konum-ad").click();
    await expect(page.locator("#konum-liste li")).toHaveCount(8);
    await expect(page.locator("#konum-liste").getByRole("button", { name: /İlgili analizler ve hesaplayıcılar/ })).toBeVisible();
    await page.locator("#konum-liste button", { hasText: "Emsallerle" }).click();
    await expect(serit.locator(".konum-baslik")).toHaveText("Emsallerle");
    await serit.locator(".konum-ust").click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    expect(new URL(page.url()).hash).toBe("");
  });

  test("hareket tercihinden bağımsız olarak grafikler ilk karede tam çizilidir", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/gosterge/bis-politika-faizi-tr");
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const gizli = await page.evaluate(() => [...document.querySelectorAll<SVGPathElement>("main svg path")]
      .filter((p) => p.style.strokeDashoffset && p.style.strokeDashoffset !== "0").length);
    expect(gizli).toBe(0);
    await expect(page.locator(".izci")).toHaveCount(0);
  });
});

test.describe("Sade Panorama", () => {
  test("temalar sekmeyle tek tek görünür; arama bütün temalarda arar", async ({ page }) => {
    await page.goto("/");
    const sekmeler = page.getByRole("tab");
    const katalog = page.getByRole("region", { name: "Veri gezgini" });
    expect(await sekmeler.count()).toBeGreaterThan(5);
    await expect(sekmeler.first()).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("section.tema:not([hidden])")).toHaveCount(1);
    await expect(katalog.getByRole("table")).toBeVisible();
    await sekmeler.nth(1).click();
    await expect(sekmeler.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("section.tema:not([hidden])")).toHaveCount(1);
    await sekmeler.nth(1).press("ArrowRight");
    await expect(sekmeler.nth(2)).toBeFocused();
    await page.getByRole("link", { name: "Katalogda ara", exact: true }).click();
    await expect(page).toHaveURL(/#gostergeler$/);
    await page.getByRole("searchbox", { name: "Gösterge, seri kodu veya kurum ara" }).fill("işsizlik");
    await expect(page.locator(".tema-sekme")).toBeHidden();
    expect(await page.locator("section.tema:not([hidden])").count()).toBeGreaterThan(0);
    await expect(katalog.getByRole("columnheader", { name: "Son değer", exact: true })).toBeVisible();
    await expect(katalog.getByRole("rowheader").first()).toContainText(/[İi]şsizlik/);
    await expect(katalog.getByRole("status")).toContainText(/gösterge eşleşti/);
    await page.locator("#panorama-ara").fill("");
    await expect(page.locator(".tema-sekme")).toBeVisible();
    await expect(page.locator("section.tema:not([hidden])")).toHaveCount(1);
  });

  test("Türkiye nerede yalnız temel göstergeler; tamamı Karşılaştır'da", async ({ page }) => {
    await page.goto("/");
    const n = await page.locator(".nerede .satirlar > li").count();
    expect(n).toBeGreaterThan(2);
    expect(n).toBeLessThanOrEqual(6);
    await expect(page.locator(".nerede .devam a")).toHaveAttribute("href", "/karsilastir#k-son");
  });

  test("gözlem tablosu kutuda kayar, başlığı sabit", async ({ page }) => {
    await page.goto("/gosterge/bis-politika-faizi-tr");
    const kutu = page.locator(".gozlem-kutu");
    const [yukseklik, ic] = await kutu.evaluate((k) => [k.clientHeight, k.scrollHeight]);
    expect(ic).toBeGreaterThan(yukseklik);
    await kutu.evaluate((k) => { k.scrollTop = 2000; });
    const ust = await page.evaluate(() => {
      const k = document.querySelector(".gozlem-kutu")!, th = k.querySelector("thead th")!;
      return Math.abs(th.getBoundingClientRect().top - k.getBoundingClientRect().top);
    });
    expect(ust).toBeLessThan(3);
  });
});

test("istatistik görünümü seçime ve hazır dönem aralığına göre güncellenir", async ({ page, isMobile }) => {
  await page.goto("/gezgin");
  await page.getByRole("radio", { name: "İstatistik", exact: true }).check();
  await expect(page.getByRole("heading", { name: "İstatistik ve ilişkiler" })).toBeVisible();
  await expect(page.locator(".g-istatistik-panel").first().locator("tbody tr")).toHaveCount(3);
  await expect(page.locator(".g-korelasyon tbody tr")).toHaveCount(3);
  await expect(page.locator(".g-iliski-grafik svg")).toBeVisible();
  const cift = page.getByLabel("Seri çifti");
  await cift.selectOption({ index: 1 });
  const secim = await cift.inputValue();
  await page.getByRole("button", { name: "Son 5 yıl", exact: true }).click();
  const bitis = Number(await page.locator("#g-e").inputValue());
  await expect(page).toHaveURL(new RegExp(`b=${bitis - 4}.*v=analiz`));
  await expect(page.locator(".g-istatistik-panel").first().locator("tbody tr").first()).toContainText("/ 60");
  await expect(cift).toHaveValue(secim);
  if (isMobile) {
    await page.getByRole("button", { name: "Sonuçlara git" }).click();
    await expect(page.getByRole("heading", { name: "İstatistik ve ilişkiler" })).toBeFocused();
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: "İstatistik ve ilişkiler" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Son 5 yıl", exact: true })).toHaveAttribute("aria-pressed", "true");
});
test("Gezgin dar dönemi ve aynı ekseni bağlantıdan açar, yalnız seçili ayları JSON indirir", async ({ page }) => {
  await page.goto("/gezgin#g=bis-tufe-yillik-tr,bis-politika-faizi-tr&b=2024&e=2024&o=ortak&p=4&q=6");
  await expect(page.getByText("Aynı eksen · yüzde", { exact: true })).toBeVisible();
  await expect(page.locator("#g-p")).toHaveValue("4");
  await expect(page.locator("#g-q")).toHaveValue("6");
  const indirme = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON indir", exact: true }).click();
  const dosya = await (await indirme).createReadStream();
  const parcalar: Buffer[] = [];
  for await (const parca of dosya!) parcalar.push(parca as Buffer);
  const secim = JSON.parse(Buffer.concat(parcalar).toString("utf-8"));
  expect(secim.veri["bis-tufe-yillik-tr"].map((x: string[]) => x[0])).toEqual(["2024-04", "2024-05", "2024-06"]);
});

test("Panorama grafiği kaynaklı SVG ve PNG olarak iner", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".ana-tuval svg")).toBeVisible();
  for (const tur of ["SVG", "PNG"]) {
    const bekle = page.waitForEvent("download");
    await page.getByRole("button", { name: `${tur} indir`, exact: true }).click();
    const dosya = await bekle;
    expect(dosya.suggestedFilename()).toMatch(new RegExp(`\\.${tur.toLowerCase()}$`));
    const akim = await dosya.createReadStream();
    const parcalar: Buffer[] = [];
    for await (const parca of akim!) parcalar.push(parca as Buffer);
    const veri = Buffer.concat(parcalar);
    if (tur === "PNG") expect(veri.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    else {
      const metin = veri.toString("utf-8");
      expect(metin).toContain("Uluslararası Ödemeler Bankası (BIS)");
      expect(metin).toContain("WS_LONG_CPI/1.0/M.TR.771");
      expect(metin).not.toMatch(/<script\b|var\(--/);
    }
  }
});

test("Panorama grafiği masaüstünde sekiz sütun tutar ve veri uçlarını etiketler", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const tuval = page.locator(".ana-tuval");
  await expect(tuval.locator(".grafik-uc-etiketleri > text")).toHaveCount(3);
  await expect(tuval.locator(".grafik-uc-etiketleri > text").first()).toHaveAttribute("text-anchor", "start");
  const genislik = await tuval.evaluate((t) => t.clientWidth / t.closest(".pano-izgara")!.clientWidth);
  expect(genislik).toBeGreaterThan(0.6);
  expect(genislik).toBeLessThan(0.7);
  await expect(page.locator(".ana .grafik-kaynak")).toContainText(/WS_LONG_CPI.*(?:Kaynak güncellemesi|Sitede son veri değişikliği)/);
});

test("masaüstünde ayar paneli ekran boyunda kalır, kısa sonuçların altında boşluk açmaz", async ({ page, isMobile }) => {
  test.skip(isMobile, "telefonda tek sütun: panel ve sonuçlar alt alta");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/gezgin#s=yillik");
  await expect(page.locator(".g-tuval svg")).toHaveCount(3);
  const olcu = await page.evaluate(() => {
    const k = document.querySelector(".g-kontrol")!.getBoundingClientRect();
    const s = document.querySelector(".g-sonuclar")!.getBoundingClientRect();
    const c = document.querySelector(".g-calisma")!.getBoundingClientRect();
    return { panel: k.height, sonuc: s.height, alan: c.height, ekran: innerHeight };
  });
  expect(olcu.panel).toBeLessThanOrEqual(olcu.ekran);
  // Çalışma alanı ya sonuç sütunu ya da (sonuç kısaysa) en çok bir ekran boyu kadar uzar.
  expect(olcu.alan - Math.max(olcu.sonuc, olcu.panel)).toBeLessThan(2);
});
