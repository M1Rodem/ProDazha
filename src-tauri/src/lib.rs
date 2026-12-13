use serde_json::Value;
use std::collections::HashMap;
use std::net::{SocketAddr, ToSocketAddrs};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;

/// База данных предметов EXBO (публичный репозиторий)
const GITHUB_DB: &str = "https://api.github.com/repos/EXBO-Studio/stalzone-database";
const GITHUB_RAW: &str = "https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main";
const BUNDLED_INDEX: &str = include_str!("../resources/items-index.json");

/// Адрес сервера ProDazha (кэш данных рынка, рекомендации цен, Pro-доступ).
/// Ключи и интеграции с источниками данных живут только на сервере.
const SERVER_URL: &str = "https://prodazha-api.staro.workers.dev";

/// Кеш DNS: хост → (адреса, время записи)
static DNS_CACHE: LazyLock<Mutex<HashMap<String, (Vec<SocketAddr>, Instant)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// Кеш HTTP-клиентов: хост → (Client, время записи). TTL — CDN меняет IP, нельзя пиниться вечно.
static CLIENTS: LazyLock<Mutex<HashMap<String, (reqwest::Client, Instant)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

const CLIENT_TTL: Duration = Duration::from_secs(180);

fn err_chain(e: &dyn std::error::Error) -> String {
    let mut s = e.to_string();
    let mut src = e.source();
    while let Some(inner) = src {
        s.push_str(" — причина: ");
        s.push_str(&inner.to_string());
        src = inner.source();
    }
    s
}

/// Свой DNS-резолвер с кешем (системный getaddrinfo в отдельном потоке).
/// Возвращает адреса, отсортированные IPv4-первым.
async fn resolve_host(host: &str) -> Result<Vec<SocketAddr>, String> {
    {
        let map = DNS_CACHE.lock().map_err(|e| e.to_string())?;
        if let Some((addrs, at)) = map.get(host) {
            if at.elapsed() < Duration::from_secs(600) {
                return Ok(addrs.clone());
            }
        }
    }

    let host_owned = host.to_string();
    let host_for_thread = host_owned.clone();
    let addrs: Vec<SocketAddr> = tokio::task::spawn_blocking(move || {
        (host_for_thread.as_str(), 443u16).to_socket_addrs()
    })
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
async fn client_for(base: &str, force_refresh: bool) -> Result<reqwest::Client, String> {
    let host = base
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or(base)
        .to_string();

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
        .user_agent("ProDaza/0.2 (+tauri)")
        .build()
        .map_err(|e| format!("Клиент: {e}"))?;

    CLIENTS
        .lock()
        .map_err(|e| e.to_string())?
        .insert(host, (client.clone(), Instant::now()));

    Ok(client)
}

/// Инвалидация кеша (DNS + клиент) — при сетевом сбое, чтобы ретрай пошёл по свежим адресам
fn invalidate(base: &str) {
    let host = base
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or(base)
        .to_string();
    if let Ok(mut map) = CLIENTS.lock() {
        map.remove(&host);
    }
    if let Ok(mut map) = DNS_CACHE.lock() {
        map.remove(&host);
    }
}

/// GET-запрос к серверу ProDazha.
/// endpoint — путь после базового URL, например "RU/auction/g35n/lots?limit=20".
/// Аутентификация (Pro-токен) добавляется сервером/будущими версиями; здесь только транспорт.
#[tauri::command]
async fn server_get(endpoint: String) -> Result<Value, String> {
    let url = format!(
        "{}/{}",
        SERVER_URL.trim_end_matches('/'),
        endpoint.trim_start_matches('/')
    );

    // до 3 попыток: при сетевом сбое инвалидируем DNS/клиент и пробуем заново
    let mut last_err = String::new();
    let mut resp = None;
    for attempt in 1..=3u8 {
        let client = match client_for(SERVER_URL, attempt > 1).await {
            Ok(c) => c,
            Err(e) => {
                last_err = e;
                break;
            }
        };

        match client.get(&url).send().await {
            Ok(r) => {
                resp = Some(r);
                break;
            }
            Err(e) => {
                last_err = err_chain(&e);
                invalidate(SERVER_URL);
                if attempt < 3 {
                    tokio::time::sleep(Duration::from_millis(400)).await;
                }
            }
        }
    }

    let resp = resp.ok_or_else(|| format!("Ошибка сети после 3 попыток: {last_err}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Ошибка чтения ответа: {}", err_chain(&e)))?;

    if !status.is_success() {
        let short: String = text.chars().take(300).collect();
        return Err(format!("API вернул {status}: {short}"));
    }

    serde_json::from_str(&text).map_err(|e| format!("Некорректный JSON: {e}"))
}

fn index_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Каталог данных: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create_dir_all: {e}"))?;
    Ok(dir.join("items-index.json"))
}

