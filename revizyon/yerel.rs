use std::{env, error::Error};
use tower_http::services::ServeDir;
use veri_revizyon::{baglanti, uygulama};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let app = uygulama(baglanti()).fallback_service(ServeDir::new("web/dist"));
    let adres = env::var("REVIZYON_YEREL_ADRES").unwrap_or_else(|_| "127.0.0.1:4337".to_owned());
    let listener = tokio::net::TcpListener::bind(adres).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
