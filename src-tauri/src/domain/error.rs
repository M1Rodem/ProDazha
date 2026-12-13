//! Типизированные ошибки ядра. На границе с фронтендом конвертируются в String.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum UpdaterError {
    #[error("Ошибка сети: {0}")]
    Network(String),

    #[error("GitHub вернул {0}")]
    Status(String),

    #[error("GitHub вернул 404: релизов нет или репозиторий приватный")]
    NoReleases,

    #[error("JSON: {0}")]
    Json(String),

    #[error("Скачивание: {0}")]
    Download(String),

    #[error("Чтение: {0}")]
    Read(String),

    #[error("Файл подозрительно мал — скачивание не удалось")]
    SuspiciousFile,

    #[error("Сохранение: {0}")]
    Save(String),

    #[error("Запуск установщика: {0}")]
    Spawn(String),
}

impl From<UpdaterError> for String {
    fn from(e: UpdaterError) -> Self {
        e.to_string()
    }
}