fn read_index(app: &tauri::AppHandle) -> Result<Value, String> {
    let path = index_path(app)?;
    if let Ok(raw) = std::fs::read_to_string(&path) {
        if let Ok(v) = serde_json::from_str::<Value>(&raw) {
            return Ok(v);
        }
    }
    serde_json::from_str(BUNDLED_INDEX).map_err(|e| format!("Базовый индекс: {e}"))
}

/// Каталог предметов: сохранённый индекс + встроенный (сохранённый перекрывает)
#[tauri::command]
fn load_items_index(app: tauri::AppHandle) -> Result<Value, String> {
    read_index(&app)
}

/// Обновляет индекс предметов с GitHub: дерево файлов → докачка новых JSON → слияние.
#[tauri::command]
async fn update_items_index(app: tauri::AppHandle) -> Result<Value, String> {
    let client = client_for("https://api.github.com", false).await?;

    let tree: Value = client
        .get(format!("{GITHUB_DB}/git/trees/main?recursive=1"))
        .send()
        .await
        .map_err(|e| format!("GitHub дерево: {}", err_chain(&e)))?
        .json()
        .await
        .map_err(|e| format!("GitHub дерево JSON: {e}"))?;

    let paths: Vec<String> = tree["tree"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|t| t["path"].as_str())
                .filter(|p| {
                    // ru/items/<category>/<id>.json — только верхний уровень категории
                    let b = p.as_bytes();
                    p.starts_with("ru/items/")
                        && p.ends_with(".json")
                        && b.iter().filter(|c| **c == b'/').count() == 3
                })
                .map(|p| p.to_string())
                .collect()
        })
        .unwrap_or_default();

    if paths.is_empty() {
        return Err("GitHub вернул пустое дерево (лимит запросов?)".into());
    }

    let current = read_index(&app)?;
    let have: Vec<String> = current["items"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|x| x["i"].as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let have_set: std::collections::HashSet<&str> = have.iter().map(|s| s.as_str()).collect();

    let missing: Vec<&String> = paths
        .iter()
        .filter(|p| {
            let id = p.rsplit('/').next().unwrap_or("").trim_end_matches(".json");
            !have_set.contains(id)
        })
        .take(500)
        .collect();

    let mut items: Vec<Value> = current["items"].as_array().cloned().unwrap_or_default();
    let mut added = 0usize;

    for p in &missing {
        let id = p.rsplit('/').next().unwrap_or("").trim_end_matches(".json");
        let url = format!("{GITHUB_RAW}/{p}");
        let resp = match client.get(&url).send().await {
            Ok(r) => r,
            Err(_) => continue,
        };
        let Ok(text) = resp.text().await else { continue };
        let Ok(v) = serde_json::from_str::<Value>(&text) else { continue };
        let name = &v["name"];
        let ru = name["lines"]["ru"].as_str().unwrap_or("").trim().to_string();
        if ru.is_empty() {
            continue;
        }
        let category = p
            .trim_start_matches("ru/items/")
            .split('/')
            .next()
            .unwrap_or("other")
            .to_string();
        items.push(serde_json::json!({
            "i": v["id"].as_str().unwrap_or(id),
            "c": category,
            "n": ru,
            "e": name["lines"]["en"].as_str().unwrap_or(""),
            "k": v["color"].as_str().unwrap_or(""),
        }));
        added += 1;
    }

    items.sort_by(|a, b| {
        let an = a["n"].as_str().unwrap_or("").to_lowercase();
        let bn = b["n"].as_str().unwrap_or("").to_lowercase();
        an.cmp(&bn)
    });

    let out = serde_json::json!({
        "v": 1,
        "realm": "ru",
        "updated": chrono_now(),
        "items": items,
    });

    let path = index_path(&app)?;
    let pretty = out.to_string();
    std::fs::write(&path, pretty).map_err(|e| format!("Сохранение индекса: {e}"))?;

    Ok(serde_json::json!({ "added": added, "total": items.len(), "index": out }))
}

