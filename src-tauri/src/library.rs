//! Saved playlists and their download settings, stored in SQLite.

use chrono::Utc;
use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode};
use sqlx::{FromRow, SqlitePool};

#[derive(Serialize, FromRow, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Playlist {
    pub id: i64,
    pub url: String,
    pub owner: String,
    pub playlist_name: String,
    pub last_update: String,
    pub output_extension: String,
    pub output_path: String,
}

#[derive(Clone)]
pub struct Library {
    pool: SqlitePool,
}

fn now() -> String {
    Utc::now().format("%Y-%m-%dT%H:%M:%S%.fZ").to_string()
}

impl Library {
    pub async fn open(path: &str) -> sqlx::Result<Self> {
        let options = SqliteConnectOptions::new()
            .filename(path)
            .journal_mode(SqliteJournalMode::Wal)
            .foreign_keys(true)
            .create_if_missing(true);
        Self::with_pool(SqlitePool::connect_with(options).await?).await
    }

    #[cfg(test)]
    async fn in_memory() -> Self {
        // a single connection: every in-memory connection is its own database
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        Self::with_pool(pool).await.unwrap()
    }

    async fn with_pool(pool: SqlitePool) -> sqlx::Result<Self> {
        sqlx::query(
            "CREATE TABLE IF NOT EXISTS downloading_profiles (
                id               INTEGER PRIMARY KEY AUTOINCREMENT,
                output_extension TEXT NOT NULL,
                output_path      TEXT NOT NULL
            )",
        )
        .execute(&pool)
        .await?;

        sqlx::query(
            "CREATE TABLE IF NOT EXISTS playlists (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                url             TEXT NOT NULL,
                owner           TEXT NOT NULL,
                playlist_name   TEXT NOT NULL,
                last_update     TEXT NOT NULL,
                profile_id      INTEGER NOT NULL,
                FOREIGN KEY (profile_id) REFERENCES downloading_profiles (id) ON DELETE CASCADE ON UPDATE CASCADE
            )",
        )
        .execute(&pool)
        .await?;

        Ok(Self { pool })
    }

    pub async fn all(&self) -> sqlx::Result<Vec<Playlist>> {
        sqlx::query_as(
            "SELECT p.id, p.url, p.owner, p.playlist_name, p.last_update,
                    d.output_extension, d.output_path
             FROM playlists p JOIN downloading_profiles d ON d.id = p.profile_id",
        )
        .fetch_all(&self.pool)
        .await
    }

    pub async fn get(&self, id: i64) -> sqlx::Result<Playlist> {
        sqlx::query_as(
            "SELECT p.id, p.url, p.owner, p.playlist_name, p.last_update,
                    d.output_extension, d.output_path
             FROM playlists p JOIN downloading_profiles d ON d.id = p.profile_id
             WHERE p.id = ?",
        )
        .bind(id)
        .fetch_one(&self.pool)
        .await
    }

    pub async fn add(
        &self,
        url: &str,
        owner: &str,
        name: &str,
        extension: &str,
        path: &str,
    ) -> sqlx::Result<Playlist> {
        let mut tx = self.pool.begin().await?;
        let profile_id = sqlx::query(
            "INSERT INTO downloading_profiles (output_extension, output_path) VALUES (?, ?)",
        )
        .bind(extension)
        .bind(path)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        let id = sqlx::query(
            "INSERT INTO playlists (url, owner, playlist_name, last_update, profile_id)
             VALUES (?, ?, ?, ?, ?)",
        )
        .bind(url)
        .bind(owner)
        .bind(name)
        .bind(now())
        .bind(profile_id)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();
        tx.commit().await?;

        self.get(id).await
    }

    pub async fn update_settings(
        &self,
        id: i64,
        extension: &str,
        path: &str,
    ) -> sqlx::Result<Playlist> {
        sqlx::query(
            "UPDATE downloading_profiles SET output_extension = ?, output_path = ?
             WHERE id = (SELECT profile_id FROM playlists WHERE id = ?)",
        )
        .bind(extension)
        .bind(path)
        .bind(id)
        .execute(&self.pool)
        .await?;
        self.get(id).await
    }

    pub async fn mark_updated(&self, id: i64) -> sqlx::Result<Playlist> {
        sqlx::query("UPDATE playlists SET last_update = ? WHERE id = ?")
            .bind(now())
            .bind(id)
            .execute(&self.pool)
            .await?;
        self.get(id).await
    }

    pub async fn remove(&self, id: i64) -> sqlx::Result<()> {
        let mut tx = self.pool.begin().await?;
        let profile_id: Option<i64> =
            sqlx::query_scalar("SELECT profile_id FROM playlists WHERE id = ?")
                .bind(id)
                .fetch_optional(&mut *tx)
                .await?;
        sqlx::query("DELETE FROM playlists WHERE id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM downloading_profiles WHERE id = ?")
            .bind(profile_id)
            .execute(&mut *tx)
            .await?;
        tx.commit().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn settings_are_updated_on_the_right_playlist() {
        let library = Library::in_memory().await;
        // an orphan profile shifts profile ids away from playlist ids
        sqlx::query("INSERT INTO downloading_profiles (output_extension, output_path) VALUES ('wav', 'x')")
            .execute(&library.pool)
            .await
            .unwrap();
        let a = library.add("u1", "o", "A", "mp3", "a").await.unwrap();
        let b = library.add("u2", "o", "B", "mp3", "b").await.unwrap();

        let b = library.update_settings(b.id, "flac", "c").await.unwrap();
        assert_eq!((b.output_extension.as_str(), b.output_path.as_str()), ("flac", "c"));
        assert_eq!(library.get(a.id).await.unwrap().output_extension, "mp3");
    }

    #[tokio::test]
    async fn removing_a_playlist_keeps_the_others() {
        let library = Library::in_memory().await;
        let a = library.add("u1", "o", "A", "mp3", "a").await.unwrap();
        let b = library.add("u2", "o", "B", "mp3", "b").await.unwrap();
        library.remove(a.id).await.unwrap();
        let left = library.all().await.unwrap();
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].id, b.id);
    }
}
