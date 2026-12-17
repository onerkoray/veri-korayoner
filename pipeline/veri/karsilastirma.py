"""Türkiye ve emsalleri: her emsal serisi için sıra, emsal medyanı ve aralık.

`api/v1/karsilastirma.json` türetilmiş bir dosyadır: değerler kurumun, sıra ve
medyan bu sitenin hesabıdır. Kural, sitenin ülke karşılaştırmasıyla aynıdır
(`web/src/lib/okuma.ts` → `sirala`, `karsilastir-cekirdek.ts`):

- Karşılaştırılabilir dönem: Türkiye'nin değeri olan ve emsal ülkelerin en az
  %60'ının (en az 2) değeri bulunan dönem.
- Toplamlar (AB-27, `EUU`) ülke değildir: sıraya ve medyana girmez, başvuru
  değeri olarak ayrı verilir.
- Sıra yüksekten düşüğe: 1 en yüksek değerdir. Yüksek değerin iyi ya da kötü
  olduğu yargısı yoktur; o, göstergeye göre değişir.
- Medyan, en düşük ve en yüksek Türkiye hariç emsallerindir. Çift sayıda
  değerde medyan iki ortanca değerin ortalamasıdır (Decimal, kayıpsız).
- `tarihsel`: son karşılaştırma dönemi, Türkiye'nin en son gözleminden iki
  yıldan eski (emsaller daha yeni dönemi henüz açıklamadı).

Dosya, veri değişmedikçe bayt bayt aynı kalır (zaman damgası taşımaz).
"""

from __future__ import annotations

import json
from decimal import Decimal, localcontext
from pathlib import Path

KAPSAMA = Decimal("0.6")
EN_AZ = 2
TOPLAM = ("EUU",)
GUNCELLIK_YILI = 2
SUTUNLAR = ["donem", "tr", "medyan", "en_dusuk", "en_yuksek", "sira", "toplam"]
YONTEM = ("Değerler kaynak kurumundur; sıra, emsal medyanı ve aralık bu sitenin hesabıdır. Karşılaştırılabilir "
          "dönem: Türkiye'nin değeri olan ve emsal ülkelerin en az %60'ının (en az 2) değeri bulunan dönem. "
          "Sıra yüksekten düşüğe (1 en yüksek). Medyan, en düşük ve en yüksek Türkiye hariç emsallerindir. "
          "Toplamlar (EUU, AB-27) sıraya ve medyana girmez.")


def esik(n: int) -> int:
    """`Math.max(2, Math.ceil(n * 0.6))` ile aynı, Decimal ile (0,6 × n kayan noktada kaymasın)."""
    return max(EN_AZ, int((KAPSAMA * n).to_integral_value(rounding="ROUND_CEILING")))


