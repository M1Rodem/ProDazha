//! Конфигурация: адреса внешних сервисов. Секретов здесь нет и быть не должно.

/// Адрес сервера ProDazha (кэш данных рынка, рекомендации цен, Pro-доступ).
pub const SERVER_URL: &str = "https://prodazha-api.staro.workers.dev";

/// Публичная база предметов EXBO (каталог и иконки).
pub const GITHUB_DB: &str = "https://api.github.com/repos/EXBO-Studio/stalzone-database";
pub const GITHUB_RAW: &str = "https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main";
