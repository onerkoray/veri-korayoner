const marker = "<!-- veri:gecis-canli:v1 -->";
const title = "Veri Gezgini ve Ekonomik Analiz Laboratuvarı arasında geçiş denetimi başarısız";

export async function reconcile(result, run, api) {
  if (!["success", "failure"].includes(result)) return;
  const matches = [];
  for (let page = 1; ; page++) {
    const batch = await api("/issues?state=all&per_page=100&page=" + page);
    if (!Array.isArray(batch)) throw Error("Issue listesi okunamadı");
    matches.push(...batch.filter(i => !i.pull_request &&
      i.user?.login === "github-actions[bot]" && i.body?.startsWith(marker)));
    if (batch.length < 100) break;
  }
  const open = matches.filter(i => i.state === "open");
  const current = open[0] ?? matches[0];
  const failed = result === "failure";
  const body = marker + "\n\n" + (failed
    ? "Canlı geçiş denetimi tamamlanamadı. Dönem, gösterge ve görünüm seçimleri için test sonucunu ve kurulum adımlarını kontrol edin."
    : "Canlı geçiş denetimi yeniden başarılı.") + "\n\n[GitHub Actions çalıştırması](" + run + ")";
  if (failed && !current) {
    await api("/issues", "POST", { title, body });
    console.log("Takip kaydı açıldı.");
    return;
  }
  // Tekrarlayan hatalarda yorum veya bildirim üretme.
  if (failed && !open.length) {
    await api("/issues/" + current.number, "PATCH", { state: "open", body });
  }
  for (const issue of open.slice(failed ? 1 : 0)) {
    await api("/issues/" + issue.number, "PATCH", failed
      ? { state: "closed", state_reason: "not_planned" }
      : { state: "closed", state_reason: "completed", body });
  }
  console.log("Geçiş takibi:", result, current ? "#" + current.number : "kayıt gerekmiyor");
}
