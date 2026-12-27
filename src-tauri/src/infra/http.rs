//! HTTP-транспорт: клиенты с зафиксированным DNS-резолвом и кэшем.
//! Системный getaddrinfo intermittently медленный (10s+) — резолвим сами и кэшим.

use std::collections::HashMap;
use std::net::{SocketAddr, ToSocketAddrs};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

/// Кеш DNS: хост → (адреса, время записи)
pub static DNS_CACHE: LazyLock<Mutex<HashMap<String, (Vec<SocketAddr>, Instant)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// Кеш HTTP-клиентов: хост → (Client, время записи). TTL — CDN меняет IP, нельзя пиниться вечно.
pub static CLIENTS: LazyLock<Mutex<HashMap<String, (reqwest::Client, Instant)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

const CLIENT_TTL: Duration = Duration::from_secs(180);

pub fn err_chain(e: &dyn std::error::Error) -> String {
    let mut s = e.to_string();
    let mut src = e.source();
    while let Some(inner) = src {
        s.push_str(&format!(" ← {inner}"));
        src = inner.source();
    }
    s
}

pub async fn resolve_host(host: &str) -> Result<Vec<SocketAddr>, String> {
    if let Ok(map) = DNS_CACHE.lock() {
        if let Some((addrs, at)) = map.get(host) {
            if at.elapsed() < CLIENT_TTL {
                return Ok(addrs.clone());
            }
        }
    }

    let host_owned = host.to_string();
    let host_for_thread = host_owned.clone();
    let addrs: Vec<SocketAddr> =
        tokio::task::spawn_blocking(move || (host_for_thread.as_str(), 443u16).to_socket_addrs())
            .await
            .map_err(|e| format!("join: {e}"))?
            .map_err(|e| format!("DNS не смог разрешить «{host}»: {e}"))?
            .collect();

    if addrs.is_empty() {
        return Err(format!("DNS не вернул адресов для «{host}»"));
    }

    // IPv4 первым (стабильнее на большинстве сетей)
    let mut sorted = addrs;
    sorted.sort_by_key(|a| !a.is_ipv4());

    DNS_CACHE
        .lock()
        .map_err(|e| e.to_string())?
        .insert(host.to_string(), (sorted.clone(), Instant::now()));

    Ok(sorted)
}

/// Клиент с зафиксированным DNS-резолвом (обходит медленный GaiResolver внутри hyper)
pub async fn client_for(base: &str, force_refresh: bool) -> Result<reqwest::Client, String> {
    let host = extract_host(base);

    if !force_refresh {
        if let Ok(map) = CLIENTS.lock() {
            if let Some((c, at)) = map.get(&host) {
                if at.elapsed() < CLIENT_TTL {
                    return Ok(c.clone());
                }
            }
        }
    }

    let addrs = resolve_host(&host).await?;

    let client = reqwest::Client::builder()
        .resolve_to_addrs(&host, &addrs)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(30))
        .pool_idle_timeout(Duration::from_secs(20))
        .pool_max_idle_per_host(2)
        .user_agent("ProDazha/1.0 (+tauri)")
        .build()
        .map_err(|e| format!("Клиент: {e}"))?;

    CLIENTS
        .lock()
        .map_err(|e| e.to_string())?
        .insert(host, (client.clone(), Instant::now()));

    Ok(client)
}

/// Инвалидация кеша (DNS + клиент) — при сетевом сбое, чтобы ретрай пошёл по свежим адресам
pub fn invalidate(base: &str) {
    let host = extract_host(base);
    if let Ok(mut map) = CLIENTS.lock() {
        map.remove(&host);
    }
    if let Ok(mut map) = DNS_CACHE.lock() {
        map.remove(&host);
    }
}

fn extract_host(base: &str) -> String {
    base.trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or(base)
        .to_string()
}
