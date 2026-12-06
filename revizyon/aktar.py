"""Yayımlanmış Git sürümlerinden revizyon pilotu için tek işlemlik psql girdisi."""

import argparse
import csv
import json
import re
import subprocess
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

KLASOR = Path(__file__).resolve().parent
DEPO = KLASOR.parent
API = "yayin/api/v1"
DONEM = re.compile(r"\d{4}-(0[1-9]|1[0-2])")


def git(*args):
    return subprocess.check_output(["git", *args], cwd=DEPO, encoding="utf-8")


def dosya(commit, yol):
    return json.loads(git("show", f"{commit}:{yol}"), parse_float=Decimal)


def degerler(seri):
    return {g["donem"]: Decimal(str(g["deger"])) for g in seri["gozlemler"] if g["deger"] is not None}


def kayit_gunu(tarih):
    an = datetime.fromisoformat(tarih)
    # Pilot arşivi 2026'da başladı. Windows'ta IANA verisi kurulu olmayabilir.
    try:
        return an.astimezone(ZoneInfo("Europe/Istanbul")).date()
    except ZoneInfoNotFoundError:
        from datetime import timedelta, timezone
        return an.astimezone(timezone(timedelta(hours=3))).date()


def arsiv(commit, kimlik, guncel):
    yol = f"{API}/seri/{kimlik}.json"
    tarihler = git("log", "--first-parent", "--full-history", "--diff-filter=AM",
                   "--reverse", "--format=%H%x09%cI", commit, "--", yol)
    once = {}
    surum = {}
    satirlar = []
    for satir in tarihler.splitlines():
        sha, tarih = satir.split("\t")
        seri = dosya(sha, yol)
        if not seri["izin"]["api"]:
            continue
        yeni = degerler(seri)
        son_donem = max(once, default="")
        for donem, deger in sorted(yeni.items()):
            if not DONEM.fullmatch(donem) or not deger.is_finite():
                raise ValueError(f"Geçersiz arşiv gözlemi: {kimlik} / {donem} / {sha}")
            if once.get(donem) == deger:
                continue
            surum[donem] = surum.get(donem, 0) + 1
            ilk_yeni_donem = bool(son_donem and donem > son_donem and surum[donem] == 1)
            satirlar.append((kimlik, donem, surum[donem], kayit_gunu(tarih), sha, format(deger, "f"), ilk_yeni_donem))
        once = yeni
    if not satirlar or once != degerler(guncel):
        raise ValueError(f"Git geçmişi son yayımlanan değerle uyuşmuyor: {kimlik}")
    return satirlar


def aktar(ref, cikti, mevcut_sema=False):
    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        raise ValueError("İlk kayıtların doğrulanması için deponun tam Git geçmişi gerekli.")
    commit = git("rev-parse", "--verify", "--end-of-options", f"{ref}^{{commit}}").strip()
    pilot = json.loads((KLASOR / "seriler.json").read_text(encoding="utf-8"))
    katalog = {s["id"]: s for s in dosya(commit, f"{API}/seriler.json")["seriler"]}
    seriler, gozlemler = [], []
    for kimlik in pilot:
        if kimlik not in katalog:
            continue
        s = dosya(commit, f"{API}/seri/{kimlik}.json")
        if not s["izin"]["api"] or not s["izin"]["indirme"]:
            continue
        if s["siklik"] != "aylik" or s["birim"] not in {"yuzde", "endeks"} or s["carpan"] != 1:
            raise ValueError(f"Pilot, aylık yüzde ve endeks serilerini destekliyor: {kimlik}")
        seriler.append((kimlik, s["baslik"], s["birim"], s["kaynak"]["kurum"], s["kaynak_kod"],
                        s["kaynak"]["lisans"], commit))
        gozlemler.extend(arsiv(commit, kimlik, s))

    with cikti.open("w", encoding="utf-8", newline="\n") as dosya_cikti:
        dosya_cikti.write("\\set ON_ERROR_STOP on\nSET client_encoding TO 'UTF8';\nBEGIN;\n")
        if mevcut_sema:
            # Okuyucular, işlem tamamlanana kadar önceki arşivi okuyabilir.
            dosya_cikti.write("SET LOCAL lock_timeout = '15s';\n")
            dosya_cikti.write("LOCK TABLE revizyon_pilot.gozlemler, revizyon_pilot.seriler IN SHARE ROW EXCLUSIVE MODE;\n")
            dosya_cikti.write("DELETE FROM revizyon_pilot.gozlemler;\nDELETE FROM revizyon_pilot.seriler;\n")
        else:
            dosya_cikti.write((KLASOR / "sema.sql").read_text(encoding="utf-8"))
            dosya_cikti.write("\nTRUNCATE revizyon_pilot.gozlemler, revizyon_pilot.seriler;\n")
        yaz = csv.writer(dosya_cikti, lineterminator="\n")
        for tablo, satirlar in [("seriler", seriler), ("gozlemler", gozlemler)]:
            dosya_cikti.write(f"COPY revizyon_pilot.{tablo} FROM STDIN WITH (FORMAT csv);\n")
            yaz.writerows(satirlar)
            dosya_cikti.write("\\.\n")
        dosya_cikti.write("COMMIT;\n")
    print(f"{len(seriler)} seri, {len(gozlemler)} gözlem sürümü ({commit[:8]}).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default="HEAD", help="Tam geçmişi bulunan Git dalı veya commit.")
    parser.add_argument("--cikti", type=Path, required=True, help="Üretilecek psql komut dosyası.")
    parser.add_argument("--mevcut-sema", action="store_true", help="Tabloları oluşturmadan mevcut arşivi yenile.")
    args = parser.parse_args()
    aktar(args.ref, args.cikti, args.mevcut_sema)
