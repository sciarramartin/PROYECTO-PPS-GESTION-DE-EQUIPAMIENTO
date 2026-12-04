/**
 * Backup consistente de la base SQLite usando la API nativa de Node.
 *
 * Uso:
 *   npm run backup
 *
 * Variables:
 *   DB_PATH      Ruta de la base (por defecto ../../database/clinica_biomedico.sqlite)
 *   BACKUP_DIR   Carpeta destino (por defecto <dir de DB>/backups)
 *
 * Conserva los últimos 14 backups. Para recuperar, detené el backend,
 * reemplazá el archivo por el backup y volvé a iniciar.
 */
import { DatabaseSync, backup } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, '../../database/clinica_biomedico.sqlite');
const dbPath = process.env.DB_PATH || defaultDbPath;

if (!fs.existsSync(dbPath)) {
  console.error(`[backup] No existe la base en ${dbPath}`);
  process.exit(1);
}

const backupDir = process.env.BACKUP_DIR || path.join(path.dirname(dbPath), 'backups');
fs.mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(backupDir, `clinica_biomedico-${stamp}.sqlite`);

const source = new DatabaseSync(dbPath, { readOnly: true });
try {
  const pages = await backup(source, target);
  console.log(`[backup] OK -> ${target} (${pages} páginas)`);
} catch (error) {
  console.error('[backup] Error:', error);
  process.exitCode = 1;
} finally {
  source.close();
}

// Rotación simple: conservar los últimos 14 archivos.
try {
  const files = fs
    .readdirSync(backupDir)
    .filter((file) => file.startsWith('clinica_biomedico-') && file.endsWith('.sqlite'))
    .sort();

  for (const old of files.slice(0, Math.max(0, files.length - 14))) {
    fs.rmSync(path.join(backupDir, old), { force: true });
  }
} catch {
  // La rotación no debe hacer fallar el backup.
}
