from datetime import date
from decimal import Decimal
from urllib.parse import parse_qs, urlsplit

import pytest

from veri.baglayicilar import baglayici
from veri.baglayicilar.sdmx import KaynakUyusmazligi
from veri.baglayicilar.unesco_uis import ayristir
from veri.kayit import seriler

SERI = next(s for s in seriler() if s.id == "unesco-arastirmaci-yogunlugu-tr")
YANIT = b"""{
  "hints": [],
  "indicatorMetadata": [{"indicatorCode":"RESDEN.INHAB.TFTE", "name":"Researchers per million inhabitants (FTE)",
                          "lastDataUpdate":"24/11/2026"}],
  "records": [
    {"indicatorId":"RESDEN.INHAB.TFTE", "geoUnit":"TUR", "year":2023, "value":2644.6573, "magnitude":null,
     "qualifier":null},
    {"indicatorId":"RESDEN.INHAB.TFTE", "geoUnit":"TUR", "year":2022, "value":null, "magnitude":null,
     "qualifier":null}
  ]
}"""


def test_unesco_sorgusu_ve_gozlemleri():
    def getir(adres):
        url = urlsplit(adres)
        assert url.hostname == "api.uis.unesco.org"
        assert parse_qs(url.query)["geoUnit"] == ["TUR"]
        assert parse_qs(url.query)["indicator"] == [SERI.kod]
        return YANIT

    ham = baglayici(SERI.kaynak, getir).cek(SERI)
    assert ham.kaynak_guncelleme == date(2026, 11, 24)
    assert ham.kaynak_not and "indicator=RESDEN.INHAB.TFTE" in ham.kaynak_not
    assert [(g.donem, g.deger) for g in ham.gozlemler] == [("2022", None), ("2023", Decimal("2644.6573"))]


@pytest.mark.parametrize(("eski", "yeni"), [
    (b'"TUR"', b'"BRA"'),
    (b'"year":2022', b'"year":2023'),
    (b'"magnitude":null', b'"magnitude":1000'),
    (b'"hints": []', b'"hints": [{"code":"partial"}]'),
])
def test_unesco_uyusmaz_yaniti_reddeder(eski, yeni):
    with pytest.raises(KaynakUyusmazligi):
        ayristir(YANIT.replace(eski, yeni), SERI, "https://api.uis.unesco.org/")
