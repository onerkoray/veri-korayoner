import { test, expect } from "@playwright/test";

const seri = "bis-tufe-yillik-tr";

test("hızlı arama klavyeyle açılır ve göstergeyi bulur", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("/");
  const pencere = page.getByRole("dialog", { name: "Gösterge ara" });
  await expect(pencere).toBeVisible();
  await pencere.getByRole("searchbox").fill("WS_LONG_CPI/1.0/M.TR.771");
  const ad = pencere.getByRole("link", { name: "Tüketici fiyatları, yıllık değişim", exact: true });
  await expect(ad).toBeVisible();
  await expect(pencere.getByRole("link", { name: /Gezginde aç/ })).toHaveAttribute("href", `/gezgin#g=${seri}`);
  await page.keyboard.press("ArrowDown");
  await expect(ad).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/gosterge/${seri}$`));
  await expect(page.getByRole("navigation", { name: "Konum" }).getByRole("link", { name: "Enflasyon" })).toHaveAttribute("href", "/tema/enflasyon");
});

test("hazır grup ve emsal medyanı yalnız karşılaştırılabilir serileri açar", async ({ page }) => {
  await page.goto("/gezgin");
  const paketler = page.getByRole("region", { name: "Hazır gösterge grupları" });
  await expect(paketler.getByRole("button")).toHaveCount(4);
  await paketler.getByRole("button", { name: /Büyüme, yatırım ve cari denge/ }).click();
  await expect(page).toHaveURL(/s=yillik/);
  await expect(page.locator(".g-tuval svg")).toHaveCount(3);
  await paketler.getByRole("button", { name: /Enflasyon, faiz ve reel kur/ }).click();
  const emsaller = page.getByRole("checkbox", { name: "Emsal medyanını ekle" });
  await emsaller.check();
  await expect(page).toHaveURL(/m=1/);
  await expect(page.locator(".g-emsal-etiket").first()).toBeVisible();
  await emsaller.uncheck();
  await expect(page.locator(".g-emsal-etiket")).toHaveCount(0);
});

test("gösterge klavyeyle okunur ve kaynaklı PNG ile SVG indirir", async ({ page }) => {
  await page.goto(`/gosterge/${seri}`);
  const kaydir = page.getByRole("slider", { name: "Grafikte dönem seç" });
  await expect(kaydir).toBeVisible();
  const son = await kaydir.getAttribute("aria-valuetext");
  await kaydir.focus();
  await kaydir.press("ArrowLeft");
  await expect(kaydir).not.toHaveAttribute("aria-valuetext", son!);
  await page.getByText("Akademik atıf biçimleri", { exact: true }).click();
  await expect(page.getByRole("textbox", { name: "BibTeX" })).toHaveValue(new RegExp(`@misc\\{${seri},`));
  for (const tur of ["SVG", "PNG"]) {
    const indirme = page.waitForEvent("download");
    await page.getByRole("button", { name: `Grafiği ${tur} olarak indir` }).click();
    const dosya = await indirme;
    expect(dosya.suggestedFilename()).toMatch(new RegExp(`\\.${tur.toLowerCase()}$`));
    const akim = await dosya.createReadStream();
    const buf: Buffer[] = [];
    for await (const bolum of akim!) buf.push(bolum as Buffer);
    const veri = Buffer.concat(buf);
    if (tur === "SVG") {
      expect(veri.toString()).toContain("Uluslararası Ödemeler Bankası (BIS)");
      expect(veri.toString()).toContain(`veri.korayoner.dev/gosterge/${seri}`);
    } else expect(veri.subarray(1, 4).toString()).toBe("PNG");
  }
});

test("İngilizce rehber, OpenAPI, hesaplar, kart ve gömülü grafik üretilir", async ({ page, request }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Economic data for Türkiye" })).toBeVisible();
  const karsilastirma = await request.get("/hesap/enflasyon-emsal-farki");
  expect(karsilastirma.ok()).toBeTruthy();
  const openapi = await (await request.get("/api/v1/openapi.json")).json();
  expect(openapi.openapi).toBe("3.1.0");
  expect(openapi.paths["/seri/{id}.json"].get.operationId).toBe("getSeriesJson");
  expect(openapi.paths["/karsilastirma.json"].get.operationId).toBe("getPeerComparison");
  const ozet = await (await request.get("/api/v1/karsilastirma.json")).json();
  expect(ozet.sutunlar).toEqual(["donem", "tr", "medyan", "en_dusuk", "en_yuksek", "sira", "toplam"]);
  const kart = await (await request.get(`/kart/${seri}.png`)).body();
  expect([kart.readUInt32BE(16), kart.readUInt32BE(20)]).toEqual([1200, 630]);
  await page.goto(`/embed/${seri}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://veri.korayoner.dev/gosterge/${seri}`);
  await expect(page.getByRole("link", { name: /Gösterge, tablo ve lisans/ })).toBeVisible();
});

