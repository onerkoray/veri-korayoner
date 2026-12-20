import { test, expect, type Page } from "@playwright/test";
import { resolve, sep } from "node:path";
import { existsSync } from "node:fs";

const veri = "https://veri.korayoner.dev";
const lab = "https://korayoner.dev";
const ids = ["bis-reel-efektif-kur-tr", "bis-tufe-yillik-tr"];
const group = ids.join(",");

// Gerçek adresler ve bağlantılar korunur. PR koşusunda ağ yerine iki yayın çıktısı okunur.
test.beforeEach(async ({ page }) => {
  const roots = new Map([[veri, resolve("dist")], [lab, resolve(process.env.LAB_DIST || "../../lab/site-dist")]]);
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url()), root = roots.get(url.origin);
    if (!root || req.method() !== "GET") return route.abort();
    if (process.env.LIVE === "1") return route.continue();
    let file = resolve(root, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + sep)) return route.abort();
    if (existsSync(resolve(file, "index.html"))) file = resolve(file, "index.html");
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ path: file });
  });
});

async function selection(page: Page, frequency: string, dates: string[], view = "grafik") {
  await expect(page).toHaveURL(/^https:\/\/veri\.korayoner\.dev\/gezgin#/);
  await expect.poll(() => page.locator("input[name=g]:checked").evaluateAll(
    els => els.map(el => (el as HTMLInputElement).value).sort()
  )).toEqual(ids);
  await expect(page.locator("input[name=s]:checked")).toHaveValue(frequency);
  await expect(page.locator("input[name=v]:checked")).toHaveValue(view);
  for (const [i, key] of ["b","p","e","q"].entries())
    await expect(page.locator("#g-" + key)).toHaveValue(dates[i]);
}

async function panel(page: Page, path: string, from: string, to: string) {
  await expect.poll(() => page.url().split("#")[0]).toBe(lab + "/araclar/" + path);
  const fields = page.locator("[data-paneller] select,[data-start],[data-end]");
  await expect(fields.nth(0)).toHaveValue(from);
  await expect(fields.nth(1)).toHaveValue(to);
  await expect.poll(async () => {
    const href = await page.locator("[data-baglam]").getAttribute("href");
    return new URLSearchParams(new URL(href!).hash.slice(1)).get("g")?.split(",").sort();
  }).toEqual(ids);
}

test("dört panel, değişen başlangıç ve çeyreklik tablo", async ({page}) => {
  await page.goto(veri + "/gezgin#g=" + group + "&s=ceyreklik&b=2023&p=2&e=2025&q=3&v=tablo");
  await selection(page, "ceyreklik", ["2023","2","2025","3"], "tablo");
  await page.locator("#g-lab").click();
  await panel(page, "", "2023-04", "2025-09");
  for (const [i, path] of ["ucret/","sgk/","vergi/","birikim/"].entries()) {
    await page.locator(".lab-nav a").nth(i).click();
    await panel(page, path, "2023-04", "2025-09");
  }
  await page.locator("[data-start]").selectOption("2024-01");
  await page.locator(".breadcrumb a:last-of-type").click();
  await panel(page, "", "2024-01", "2025-09");
  await page.locator("[data-baglam]").click();
  await selection(page, "ceyreklik", ["2024","1","2025","3"], "tablo");
});

for (const [name, freq, b, p, e, q] of [
  ["aylık aralık", "aylik","2024","3","2025","8"],
  ["kapsamı aşan yıllar", "yillik","2010","1","2025","1"],
  ["tek ay", "aylik","2024","2","2024","2"]
]) test(name + " dönüşte korunur", async ({page}) => {
  await page.goto(veri + "/gezgin#g=" + group + "&s="+freq+"&b="+b+"&p="+p+"&e="+e+"&q="+q);
  await page.locator("#g-lab").click();
  if (name === "aylık aralık") await panel(page, "", "2024-03", "2025-08");
  else await expect(page.locator("[data-donem-not]")).toContainText(b+"-");
  await page.locator("[data-baglam]").click();
  await selection(page, freq, [b,p,e,q]);
});

test("laboratuvardan başlayan seçimde varsayılan çift ve aylar korunur", async ({ page }) => {
  await page.goto(lab + "/araclar/");
  const fields = page.locator("[data-paneller] select");
  await fields.first().selectOption("2023-03");
  await fields.nth(1).selectOption("2024-08");
  await page.locator("[data-baglam]").click();
  await expect(page.locator("#g-p")).toHaveValue("3");
  await expect(page.locator("#g-q")).toHaveValue("8");
  await expect(page.locator("input[name=g]:checked")).toHaveCount(2);
  for (const id of ["bis-tufe-yillik-tr","bis-politika-faizi-tr"])
    await expect(page.locator('input[name=g][value="'+id+'"]')).toBeChecked();
  await page.locator("#g-lab").click();
  await expect(fields.first()).toHaveValue("2023-03");
  await expect(fields.nth(1)).toHaveValue("2024-08");
});
