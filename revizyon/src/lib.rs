use std::{env, time::Duration};

use axum::{
    Json, Router,
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::{PgPool, postgres::PgPoolOptions, types::Json as SqlJson};

#[derive(Deserialize)]
struct Filtre {
    seri: String,
    baslangic: u16,
    bitis: u16,
    #[serde(default)]
    yalniz_revizyon: bool,
}

pub fn baglanti() -> Option<PgPool> {
    let adres = env::var("REVIZYON_DATABASE_URL").ok()?;
    PgPoolOptions::new()
        .max_connections(3)
        .acquire_timeout(Duration::from_secs(4))
        .connect_lazy(&adres)
        .ok()
}

pub fn uygulama(havuz: Option<PgPool>) -> Router {
    Router::new()
        .route("/api/revizyon", get(revizyonlar))
        .with_state(havuz)
}

fn hata(durum: StatusCode, metin: &str) -> Response {
    (
        durum,
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({ "hata": metin })),
    )
        .into_response()
}

async fn revizyonlar(
    State(havuz): State<Option<PgPool>>,
    filtre: Result<Query<Filtre>, axum::extract::rejection::QueryRejection>,
) -> Response {
    let Ok(Query(f)) = filtre else {
        return hata(
            StatusCode::BAD_REQUEST,
            "Seri, başlangıç ve bitiş yılı gerekli.",
        );
    };
    if f.seri.is_empty()
        || f.seri.len() > 64
        || !f
            .seri
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        || !(1800..=2200).contains(&f.baslangic)
        || !(f.baslangic..=2200).contains(&f.bitis)
        || f.bitis - f.baslangic > 19
    {
        return hata(
            StatusCode::BAD_REQUEST,
            "Geçerli bir seri ve en fazla 20 yıllık aralık seçin.",
        );
    }
    let Some(havuz) = havuz else {
        return hata(
            StatusCode::SERVICE_UNAVAILABLE,
            "Revizyon veritabanı bu ortamda bağlı değil.",
        );
    };

    let sorgu = sqlx::query_scalar::<_, SqlJson<Value>>(include_str!("../sorgu.sql"))
        .bind(&f.seri)
        .bind(format!("{:04}-01", f.baslangic))
        .bind(format!("{:04}-12", f.bitis))
        .bind(f.yalniz_revizyon)
        .fetch_optional(&havuz);

    match tokio::time::timeout(Duration::from_secs(7), sorgu).await {
        Ok(Ok(Some(SqlJson(veri)))) => (
            [(header::CACHE_CONTROL, "public, max-age=60, s-maxage=300")],
            Json(veri),
        )
            .into_response(),
        Ok(Ok(None)) => hata(
            StatusCode::NOT_FOUND,
            "Gösterge revizyon pilotunda yer almıyor.",
        ),
        _ => hata(
            StatusCode::SERVICE_UNAVAILABLE,
            "Revizyon verisi şu anda alınamadı.",
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;

    #[tokio::test]
    async fn aralik_ve_baglanti_hatalari() {
        let app = uygulama(None);
        for (sorgu, beklenen) in [
            ("seri=uc&baslangic=2026&bitis=2025", StatusCode::BAD_REQUEST),
            ("seri=uc&baslangic=2000&bitis=2026", StatusCode::BAD_REQUEST),
            (
                "seri=uc%27&baslangic=2025&bitis=2026",
                StatusCode::BAD_REQUEST,
            ),
            (
                "seri=uc&baslangic=2025&bitis=2026",
                StatusCode::SERVICE_UNAVAILABLE,
            ),
        ] {
            let istek = Request::builder()
                .uri(format!("/api/revizyon?{sorgu}"))
                .body(Body::empty())
                .unwrap();
            let yanit = app.clone().oneshot(istek).await.unwrap();
            assert_eq!(yanit.status(), beklenen);
            assert_eq!(yanit.headers()[header::CACHE_CONTROL], "no-store");
        }
    }
}
