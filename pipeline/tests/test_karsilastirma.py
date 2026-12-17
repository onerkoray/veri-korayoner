"""Türkiye–emsal özeti: kural okuma.ts `sirala` ile aynı (ağsız, küçük örneklerle)."""

from __future__ import annotations

import json
from decimal import Decimal

from veri import karsilastirma as k
from veri.kayit import KOK


def _seri(gozlem, siklik="yillik"):
    return {"id": "x-tur", "baslik": "X", "tema": "t", "siklik": siklik, "birim": "yuzde", "carpan": 1,
            "kaynak": {"kurum": "K", "lisans": "CC BY 4.0"}, "kaynak_kod": "X",
            "gozlemler": [{"donem": d, "deger": v, "durum": None} for d, v in gozlem]}


def _emsal(ulkeler):
    return {"ulkeler": {u: [{"donem": d, "deger": v} for d, v in g] for u, g in ulkeler.items()}}


def test_esik_okuma_ts_ile_ayni():
    # Math.max(2, Math.ceil(n * 0.6)); 0.6 * 5 kayan noktada 3.0000000000000004 değil, 3.
    assert [k.esik(n) for n in (1, 2, 3, 5, 9, 10)] == [2, 2, 2, 3, 6, 6]


def test_medyan_cift_ve_tek():
    assert k.medyan([Decimal("3"), Decimal("1"), Decimal("2")]) == Decimal("2")
    assert k.medyan([Decimal("1"), Decimal("2"), Decimal("4"), Decimal("10")]) == Decimal("3")


def test_sira_medyan_toplam_haric_ve_kapsama():
    s = _seri([("2023", "10"), ("2024", "50"), ("2025", "40")])
    e = _emsal({"BRA": [("2023", "5"), ("2024", "60"), ("2025", "1")],
                "MEX": [("2023", "7"), ("2024", "20")],
                "ZAF": [("2024", "30")],
                "EUU": [("2024", "999"), ("2025", "999")]})
    o = k.seri_ozeti(s, e)
    # 3 ülke → eşik 2. 2025'te yalnız BRA var: karşılaştırılamaz. Son ortak dönem 2024.
    assert [r[0] for r in o["seyir"]] == ["2023", "2024"]
    son = o["son"]
    assert (son["donem"], son["sira"], son["toplam"]) == ("2024", 2, 4)
    assert (son["medyan"], son["en_dusuk"], son["en_yuksek"]) == ("30", "20", "60")
    assert son["toplamlar"] == {"EUU": "999"} and son["eksik"] == []
    assert [u["kod"] for u in son["ulkeler"]] == ["BRA", "TUR", "ZAF", "MEX"]
    assert o["tr_son"] == {"donem": "2025", "deger": "40"} and son["tarihsel"] is False
    assert o["emsal"] == ["BRA", "MEX", "ZAF"] and o["toplam_kodlari"] == ["EUU"]


def test_esit_degerde_turkiye_once_gelir():
    o = k.seri_ozeti(_seri([("2024", "5")]), _emsal({"BRA": [("2024", "5")], "MEX": [("2024", "1")]}))
    assert o["son"]["sira"] == 1


def test_tarihsel_iki_yildan_eski():
    assert k.tarihsel("2025", "2022") is True and k.tarihsel("2025", "2023") is False
    assert k.tarihsel("2026-10", "2024-09") is True and k.tarihsel("2026-10", "2024-10") is False
    assert k.tarihsel("2026-Q3", "2024-Q2") is True


def test_emsal_yoksa_son_bos():
    o = k.seri_ozeti(_seri([("2024", "5")]), _emsal({"BRA": [("2020", "1")], "MEX": []}))
    assert o["son"] is None and o["seyir"] == []


def test_yayimlanmis_dosya_uretimle_ayni():
    yol = KOK / "yayin" / "api" / "v1" / "karsilastirma.json"
    if not yol.exists():
        return
    assert yol.read_text(encoding="utf-8") == k.metin(KOK / "yayin")
    d = json.loads(yol.read_text(encoding="utf-8"))
    emsal = {p.stem for p in (KOK / "yayin" / "api" / "v1" / "emsal").glob("*.json")}
    assert {s["id"] for s in d["seriler"]} <= emsal
