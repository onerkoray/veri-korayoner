"""Ağ katmanı: tek yerden, güvenli varsayılanlarla HTTP.

- İzinli host listesi (SSRF önlemi): yalnız kayıttaki kaynakların hostları.
- Zaman aşımı, yanıt boyutu sınırı, üstel geri çekilme + jitter,
  `Retry-After` uyumu, 429/5xx'te yeniden deneme, 4xx'te deneme yok.
- Kesici (`Devre`): bir host art arda çökünce o koşuda ona istek atılmaz; koşunun toplam
  çekim bütçesi dolunca yeni istek başlamaz. Böylece tek kaynak düşse de iş zaman aşımına uğramaz.
- Kimlik bilgisi yok: bu sürümdeki kaynakların hiçbiri anahtar istemiyor.
"""

from __future__ import annotations

import random
import re
import time
from collections.abc import Callable
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit

import httpx

KULLANICI = "veri.korayoner.dev/0.1 (+https://veri.korayoner.dev/koray-oner)"
IZINLI_HOSTLAR = frozenset({"api.worldbank.org", "stats.bis.org", "data.bis.org", "sdmx.oecd.org", "data-api.ecb.europa.eu",
                            "ec.europa.eu", "sdmx.ilo.org", "rplumber.ilo.org", "api.uis.unesco.org"})
AZAMI_BOYUT = 20 * 1024 * 1024
DENEME = 5


class AgHatasi(RuntimeError):
    pass


def istemci_ac() -> httpx.Client:
    return httpx.Client(follow_redirects=False, headers={"User-Agent": KULLANICI, "Accept": "application/json, text/csv;q=0.9"})


def getir(url: str, *, istemci: httpx.Client | None = None, uyu=time.sleep) -> bytes:
    adres = urlsplit(url)
    host = adres.hostname
    if (adres.scheme != "https" or host not in IZINLI_HOSTLAR or adres.port not in (None, 443)
            or adres.username is not None or adres.password is not None):
        raise AgHatasi("izinsiz adres")
    kendi = istemci is None
    ist = istemci or istemci_ac()
    bitis = time.monotonic() + 150
    okuma = 50 if host == "api.worldbank.org" else 30
    try:
        son_hata: str = ""
        for deneme in range(DENEME):
            try:
                kalan = bitis - time.monotonic()
                if kalan <= 0:
                    break
                timeout = httpx.Timeout(min(kalan, okuma), connect=min(kalan, 10))
                with ist.stream("GET", url, timeout=timeout) as y:
                    if y.status_code == 200:
                        if y.headers.get("Content-Type", "").split(";", 1)[0].lower() == "text/html":
                            raise AgHatasi("beklenmeyen içerik türü")
                        parca: list[bytes] = []
                        boyut = 0
                        for b in y.iter_bytes():
                            if time.monotonic() >= bitis:
                                raise AgHatasi("ToplamSüreAşıldı")
                            boyut += len(b)
                            if boyut > AZAMI_BOYUT:
                                raise AgHatasi(f"yanıt {AZAMI_BOYUT} baytı aştı")
                            parca.append(b)
                        return b"".join(parca)
                    if y.status_code in (429, 500, 502, 503, 504):
                        son_hata = f"HTTP {y.status_code}"
                        bekle = _retry_after(y.headers.get("Retry-After"))
                    else:
                        raise AgHatasi(f"HTTP {y.status_code}")
            except (httpx.TimeoutException, httpx.TransportError) as e:
                son_hata = type(e).__name__
                bekle = None
            bekleme = bekle if bekle is not None else 2 ** deneme + random.uniform(0, 1)  # noqa: S311
            if deneme + 1 == DENEME or time.monotonic() + bekleme >= bitis:
                break
            uyu(bekleme)
        raise AgHatasi(f"{deneme + 1} denemede alınamadı ({son_hata})")
    finally:
        if kendi:
            ist.close()


# 17 Aralık 2026: Dünya Bankası API'si 502/ReadTimeout verdi; her seri 5 deneme (150 sn'ye dek),
# emsal ülkeleri tek tek yeniden denendi ve koşu 55 dakikalık iş sınırında iptal oldu, hiçbir veri
# yazılmadı. Kesici bunu önler: host başına art arda ESIK geçici hatada devre açılır, o hosttaki
# kalan istekler ağa çıkmadan düşer; diğer kaynaklar sürer. Başarılı yanıt sayacı sıfırlar.
GECICI_HATA = re.compile(r"denemede alınamadı|ToplamSüreAşıldı")


class Devre:
    """Getiriciyi saran host başına kesici ve koşu bütçesi."""

    def __init__(self, getirici: Callable[[str], bytes], *, esik: int = 3, butce: float = 40 * 60,
                 saat: Callable[[], float] = time.monotonic) -> None:
        self._getirici, self.esik, self._saat = getirici, esik, saat
        self._bitis = saat() + butce
        self._ardisik: dict[str, int] = {}
        self.acik: dict[str, str] = {}          # host → devreyi açan son hata
        self._deneme_hakki: set[str] = set()    # yarı açık: bir istek hakkı

    def kalan(self) -> float:
        return self._bitis - self._saat()

    def yari_ac(self) -> None:
        """İkinci tur öncesi: açık her host bir istekle yeniden sınanır; düşerse hemen kapanır."""
        self._deneme_hakki = set(self.acik)

    def __call__(self, url: str) -> bytes:
        host = urlsplit(url).hostname or ""
        if self.kalan() <= 0:
            raise AgHatasi("koşu süre bütçesi doldu; istek atılmadı")
        if host in self.acik:
            if host not in self._deneme_hakki:
                raise AgHatasi(f"devre açık: {host} art arda yanıt vermedi ({self.acik[host]}); istek atılmadı")
            self._deneme_hakki.discard(host)
        try:
            veri = self._getirici(url)
        except AgHatasi as e:
            if GECICI_HATA.search(str(e)):
                self._ardisik[host] = self._ardisik.get(host, 0) + 1
                if host in self.acik or self._ardisik[host] >= self.esik:
                    if host not in self.acik:
                        print(f"kesici  {host}: art arda {self._ardisik[host]} hata, devre açıldı ({e})")
                    self.acik[host] = str(e)
            raise
        self._ardisik[host] = 0
        if self.acik.pop(host, None) is not None:
            print(f"kesici  {host}: yanıt verdi, devre kapandı")
        return veri


def _retry_after(deger: str | None, simdi: datetime | None = None) -> float | None:
    if not deger:
        return None
    try:
        if deger.isdigit():
            return float(deger)
        zaman = parsedate_to_datetime(deger)
        return max(0.0, (zaman - (simdi or datetime.now(UTC))).total_seconds()) if zaman.tzinfo else None
    except (ValueError, TypeError, OverflowError):
        return None
