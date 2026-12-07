import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openStore(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const mediaDirectory = resolve(directory, 'media');
  mkdirSync(mediaDirectory, { recursive: true, mode: 0o700 });

  const database = new DatabaseSync(resolve(directory, 'theatre.sqlite'));
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      album TEXT NOT NULL,
      size INTEGER NOT NULL,
      created INTEGER NOT NULL
    );
  `);

  const readSetting = database.prepare('SELECT value FROM settings WHERE key = ?');
  const writeSetting = database.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value
  `);
  const listMedia = database.prepare('SELECT * FROM media ORDER BY created DESC');
  const fetchMedia = database.prepare('SELECT * FROM media WHERE id = ?');
  const insertMedia = database.prepare(`
    INSERT INTO media (id, name, type, album, size, created) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const updateMedia = database.prepare('UPDATE media SET album = ? WHERE id = ?');
  const deleteMedia = database.prepare('DELETE FROM media WHERE id = ?');
  const renameAlbum = database.prepare('UPDATE media SET album = ? WHERE album = ?');

  return {
    mediaDirectory,
    get(key) {
      const row = readSetting.get(key);
      return row ? JSON.parse(row.value) : undefined;
    },
    set(key, value) {
      writeSetting.run(key, JSON.stringify(value));
    },
    listMedia() {
      return listMedia.all();
    },
    getMedia(id) {
      return fetchMedia.get(id);
    },
    addMedia({ id, name, type, album, size, created }) {
      insertMedia.run(id, name, type, album, size, created);
    },
    moveMedia(id, album) {
      return updateMedia.run(album, id).changes > 0;
    },
    deleteMedia(id) {
      return deleteMedia.run(id).changes > 0;
    },
    renameAlbum(from, to) {
      return renameAlbum.run(to, from).changes;
    },
    close() {
      database.close();
    },
  };
}
