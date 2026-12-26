"""ILOSTAT, SDMX REST (SDMX-CSV).

Uç nokta: https://sdmx.ilo.org/rest/data/ILO,{akış}/{anahtar}?format=csvfile
Kullanım şartı: https://www.ilo.org/node/9321 — 3 Mayıs 2023'ten beri ILO veri
tabanları ve veri setleri referans metaverisiyle birlikte CC BY 4.0. Kapsam
dışı: ILO'ya yalnız kendi kullanımı için verilmiş mikro veri (burada yok;
yayımlanan göstergeler toplulaştırılmış istatistiktir).

Kayıttaki `kod` = "{akış}/{anahtar}", ör.
"DF_UNE_DEAP_SEX_AGE_RT/TUR.A..SEX_T.AGE_YTHADULT_YGE15". Ülke boyutu alfa-3;
emsalde TUR parçası değiştirilir. Çok ülkeli (+) istek ILO'da reddedilir, ülke
başına istek atılır. Aynı yıl için iki kaynak satırı gelirse seri yazılmaz.
"""

from __future__ import annotations

import csv
import io

from ..ag import AgHatasi, getir
from ..modeller import SeriTanimi
from ..ulkeler import anahtar_ulke
from .sdmx import HamSeri, KaynakUyusmazligi, ayristir

TABAN = "https://sdmx.ilo.org/rest/data/ILO"


class ILO:
    kaynak_id = "ilo"

    def __init__(self, getirici=getir):
        self._getir = getirici

    def cek(self, seri: SeriTanimi) -> HamSeri:
        if seri.kod.count("/") != 1:
            raise KaynakUyusmazligi(f"ILO kodu 'akış/anahtar' olmalı: {seri.kod}")
        akis, anahtar = seri.kod.split("/")
        if seri.ulke != "TUR":
            anahtar = anahtar_ulke(anahtar, "TUR", seri.ulke)
        url = f"{TABAN},{akis}/{anahtar}?format=csvfile" + (f"&startPeriod={seri.baslangic}" if seri.baslangic else "")
        yedek = False
        try:
            veri = self._getir(url)
        except AgHatasi as hata:
            if not any(x in str(hata) for x in ("HTTP 403", "HTTP 50", "Timeout")):
                raise
            yedek = True
            veri = self._yillik(akis, anahtar, seri)
        h = ayristir(veri, seri, seri.ulke, varsayilan_ad=akis)
        if yedek:
            h.kaynak_not = "ILOSTAT (rplumber.ilo.org), yıllık gösterge dosyası. SDMX ile son basamakta fark olabilir."
            print(f"{seri.id} {seri.ulke}: ILOSTAT yıllık gösterge dosyası")
        donemler = [g.donem for g in h.gozlemler]
        if len(set(donemler)) != len(donemler):
            raise KaynakUyusmazligi(f"{seri.kod}: aynı dönem için birden fazla kaynak satırı")
        return h

    def _yillik(self, akis, anahtar, seri):
        ulke, frekans, olcu, *boyutlar = anahtar.split(".")
        if frekans != "A" or olcu or len(boyutlar) > 2 or not akis.startswith("DF_"):
            raise KaynakUyusmazligi("Desteklenmeyen ILO boyutları")
        kod = akis.removeprefix("DF_")
        adres = f"https://rplumber.ilo.org/data/indicator/?id={kod}_A&ref_area={ulke}&format=csv"
        satirlar = csv.DictReader(io.StringIO(self._getir(adres).decode("utf-8-sig")))
        buf = io.StringIO()
        yaz = csv.writer(buf)
        yaz.writerow(["FREQ", "REF_AREA", "TIME_PERIOD", "OBS_VALUE", "OBS_STATUS"])
        for r in satirlar:
            if r["ref_area"] != ulke or r["indicator"] != kod or r["time"] < (seri.baslangic or ""):
                continue
            if [r.get(k, "") for k in ("sex", "classif1")] != boyutlar + [""] * (2 - len(boyutlar)):
                continue
            if r.get("classif2") or r.get("obs_status") == "C":
                continue
            yaz.writerow(["A", ulke, r["time"], r["obs_value"], r["obs_status"]])
        return buf.getvalue().encode()
