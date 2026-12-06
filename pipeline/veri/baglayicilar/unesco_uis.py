"""UNESCO UIS göstergeleri, yıllık ve ISO alfa-3 ülke kodlarıyla."""

from __future__ import annotations

import json
from datetime import datetime
from decimal import Decimal
from urllib.parse import urlencode

from ..ag import getir
from ..modeller import Gozlem, SeriTanimi
from .sdmx import HamSeri, KaynakUyusmazligi

TABAN = "https://api.uis.unesco.org/api/public/data/indicators"


class UNESCOUIS:
    kaynak_id = "unesco_uis"

    def __init__(self, getirici=getir):
        self._getir = getirici

    def cek(self, seri: SeriTanimi) -> HamSeri:
        if seri.siklik != "yillik":
            raise KaynakUyusmazligi(f"{seri.kod}: UNESCO UIS bağlayıcısı yıllık seri bekliyor")
        sorgu = {"indicator": seri.kod, "geoUnit": seri.ulke, "indicatorMetadata": "true", "footnotes": "false"}
        if seri.baslangic:
            sorgu["start"] = seri.baslangic[:4]
        adres = f"{TABAN}?{urlencode(sorgu)}"
        return ayristir(self._getir(adres), seri, adres)


def ayristir(ham: bytes, seri: SeriTanimi, adres: str) -> HamSeri:
    yanit = json.loads(ham, parse_float=Decimal)
    if not isinstance(yanit, dict) or yanit.get("hints"):
        raise KaynakUyusmazligi(f"{seri.kod}: UNESCO UIS yanıtı eksik veya uyarılı")
    metaveriler = yanit.get("indicatorMetadata")
    if not isinstance(metaveriler, list) or len(metaveriler) != 1:
        raise KaynakUyusmazligi(f"{seri.kod}: tek göstergeye ait metaveri bekleniyor")
    meta = metaveriler[0]
    if not isinstance(meta, dict) or meta.get("indicatorCode") != seri.kod or not isinstance(meta.get("name"), str):
        raise KaynakUyusmazligi(f"{seri.kod}: gösterge metaverisi eşleşmedi")
    guncelleme = datetime.strptime(meta["lastDataUpdate"], "%d/%m/%Y").date() if meta.get("lastDataUpdate") else None

    kayitlar = yanit.get("records")
    if not isinstance(kayitlar, list) or not kayitlar:
        raise KaynakUyusmazligi(f"{seri.kod}: UNESCO UIS gözlem döndürmedi")
    gozlemler: dict[int, Gozlem] = {}
    for kayit in kayitlar:
        if not isinstance(kayit, dict) or kayit.get("indicatorId") != seri.kod or kayit.get("geoUnit") != seri.ulke:
            raise KaynakUyusmazligi(f"{seri.kod}: gözlemin ülke veya gösterge bilgisi eşleşmedi")
        yil = kayit.get("year")
        if type(yil) is not int or not 1900 <= yil <= 2199 or yil in gozlemler:
            raise KaynakUyusmazligi(f"{seri.kod}: geçersiz veya tekrarlanan gözlem yılı: {yil!r}")
        if "value" not in kayit or kayit.get("magnitude") is not None:
            raise KaynakUyusmazligi(f"{seri.kod}: eksik değer alanı veya beklenmeyen ölçek ({yil})")
        deger = kayit["value"]
        if deger is not None:
            if type(deger) not in (int, Decimal):
                raise KaynakUyusmazligi(f"{seri.kod}: sayısal olmayan gözlem ({yil})")
            deger = Decimal(deger)
            if not deger.is_finite() or deger < 0 or (seri.birim == "yuzde" and deger > 100):
                raise KaynakUyusmazligi(f"{seri.kod}: geçersiz gözlem değeri ({yil})")
        gozlemler[yil] = Gozlem(donem=str(yil), deger=deger, durum=kayit.get("qualifier"))
    return HamSeri(meta["name"], f"Ar-Ge anketleri; {adres}", guncelleme, [gozlemler[y] for y in sorted(gozlemler)])
