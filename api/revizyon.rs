use tower::ServiceBuilder;
use vercel_runtime::{Error, axum::VercelLayer};
use veri_revizyon::{baglanti, uygulama};

#[tokio::main]
async fn main() -> Result<(), Error> {
    let app = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(uygulama(baglanti()));
    vercel_runtime::run(app).await
}
