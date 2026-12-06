# Kaynağı doğrulanan veri örnekleri

Buradaki değerler, deponun yayımladığı CSV dosyalarının belirtilen dönemlerinden alınır ve iki ondalık basamakla gösterilir.

- Dünya Bankası WDI serisinde 2025 yılında Türkiye’de internet kullananların nüfusa oranı %<!-- claim:internet.tur.2025 -->89,77<!-- /claim -->. [CSV](../yayin/api/v1/seri/wb-it-net-user-zs-tur.csv)
- Dünya Bankası WDI serisinde 2021 yılında Türkiye’de yenilenebilir kaynaklardan üretilen elektriğin toplam elektrik üretimindeki payı %<!-- claim:yenilenebilir.tur.2021 -->35,42<!-- /claim -->. [CSV](../yayin/api/v1/seri/wb-eg-elc-rnew-zs-tur.csv)
- ILO serisinde 2025 yılında Türkiye’de eğitimde, istihdamda veya mesleki eğitimde olmayan 15–24 yaş grubunun oranı %<!-- claim:neet.tur.2025 -->23,33<!-- /claim -->. [CSV](../yayin/api/v1/seri/ilo-neet-tr.csv)

## CI kontrolü

Dönem ve CSV alanları [iddia manifestinde](../claimtrace.json) tanımlıdır.
Bir kaynak revizyonunda, raporun gösterdiği her yerde ifadeyi ve kaynağını inceleyin.

Yerel kontrolü depo kökünde çalıştırın:

```sh
npm ci --prefix tools/claimtrace --ignore-scripts --no-audit --no-fund
npm run build --prefix tools/claimtrace
node tools/claimtrace/dist/src/cli.js --manifest claimtrace.json --fail-on any \
  --out-json claimtrace-report.json --out-html claimtrace-report.html
```

CI, ClaimTrace’in bu depoda bulunan sürümünü kilitli bağımlılıklarla kurar.
ClaimTrace ayrı olarak yayımlanmadan da kontrol çalışır.
Pull request ve main push kontrollerinde iddia denetimi ayrı bir iş olarak
çalışır. Zamanlanmış ve elle başlatılan veri güncellemelerinde ise denetim,
yeni dosyalar üretildikten sonra ve veri commit'i oluşturulmadan önce yapılır.
