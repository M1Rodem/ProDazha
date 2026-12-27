//! Адаптер GitHub Releases: fetch последнего релиза, download ассета.

use serde_json::Value;
use std::time::Duration;

use crate::domain::error::UpdaterError;
use crate::infra::http::err_chain;
use crate::services::updater::UPDATE_REPO;

pub async fn fetch_latest_release(token: Option<&str>) -> Result<Value, UpdaterError> {
    let url = format!("https://api.github.com/repos/{UPDATE_REPO}/releases/latest");
    let client = reqwest::Client::new();
    let mut req = client
        .get(&url)
        .header("User-Agent", "ProDazha-Updater")
        .header("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(20));

    if let Some(t) = token.map(|t| t.trim()).filter(|t| !t.is_empty()) {
        req = req.header("Authorization", format!("Bearer {t}"));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| UpdaterError::Network(err_chain(&e)))?;

    let status = resp.status();
    if !status.is_success() {
        if status.as_u16() == 404 {
            return Err(UpdaterError::NoReleases);
        }
        return Err(UpdaterError::Status(status.to_string()));
    }

    resp.json()
        .await
        .map_err(|e| UpdaterError::Json(e.to_string()))
}

pub async fn download(url: &str, token: Option<&str>) -> Result<Vec<u8>, UpdaterError> {
    let client = reqwest::Client::new();
    let mut req = client
        .get(url)
        .header("User-Agent", "ProDazha-Updater")
        .timeout(Duration::from_secs(300));

    if let Some(t) = token.map(|t| t.trim()).filter(|t| !t.is_empty()) {
        req = req.header("Authorization", format!("Bearer {t}"));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| UpdaterError::Download(err_chain(&e)))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(UpdaterError::Status(status.to_string()));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| UpdaterError::Read(err_chain(&e)))?;
    Ok(bytes.to_vec())
}
