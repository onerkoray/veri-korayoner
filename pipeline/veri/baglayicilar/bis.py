"""BIS Data Portal, SDMX REST API v2 (CSV).

Belge: https://stats.bis.org/api-doc/v2/
Kullanım şartı: https://data.bis.org/help/legal — istatistik kullanımı serbest;
BIS kaynak olarak gösterilir, çeviri resmî değildir notu, onay ima edilmez,
ek ücret alınmaz. API şartı en güncel sürümün kullanılmasını ister (v2).

Kayıttaki `kod` = "{akış}/{sürüm}/{anahtar}", ör. "WS_CBPOL/1.0/M.TR".
Anahtar Türkiye için yazılır; emsal ülkede ülke boyutu (TR) değiştirilir.
BIS ülke boyutu ISO 3166 alfa-2'dir. OBS_CONF=F olmayan gözlem yayımlanmaz.
"""

from __future__ import annotations

import csv
import io
import zipfile

from ..ag import AgHatasi, getir
from ..modeller import SeriTanimi
from ..ulkeler import ALFA2, anahtar_ulke
from .sdmx import HamSeri, KaynakUyusmazligi
from .sdmx import ayristir as _ayristir

TABAN = "https://stats.bis.org/api/v2/data/dataflow/BIS"
ISO2 = ALFA2

__all__ = ["BIS", "HamSeri", "KaynakUyusmazligi", "ayristir"]


def ayristir(b: bytes, seri: SeriTanimi) -> HamSeri:
    return _ayristir(b, seri, ISO2.get(seri.ulke, seri.ulke))


def bis_toplu(ham, akis, surum, siklik):
    """Resmî düz CSV arşivini diske açmadan, tam boyut anahtarına göre ayır."""
    gruplar = {}
    with zipfile.ZipFile(io.BytesIO(ham)) as arsiv:
        if len(arsiv.infolist()) != 1 or arsiv.infolist()[0].file_size > 550_000_000:
            raise ValueError("Beklenmeyen BIS arşivi")
        with arsiv.open(arsiv.infolist()[0]) as dosya:
            oku = csv.reader(io.TextIOWrapper(dosya, encoding="utf-8-sig", newline=""))
            adlar = [x.partition(":")[0] for x in next(oku, [])]
            if adlar[:4] != ["STRUCTURE", "STRUCTURE_ID", "ACTION", "FREQ"]:
                raise ValueError("Beklenmeyen BIS başlığı")
            t = adlar.index("TIME_PERIOD")
            v = adlar.index("OBS_VALUE")
            c = adlar.index("OBS_CONF")
            s = adlar.index("OBS_STATUS")
            for r in oku:
                if not r or r[3].partition(":")[0] != siklik:
                    continue
                if r[1].partition(": ")[0] != f"BIS:{akis}({surum})":
                    raise ValueError("BIS akışı veya sürümü değişti")
                if not r[t] or r[c].partition(":")[0] != "F":
                    continue
                kod = ".".join(x.partition(":")[0] for x in r[3:t])
                grup = gruplar.setdefault(kod, {})
                if r[t] in grup:
                    raise ValueError("Tekrarlanan BIS dönemi")
                grup[r[t]] = (r[v], r[s].partition(":")[0])
    return gruplar


class BIS:
    kaynak_id = "bis"

    def __init__(self, getirici=getir):
        self._getir = getirici
        self._toplu = {}

    def cek(self, seri: SeriTanimi) -> HamSeri:
        if seri.kod.count("/") != 2:
            raise KaynakUyusmazligi(f"BIS kodu 'akış/sürüm/anahtar' olmalı: {seri.kod}")
        akis, surum, anahtar = seri.kod.split("/")
        if seri.ulke != "TUR":
            anahtar = anahtar_ulke(anahtar, "TR", ISO2[seri.ulke])
        try:
            veri = self._getir(f"{TABAN}/{akis}/{surum}/{anahtar}?format=csv")
        except AgHatasi as hata:
            if not any(f"HTTP {c}" in str(hata) for c in (500, 502, 503, 504)):
                raise
            key = (akis, surum, anahtar.split(".")[0])
            if key not in self._toplu:
                ham = self._getir(f"https://data.bis.org/static/bulk/{akis}_csv_flat.zip")
                try:
                    self._toplu[key] = bis_toplu(ham, *key)
                except (IndexError, ValueError, csv.Error, zipfile.BadZipFile) as e:
                    raise KaynakUyusmazligi(f"{akis}: geçersiz BIS arşivi") from e
            buf = io.StringIO()
            yaz = csv.writer(buf)
            yaz.writerow(["FREQ", "REF_AREA", "TIME_PERIOD", "OBS_VALUE", "OBS_STATUS", "OBS_CONF"])
            for ay, (v, durum) in self._toplu[key].get(anahtar, {}).items():
                yaz.writerow([key[2], ISO2.get(seri.ulke, seri.ulke), ay, v, durum, "F"])
            h = ayristir(buf.getvalue().encode(), seri)
            h.kaynak_not = f"BIS Data Portal, {akis} ({surum}), toplu CSV."
            print(f"{seri.id} {seri.ulke}: BIS toplu CSV")
            return h
        return ayristir(veri, seri)