test("farklı temalardaki seçimler aramada korunur ve ortak sıklıkta açılır", async ({page}) => {
  await page.goto("/");
  const sec = async (siklik:string) => {
    const kutu = page.locator(`tr[data-siklik="${siklik}"] input`).first();
    const id = await kutu.inputValue();
    await page.locator("#panorama-ara").fill(id);
    await kutu.check();
    return id;
  };
  const a = await sec("aylik"), b = await sec("yillik");
  await page.locator(".secili-seriler a").click();
  await expect(page).toHaveURL(new RegExp("gezgin#g="+a+","+b+"&s=yillik"));
  for (const id of [a,b]) await expect(page.locator(`input[name=g][value="${id}"]`)).toBeChecked();
});

test("laboratuvar bağlantısı çeyrek sınırlarını ve seçilen serileri taşır", async ({ page }) => {
  await page.goto("/gezgin#g=bis-tufe-yillik-tr,bis-politika-faizi-tr&s=ceyreklik&b=2023&p=2&e=2025&q=3&v=tablo");
  const lab = page.locator("#g-lab");
  await expect(lab).toBeVisible();
  const url = new URL((await lab.getAttribute("href"))!);
  expect(url.origin + url.pathname).toBe("https://korayoner.dev/araclar/");
  const args = new URLSearchParams(url.hash.slice(1));
  expect(args.get("donem")).toBe("2023-04_2025-09");
  expect(args.get("g")).toBe("bis-tufe-yillik-tr,bis-politika-faizi-tr");
  expect(args.get("v")).toBe("tablo");
  await page.locator("#g-b").selectOption("2024");
  await expect(lab).toHaveAttribute("href", /donem=2024-04_2025-09/);
});

test("yıl araması gözlem satırına gider ve yıl seçimi gerçek değeri gösterir", async ({ page }) => {
  await page.goto("/");
  const ara = page.locator("#panorama-ara");
  const bag = page.locator('tr[data-yillar] th a[href*="/gosterge/wb-sp-pop-totl-tur"]');
  await ara.fill("1977 türkiye nüfusu");
  await expect(bag).toHaveAttribute("href", /#yil-1977$/);
  await ara.fill("");
  await expect(bag).toHaveAttribute("href", /-tur$/);
  await ara.fill("population 1977");
  await bag.click();
  await expect(page.locator("#gozlem-yili")).toHaveValue("1977");
  await expect(page.locator(".yil-secimi output")).toContainText("42.773.298 kişi");
  await page.locator("#gozlem-yili").selectOption("2000");
  await page.locator(".yil-secimi a").click();
  await expect(page.locator("#yil-2000")).toBeInViewport();
});

test("nüfusta yıl farkı, ilk yıl ve kayıt dışı istihdam bağlantısı", async ({page}) => {
  await page.goto("/gosterge/wb-sp-pop-totl-tur#yil-1977");
  const sonuc = page.locator(".yil-secimi output");
  await expect(sonuc).toContainText("873.314 kişi artış");
  await page.locator("#gozlem-yili").selectOption("1960");
  await expect(sonuc).not.toContainText("Önceki yıla göre");
  await page.goto("/gosterge/ilo-kayitdisi-istihdam-tr");
  await expect(page.locator('a[href="https://korayoner.dev/makaleler/kayit-disi-istihdam-orani/"]')).toBeVisible();
});

test("işgücü hesabı paydaları ayırır ve geçersiz girdiyi reddeder", async ({page}) => {
  await page.goto("/gosterge/ilo-isgucune-katilim-tr");
  const sonuc=page.locator("#katilim-dene output");
  await expect(sonuc).toContainText("Katılım %53 · İstihdam %48");
  await page.locator("#issiz").fill("0");
  await expect(sonuc).toContainText("Katılım %48 · İstihdam %48");
  await page.locator("#nufus").fill("479");
  await expect(sonuc).toContainText("aşamaz");
  for (const v of ["0", "", "65.5", "-1"]) {
    await page.locator("#nufus").fill(v);
    await expect(sonuc).toContainText("tam kişi");
  }
  await page.locator("#nufus").fill("480");
  await expect(sonuc).toContainText("Katılım %100");
});