fn chrono_now() -> String {
    // без внешних крейтов: метка времени через SystemTime
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix:{secs}")
}

/// Служебные команды автоматизации убраны — приложение чистое.
/// Служебные константы апдейтера
const UPDATE_REPO: &str = "M1Rodem/ProDazha";

fn version_gt(a: &str, b: &str) -> bool {
    let parse = |s: &str| -> Vec<u64> {
        s.trim()
            .trim_start_matches('v')
            .split('.')
            .map(|p| p.trim().parse::<u64>().unwrap_or(0))
            .collect()
    };
    let a = parse(a);
    let b = parse(b);
    for i in 0..3 {
        let av = a.get(i).copied().unwrap_or(0);
        let bv = b.get(i).copied().unwrap_or(0);
        if av != bv {
            return av > bv;
        }
    }
    false
}

/// Проверка последнего релиза на GitHub
#[tauri::command]
async fn updater_check(
    current_version: String,
    token: Option<String>,
) -> Result<Value, String> {
    let url = format!("https://api.github.com/repos/{UPDATE_REPO}/releases/latest");
    let client = reqwest::Client::new();
    let mut req = client
        .get(&url)
        .header("User-Agent", "ProDazha-Updater")
        .header("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(20));

    let token = token.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
    if let Some(t) = &token {
        req = req.header("Authorization", format!("Bearer {t}"));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Ошибка сети: {}", err_chain(&e)))?;

    let status = resp.status();
    if !status.is_success() {
        if status.as_u16() == 404 {
            return Err("GitHub вернул 404: релизов нет или репозиторий приватный — вписать токен в настройках".into());
        }
        return Err(format!("GitHub вернул {status}"));
    }

    let json: Value = resp.json().await.map_err(|e| format!("JSON: {e}"))?;
    let tag = json["tag_name"]
        .as_str()
        .unwrap_or("")
        .trim_start_matches('v')
        .to_string();
    let name = json["name"].as_str().unwrap_or("").to_string();
    let notes = json["body"].as_str().unwrap_or("").to_string();
    let download_url = json["assets"]
        .as_array()
        .and_then(|assets| {
            assets
                .iter()
                .find(|a| {
                    a["name"]
                        .as_str()
                        .map(|n| n.ends_with("x64-setup.exe"))
                        .unwrap_or(false)
                })
                .and_then(|a| a["browser_download_url"].as_str())
                .map(|s| s.to_string())
        });

    let update_available = version_gt(&tag, &current_version);

    Ok(serde_json::json!({
        "current": current_version,
        "latest": tag,
        "update_available": update_available,
        "release_name": name,
        "notes": notes,
        "download_url": download_url,
        "asset_found": download_url.is_some(),
    }))
}

/// Скачать установщик релиза и запустить тихую установку; приложение закроется
#[tauri::command]
async fn updater_install(
    app: tauri::AppHandle,
    url: String,
    token: Option<String>,
) -> Result<String, String> {
    let client = reqwest::Client::new();
    let mut req = client
        .get(&url)
        .header("User-Agent", "ProDazha-Updater")
        .timeout(Duration::from_secs(300));

    let token = token.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
    if let Some(t) = &token {
        req = req.header("Authorization", format!("Bearer {t}"));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Ошибка скачивания: {}", err_chain(&e)))?;

    if !resp.status().is_success() {
        return Err(format!("Скачивание: GitHub вернул {}", resp.status()));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Чтение: {}", err_chain(&e)))?;

    if bytes.len() < 100_000 {
        return Err("Файл подозрительно мал — скачивание не удалось".into());
    }

    let path = std::env::temp_dir().join("prodazha-update-setup.exe");
    std::fs::write(&path, &bytes).map_err(|e| format!("Сохранение: {e}"))?;

    // тихая установка NSIS: /S — без вопросов, /R — запустить приложение после установки
    std::process::Command::new(&path)
        .arg("/S")
        .arg("/R")
        .spawn()
        .map_err(|e| format!("Запуск установщика: {e}"))?;

    // дать фронту секунду показать сообщение, затем закрыть приложение
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(1500)).await;
        app2.exit(0);
    });

    Ok("launched".into())
}

/// Служебная инъекция удалена — апдейтер работает через публичный GitHub Releases.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            server_get,
            load_items_index,
            update_items_index,
            updater_check,
            updater_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