def _kisa(v: Decimal) -> str:
    s = format(v.normalize(), "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


def medyan(v: list[Decimal]) -> Decimal:
    s = sorted(v)
    m = len(s) // 2
    if len(s) % 2:
        return s[m]
    with localcontext() as c:
        c.prec = 40
        return (s[m - 1] + s[m]) / 2


def _ilk_gun(d: str) -> tuple:
    """Karşılaştırma için dönemin başlangıcı (okuma.ts `zaman` ile aynı sıra)."""
    y = int(d[:4])
    if "-Q" in d:
        return (y, (int(d[-1]) - 1) * 3 + 1, 1)
    if "-S" in d:
        return (y, 1 if d.endswith("1") else 7, 1)
    p = d.split("-")
    if len(p) > 1 and p[1].startswith("W"):
        return (y, 0, int(p[1][1:]))   # hafta: yalnız aynı sıklıkta karşılaştırılır
    return (y, int(p[1]) if len(p) > 1 else 1, int(p[2]) if len(p) > 2 else 1)


def tarihsel(son: str, ortak: str) -> bool:
    s = _ilk_gun(son)
    return _ilk_gun(ortak) < (s[0] - GUNCELLIK_YILI, *s[1:])


def seri_ozeti(seri: dict, emsal: dict) -> dict | None:
    """Tek seri: `seri` API tek seri dosyası, `emsal` API emsal dosyası."""
    tr = [(g["donem"], g["deger"]) for g in seri["gozlemler"] if g["deger"] is not None]
    if not tr:
        return None
    ulkeler = {u: {g["donem"]: g["deger"] for g in d if g["deger"] is not None} for u, d in emsal["ulkeler"].items()}
    ulke = [u for u in ulkeler if u not in TOPLAM]
    e = esik(len(ulke))
    seyir = []
    for donem, deger in tr:
        var = [u for u in ulke if donem in ulkeler[u]]
        if len(var) < e:
            continue
        sayi = {u: Decimal(ulkeler[u][donem]) for u in var}
        satirlar = sorted([("TUR", Decimal(deger)), *sayi.items()], key=lambda x: x[1], reverse=True)
        sira = next(i for i, (k, _) in enumerate(satirlar, 1) if k == "TUR")
        v = list(sayi.values())
        seyir.append([donem, deger, _kisa(medyan(v)), _kisa(min(v)), _kisa(max(v)), sira, len(satirlar)])
    son_tr = {"donem": tr[-1][0], "deger": tr[-1][1]}
    son = None
    if seyir:
        donem = seyir[-1][0]
        var = [u for u in ulke if donem in ulkeler[u]]
        sirali = sorted([("TUR", seyir[-1][1]), *((u, ulkeler[u][donem]) for u in var)],
                        key=lambda x: Decimal(x[1]), reverse=True)
        son = dict(zip(SUTUNLAR, seyir[-1], strict=True))
        son.update(
            ulkeler=[{"kod": k, "deger": d} for k, d in sirali],
            eksik=[u for u in ulke if donem not in ulkeler[u]],
            toplamlar={u: ulkeler[u][donem] for u in ulkeler if u in TOPLAM and donem in ulkeler[u]},
            tarihsel=tarihsel(son_tr["donem"], donem),
        )
    return {
        "id": seri["id"], "baslik": seri["baslik"], "tema": seri["tema"], "siklik": seri["siklik"],
        "birim": seri["birim"], "carpan": seri.get("carpan"), "deger_turu": seri.get("deger_turu", "gozlem"),
        "kaynak": seri["kaynak"]["kurum"], "kaynak_kod": seri["kaynak_kod"], "lisans": seri["kaynak"].get("lisans"),
        "emsal": ulke, "toplam_kodlari": [u for u in ulkeler if u in TOPLAM],
        "seri_api": f"/api/v1/seri/{seri['id']}.json", "emsal_api": f"/api/v1/emsal/{seri['id']}.json",
        "tr_son": son_tr, "son": son, "seyir": seyir,
    }


def icerik(cikti: Path) -> dict:
    api = cikti / "api" / "v1"
    katalog = json.loads((api / "seriler.json").read_text(encoding="utf-8"))["seriler"]
    ozet = []
    for s in katalog:
        ey = api / "emsal" / f"{s['id']}.json"
        if not ey.exists():
            continue
        o = seri_ozeti(json.loads((api / "seri" / f"{s['id']}.json").read_text(encoding="utf-8")),
                       json.loads(ey.read_text(encoding="utf-8")))
        if o:
            ozet.append(o)
    return {"surum": 1, "yontem": YONTEM,
            "kural": {"kapsama_orani": str(KAPSAMA), "en_az_emsal": EN_AZ, "toplamlar": list(TOPLAM),
                      "guncellik_yili": GUNCELLIK_YILI, "sira": "yuksekten_dusuge"},
            "sutunlar": SUTUNLAR, "seriler": ozet}


def metin(cikti: Path) -> str:
    return json.dumps(icerik(cikti), ensure_ascii=False, separators=(",", ":")) + "\n"


def yaz(cikti: Path, yaz_atomik) -> bool:
    yol = cikti / "api" / "v1" / "karsilastirma.json"
    m = metin(cikti)
    if yol.exists() and yol.read_text(encoding="utf-8") == m:
        return False
    yaz_atomik(yol, m)
    return True
