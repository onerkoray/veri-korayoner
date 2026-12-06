# Revizyon karşılaştırması pilotu

Veri Gezgini'nde, aylık yayımlanan üç göstergenin Git arşivindeki ilk ve son değerleri karşılaştırılır. Kapsam BIS yıllık TÜFE, Eurostat ekonomik güven ve OECD perakende satış hacmi serileridir. Fark ve revizyon sayısı PostgreSQL'de hesaplanır. API ondalık değerleri kayıpsız metin olarak verir.

İlk kayıt, eldeki Git arşivinde dönemin ilk dolu değeridir. Arşivdeki son dönem ileri taşındığında kayıt “Yeni dönem kaydı” olarak işaretlenir. İlk toplu aktarım ve eski dönemlere sonradan eklenen gözlemler “İlk arşiv kaydı” olarak gösterilir. Her iki değer ilgili commit ile izlenebilir. Kayıt günleri İstanbul saatine göre hesaplanır.

## Veritabanını yükleme

Tam Git geçmişini içeren bir checkout ve boş bir PostgreSQL pilot veritabanı kullanın. Aşağıdaki işlemi pilotun yazma yetkisine sahip bağlantısıyla çalıştırın. Aktarım, yalnız `revizyon_pilot` şemasındaki iki pilot tablosunu tek işlemde yeniler. Kaynak değerleri güncellendiğinde son `origin/main` ile aynı işlemi yeniden çalıştırın.

```sh
git fetch origin main
cargo build --locked
python revizyon/aktar.py --ref origin/main --cikti target/revizyon-arsiv.sql
psql "$REVIZYON_YAZICI_URL" -f target/revizyon-arsiv.sql
```

Uygulama için PostgreSQL'de ayrı bir okuma rolüne şemada `USAGE` ve iki tabloda `SELECT` yetkisi verin. Bu rolün bağlantı adresini `REVIZYON_DATABASE_URL` olarak tanımlayın. Aynı proje bir havuzlu PostgreSQL bağlantısı sunuyorsa Vercel işlevinde bu bağlantıyı kullanın.

## Otomatik güncelleme

GitHub Actions’taki **Veri hattı**, `main` dalındaki veri çekimi ve denetimler başarılı olduğunda yayımlanmış Git geçmişinden arşivi yeniler. `REVIZYON_AKTARIM_URL` deposu sırrını ayrı bir PostgreSQL aktarım rolüyle tanımlayın. Bu role `revizyon_pilot` şemasında `USAGE`, `seriler` ve `gozlemler` tablolarında `SELECT`, `INSERT` ve `DELETE` verin. Bağlantı adresinde `sslmode=verify-full` kullanın. Aktarım tek işlemde tamamlanır. Canlı okuma rolü ve Vercel bağlantısı ayrıdır.

GitHub Actions’ta **Veri hattı → Run workflow** altında **Mevcut main verilerinden yalnızca revizyon arşivini yenile** seçeneğiyle mevcut yayından aktarımı yeniden çalıştırabilirsiniz.

## Vercel önizlemesi

Kök `Cargo.toml` ve `api/revizyon.rs`, Vercel'in Rust işlevi olarak yayımlanır. Astro derlemesi mevcut `web/dist` çıktısını kullanır ve `/api/v1` var olan dosyaları sunmaya devam eder. Vercel projesinde `REVIZYON_DATABASE_URL` değişkenini pilot dalına bağlı **Preview** ortamına ekleyip önizlemeyi yeniden dağıtın. Veritabanı bağlı değilse işlev HTTP 503 döndürür.

Yerelde aynı işlevi ve derlenmiş Astro sayfalarını bir arada açmak için aşağıdaki komutları çalıştırın.

```sh
npm --prefix web run build
cargo run --locked --example revizyon_yerel
```

Veri Gezgini `http://127.0.0.1:4337/gezgin/` adresindedir. API örneği `/api/revizyon?seri=bis-tufe-yillik-tr&baslangic=2020&bitis=2026&yalniz_revizyon=true`. Bir sorgu en fazla 20 yılı kapsar.
