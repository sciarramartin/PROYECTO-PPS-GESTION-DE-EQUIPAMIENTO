/**
 * Seed de la base SQLite para CPVS Biomédico.
 *
 * Uso:
 *   node scripts/seed.mjs            -> crea la DB solo si no existe / está vacía
 *   node scripts/seed.mjs --force    -> borra y recrea la DB
 *
 * En Render se ejecuta automáticamente con `npm start` (prestart) y apunta a
 * DB_PATH=/data/clinica_biomedico.sqlite.
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, '../../database/clinica_biomedico.sqlite');
const dbPath = process.env.DB_PATH || defaultDbPath;
const force = process.argv.includes('--force');

function log(message) {
  console.log(`[seed] ${message}`);
}

function removeIfExists(filePath) {
  for (const suffix of ['', '-wal', '-shm']) {
    const target = `${filePath}${suffix}`;
    if (fs.existsSync(target)) fs.rmSync(target, { force: true });
  }
}

function hasSeedData(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const db = new DatabaseSync(filePath);
  try {
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'equipos_biomedicos'")
      .get();
    if (!table) return false;
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM equipos_biomedicos').get();
    return Number(row?.cnt || 0) > 0;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

if (force) {
  log(`--force: eliminando base existente en ${dbPath}`);
  removeIfExists(dbPath);
} else if (hasSeedData(dbPath)) {
  log(`Base existente con datos en ${dbPath}. No se vuelve a sembrar.`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

const schema = `
CREATE TABLE IF NOT EXISTS sucursales (
    id_sucursal INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL,
    direccion TEXT,
    internados INTEGER DEFAULT 0,
    baja TEXT
);

CREATE TABLE IF NOT EXISTS depositos (
    id_depositos INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS Sector (
    sector INTEGER PRIMARY KEY,
    nombre TEXT,
    id_sucursal INTEGER REFERENCES sucursales(id_sucursal)
);

CREATE TABLE IF NOT EXISTS tipo_habitacion (
    tipo_habitacion INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habitaciones (
    nro_habitacion INTEGER NOT NULL,
    cama TEXT NOT NULL,
    tipo_habitacion INTEGER REFERENCES tipo_habitacion(tipo_habitacion),
    sector INTEGER REFERENCES Sector(sector),
    ubicacion TEXT,
    descripcion TEXT,
    baja TEXT,
    oxigeno TEXT,
    PRIMARY KEY (nro_habitacion, cama, sector)
);

CREATE TABLE IF NOT EXISTS articulos (
    articulo INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL,
    stock TEXT DEFAULT 'S',
    categoria TEXT DEFAULT 'OTRO',
    baja TEXT
);

CREATE TABLE IF NOT EXISTS usuarios (
    id_usuarios INTEGER PRIMARY KEY AUTOINCREMENT,
    login_name TEXT NOT NULL,
    clave TEXT,
    nombre TEXT,
    email TEXT,
    activo TEXT DEFAULT 'S',
    rol TEXT DEFAULT 'SUPERVISOR_AREA'
);

CREATE TABLE IF NOT EXISTS ubicaciones (
    id_ubicacion INTEGER PRIMARY KEY AUTOINCREMENT,
    id_sucursal INTEGER NOT NULL REFERENCES sucursales(id_sucursal),
    nombre TEXT NOT NULL,
    tipo_ubicacion TEXT NOT NULL CHECK (tipo_ubicacion IN ('HABITACION', 'DEPOSITO', 'SERVICIO', 'TALLER')),
    sector_piso TEXT,
    id_deposito_legacy INTEGER REFERENCES depositos(id_depositos),
    nro_habitacion_legacy INTEGER,
    cama_legacy TEXT,
    sector_legacy INTEGER,
    activo INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS equipos_biomedicos (
    id_equipo INTEGER PRIMARY KEY AUTOINCREMENT,
    articulo_id INTEGER NOT NULL REFERENCES articulos(articulo),
    numero_serie TEXT NOT NULL UNIQUE,
    numero_sticker TEXT,
    codigo_qr TEXT NOT NULL UNIQUE,
    estado_operativo TEXT NOT NULL CHECK (estado_operativo IN ('DISPONIBLE', 'EN_USO', 'PENDIENTE_TALLER', 'EN_MANTENIMIENTO', 'DE_BAJA')) DEFAULT 'DISPONIBLE',
    deposito_propietario_id INTEGER NOT NULL REFERENCES depositos(id_depositos),
    ubicacion_actual_id INTEGER NOT NULL REFERENCES ubicaciones(id_ubicacion),
    habilitado_ministerio INTEGER NOT NULL DEFAULT 1,
    es_propio INTEGER NOT NULL DEFAULT 1,
    propietario_tercero TEXT,
    cuit_tercero TEXT,
    motivo_baja TEXT,
    fecha_baja TEXT,
    ultimo_service_fecha TEXT,
    proximo_service_fecha TEXT,
    tipo_ultimo_mantenimiento TEXT CONSTRAINT ck_equipos_tipo_ultimo_mant CHECK (tipo_ultimo_mantenimiento IS NULL OR tipo_ultimo_mantenimiento IN ('PREVENTIVO', 'CORRECTIVO')),
    frecuencia_service_dias INTEGER CONSTRAINT ck_equipos_frecuencia_service CHECK (frecuencia_service_dias IS NULL OR frecuencia_service_dias > 0),
    creado_el TEXT DEFAULT CURRENT_TIMESTAMP,
    actualizado_el TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS movimientos_equipos (
    id_movimiento INTEGER PRIMARY KEY AUTOINCREMENT,
    id_equipo INTEGER NOT NULL REFERENCES equipos_biomedicos(id_equipo),
    ubicacion_origen_id INTEGER NOT NULL REFERENCES ubicaciones(id_ubicacion),
    ubicacion_destino_id INTEGER NOT NULL REFERENCES ubicaciones(id_ubicacion),
    ubicacion_retorno_id INTEGER REFERENCES ubicaciones(id_ubicacion),
    fecha_salida TEXT DEFAULT CURRENT_TIMESTAMP,
    fecha_retorno_estimada TEXT,
    fecha_retorno_real TEXT,
    desinfeccion_realizada INTEGER DEFAULT 0,
    usuario_envia_id INTEGER REFERENCES usuarios(id_usuarios),
    usuario_recibe_id INTEGER REFERENCES usuarios(id_usuarios),
    estado_movimiento TEXT NOT NULL CHECK (estado_movimiento IN ('EN_CURSO', 'DEVUELTO', 'RECLAMADO')) DEFAULT 'EN_CURSO',
    observaciones TEXT
);

CREATE TABLE IF NOT EXISTS mantenimientos_equipos (
    id_mantenimiento INTEGER PRIMARY KEY AUTOINCREMENT,
    id_equipo INTEGER NOT NULL REFERENCES equipos_biomedicos(id_equipo),
    estado_orden TEXT NOT NULL DEFAULT 'REPORTADA'
      CONSTRAINT ck_mantenimientos_estado CHECK (estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION', 'CERRADA', 'ANULADA')),
    criticidad TEXT CONSTRAINT ck_mantenimientos_criticidad CHECK (criticidad IS NULL OR criticidad IN ('CRITICA', 'NORMAL')),
    tipo_mantenimiento TEXT NOT NULL DEFAULT 'CORRECTIVO'
      CONSTRAINT ck_mantenimientos_tipo_mant CHECK (tipo_mantenimiento IN ('PREVENTIVO', 'CORRECTIVO')),
    falla_codigo TEXT,
    falla_declarada TEXT NOT NULL,
    fecha_reporte TEXT NOT NULL,
    usuario_reporta_id INTEGER NOT NULL REFERENCES usuarios(id_usuarios),
    ubicacion_origen_id INTEGER REFERENCES ubicaciones(id_ubicacion),
    tipo_taller TEXT CONSTRAINT ck_mantenimientos_tipo CHECK (tipo_taller IS NULL OR tipo_taller IN ('INTERNO', 'EXTERNO')),
    id_proveedor INTEGER,
    proveedor_externo TEXT,
    numero_remito_externo TEXT,
    motivo_excepcion_remito TEXT,
    libro_servicio_id INTEGER REFERENCES ubicaciones(id_ubicacion),
    numero_acta_papel TEXT,
    fecha_envio TEXT,
    usuario_entrego_id INTEGER REFERENCES usuarios(id_usuarios),
    motivo_demora TEXT,
    fecha_ultimo_recordatorio TEXT,
    fecha_reclamo TEXT,
    nota_reclamo TEXT,
    fecha_devolucion TEXT,
    numero_serie_devuelto TEXT,
    inconsistencia_serie INTEGER NOT NULL DEFAULT 0,
    serie_intento_fallido TEXT,
    fecha_inconsistencia TEXT,
    motivo_excepcion_serie TEXT,
    usuario_recibio_id INTEGER REFERENCES usuarios(id_usuarios),
    resultado TEXT CONSTRAINT ck_mantenimientos_resultado CHECK (resultado IS NULL OR resultado IN ('REPARADO', 'IRREPARABLE')),
    fecha_cierre TEXT,
    observaciones TEXT
);

CREATE TABLE IF NOT EXISTS tipos_equipo (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1,
    creado_el TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS auditoria_cambios (
    id_auditoria INTEGER PRIMARY KEY AUTOINCREMENT,
    entidad TEXT NOT NULL,
    entidad_id INTEGER,
    accion TEXT NOT NULL CHECK (accion IN ('INSERT', 'UPDATE', 'SOFT_DELETE', 'RESTORE', 'DELETE', 'STATUS_CHANGE', 'LOGIN')),
    usuario_id INTEGER,
    usuario_nombre TEXT,
    datos_anteriores TEXT,
    datos_nuevos TEXT,
    motivo TEXT,
    correlation_id TEXT,
    creado_el TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE VIEW IF NOT EXISTS vw_sincronizacion_camas AS
SELECT
    s.id_sucursal,
    sec.nombre || ' - Hab. ' || h.nro_habitacion || ' Cama ' || h.cama AS nombre_ubicacion,
    'HABITACION' AS tipo_ubicacion,
    sec.nombre AS sector_piso,
    h.nro_habitacion AS nro_habitacion_legacy,
    h.cama AS cama_legacy,
    h.sector AS sector_legacy
FROM habitaciones h
INNER JOIN Sector sec ON h.sector = sec.sector
LEFT JOIN sucursales s ON sec.id_sucursal = s.id_sucursal
WHERE h.baja IS NULL;

CREATE INDEX IF NOT EXISTS IX_equipos_ubicacion ON equipos_biomedicos (ubicacion_actual_id, estado_operativo);
CREATE INDEX IF NOT EXISTS IX_equipos_sticker ON equipos_biomedicos (numero_sticker);
CREATE INDEX IF NOT EXISTS IX_movimientos_equipo_estado ON movimientos_equipos (id_equipo, estado_movimiento);
`;

db.exec(schema);

const insert = (sql, rows) => {
  const stmt = db.prepare(sql);
  for (const row of rows) stmt.run(...row);
};

try {
  db.exec('BEGIN;');

  insert('INSERT INTO sucursales (id_sucursal, nombre, direccion, internados, baja) VALUES (?, ?, ?, ?, ?)', [
    [1, 'Sede Central', 'Naciones Unidas 984, Córdoba', 1, null],
    [2, 'Sede Norte', 'Av. Rafael Núñez 5200, Córdoba', 0, null],
    [3, 'Sede Ruta 20', 'Fuerza Aérea Argentina 2800, Córdoba', 0, null],
  ]);

  insert('INSERT INTO depositos (id_depositos, nombre) VALUES (?, ?)', [
    [1, 'UTI Adultos'],
    [2, 'Terapia Pediátrica (UTIP)'],
    [3, 'Neonatología (UTIN)'],
    [4, 'Quirófanos Centrales'],
    [5, 'Guardia Central y Shockroom'],
    [6, 'Taller / Mantenimiento'],
    [7, 'Oncología y Quimioterapia'],
  ]);

  insert('INSERT INTO articulos (articulo, nombre, stock, categoria, baja) VALUES (?, ?, ?, ?, ?)', [
    [1001, 'Bomba de Infusión Continua LEXX', 'S', 'BOMBA_INFUSION', null],
    [1002, 'Bomba de Infusión Volumétrica Mindray BeneFusion', 'S', 'BOMBA_INFUSION', null],
    [2001, 'Respirador Volumétrico Neumovent Graph TS', 'S', 'RESPIRADOR', null],
    [2002, 'Respirador Volumétrico Leistung Luft 3', 'S', 'RESPIRADOR', null],
    [3001, 'Monitor Multiparamétrico Mindray uMEC12', 'S', 'MONITOR', null],
    [4001, 'Cardiodesfibrilador Nihon Kohden CardioLife', 'S', 'DESFIBRILADOR', null],
  ]);

  insert('INSERT INTO usuarios (id_usuarios, login_name, clave, nombre, email, activo, rol) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    [1, 'alejandra', '1234', 'Alejandra - Gestión Equipamiento', 'alejandra.equipos@cpvs.com.ar', 'S', 'ADMIN'],
    [2, 'guardia24', '1234', 'Supervisor General de Guardia', 'supervision.guardia@cpvs.com.ar', 'S', 'SUPERVISOR_GENERAL'],
    [3, 'pbassi', '1234', 'Lic. Pablo Bassi - Sistemas', 'pablo.bassi@cpvs.com.ar', 'S', 'TECNICO'],
    [4, 'sup_uti', '1234', 'Lic. Enfermería - Jefe UTI', 'uti.enfermeria@cpvs.com.ar', 'S', 'SUPERVISOR_AREA'],
  ]);

  insert('INSERT INTO Sector (sector, nombre, id_sucursal) VALUES (?, ?, ?)', [
    [101, 'Piso 1 - Internación General', 1],
    [201, 'Piso 2 - Quirúrgica', 1],
    [301, 'Piso 3 - Cuidados Especiales', 1],
  ]);

  insert('INSERT INTO tipo_habitacion (tipo_habitacion, nombre) VALUES (?, ?)', [[1, 'Habitación Doble Estándar']]);

  const camas = [
    [101, 'A', 1, 101, 'Piso 1 - Hab. 101 Cama A', 'Ala Médica', null, 'S'],
    [101, 'B', 1, 101, 'Piso 1 - Hab. 101 Cama B', 'Ala Médica', null, 'S'],
    [102, 'A', 1, 101, 'Piso 1 - Hab. 102 Cama A', 'Ala Médica', null, 'S'],
    [102, 'B', 1, 101, 'Piso 1 - Hab. 102 Cama B', 'Ala Médica', null, 'S'],
    [201, 'A', 1, 201, 'Piso 2 - Hab. 201 Cama A', 'Ala Quirúrgica', null, 'S'],
    [201, 'B', 1, 201, 'Piso 2 - Hab. 201 Cama B', 'Ala Quirúrgica', null, 'S'],
    [205, 'A', 1, 201, 'Piso 2 - Hab. 205 Cama A', 'Ala Quirúrgica', null, 'S'],
    [214, 'A', 1, 201, 'Piso 2 - Hab. 214 Cama A', 'Ala Quirúrgica', null, 'S'],
    [301, 'A', 1, 301, 'Piso 3 - Hab. 301 Cama A', 'Especialidades', null, 'S'],
    [305, 'B', 1, 301, 'Piso 3 - Hab. 305 Cama B', 'Especialidades', null, 'S'],
  ];
  insert('INSERT INTO habitaciones VALUES (?, ?, ?, ?, ?, ?, ?, ?)', camas);

  const serviciosUbic = [
    [1, 'UTI Adultos (Piso 1)', 'SERVICIO', 'Planta 1', 1],
    [2, 'Terapia Pediátrica UTIP', 'SERVICIO', 'Planta 2', 2],
    [3, 'Neonatología UTIN', 'SERVICIO', 'Planta 2', 3],
    [4, 'Quirófanos Centrales', 'SERVICIO', 'Subsuelo', 4],
    [5, 'Guardia Central y Shockroom', 'SERVICIO', 'Planta Baja', 5],
    [6, 'Taller / Mantenimiento', 'TALLER', 'Subsuelo Técnico', 6],
    [7, 'Oncología y Quimioterapia', 'SERVICIO', 'Planta 3', 7],
  ];
  for (const [, nombre, tipo, piso, deposito] of serviciosUbic) {
    db.prepare(
      `INSERT INTO ubicaciones (id_sucursal, nombre, tipo_ubicacion, sector_piso, id_deposito_legacy, activo)
       VALUES (1, ?, ?, ?, ?, 1)`
    ).run(nombre, tipo, piso, deposito);
  }

  for (const c of camas) {
    const nombreUb = `${c[4]} (${c[5]})`;
    db.prepare(
      `INSERT INTO ubicaciones (id_sucursal, nombre, tipo_ubicacion, sector_piso, nro_habitacion_legacy, cama_legacy, sector_legacy, activo)
       VALUES (1, ?, 'HABITACION', ?, ?, ?, ?, 1)`
    ).run(nombreUb, c[5], c[0], c[1], c[3]);
  }

  // 42 bombas de infusión: 32 LEXX + 10 Mindray
  for (let i = 1; i <= 32; i += 1) {
    let depProp = 1;
    let ubAct = 1;
    let estado = 'DISPONIBLE';

    if (i >= 9 && i <= 11) {
      depProp = 1;
      ubAct = 7 + (i - 8);
      estado = 'EN_USO';
    } else if (i === 12) {
      depProp = 1;
      ubAct = 6;
      estado = 'EN_MANTENIMIENTO';
    } else if (i >= 13 && i <= 18) {
      depProp = 2;
      ubAct = 2;
      estado = 'DISPONIBLE';
    } else if (i >= 19 && i <= 21) {
      depProp = 2;
      ubAct = 11 + (i - 19);
      estado = 'EN_USO';
    } else if (i === 22) {
      depProp = 2;
      ubAct = 6;
      estado = 'EN_MANTENIMIENTO';
    } else if (i >= 23 && i <= 29) {
      depProp = 3;
      ubAct = 3;
      estado = 'DISPONIBLE';
    } else if (i >= 30) {
      depProp = 3;
      ubAct = 14 + (i - 30);
      estado = 'EN_USO';
    }

    db.prepare(
      `INSERT INTO equipos_biomedicos
       (articulo_id, numero_serie, numero_sticker, codigo_qr, estado_operativo, deposito_propietario_id, ubicacion_actual_id, habilitado_ministerio, es_propio)
       VALUES (1001, ?, ?, ?, ?, ?, ?, 1, 1)`
    ).run(`LX-2024-${String(i).padStart(3, '0')}`, String(i), `QR-LEXX-${String(i).padStart(3, '0')}-CPVS`, estado, depProp, ubAct);
  }

  for (let i = 33; i <= 42; i += 1) {
    const depProp = i <= 36 ? 4 : 5;
    const estado = i === 40 ? 'EN_USO' : 'DISPONIBLE';
    const ubAct = i === 40 ? 17 : depProp;
    db.prepare(
      `INSERT INTO equipos_biomedicos
       (articulo_id, numero_serie, numero_sticker, codigo_qr, estado_operativo, deposito_propietario_id, ubicacion_actual_id, habilitado_ministerio, es_propio)
       VALUES (1002, ?, ?, ?, ?, ?, ?, 1, 1)`
    ).run(`MR-BF-50${String(i).padStart(2, '0')}`, String(i), `QR-MINDRAY-${String(i).padStart(3, '0')}-CPVS`, estado, depProp, ubAct);
  }

  // 22 respiradores volumétricos
  const respiradores = [
    [2001, 'NG-TS-2025', 'R-01', 'QR-RESP-001', 'DISPONIBLE', 1, 1],
    [2001, 'NG-TS-1617', 'R-02', 'QR-RESP-002', 'DISPONIBLE', 1, 1],
    [2001, 'NG-TS-1044', 'R-03', 'QR-RESP-003', 'EN_USO', 1, 8],
    [2001, 'NG-TS-1088', 'R-04', 'QR-RESP-004', 'DISPONIBLE', 1, 1],
    [2001, 'NG-TS-2100', 'R-05', 'QR-RESP-005', 'EN_MANTENIMIENTO', 1, 6],
    [2001, 'NG-TS-2150', 'R-06', 'QR-RESP-006', 'DISPONIBLE', 2, 2],
    [2001, 'NG-TS-2180', 'R-07', 'QR-RESP-007', 'DISPONIBLE', 2, 2],
    [2001, 'NG-TS-2200', 'R-08', 'QR-RESP-008', 'EN_USO', 2, 11],
    [2001, 'NG-TS-3010', 'R-09', 'QR-RESP-009', 'DISPONIBLE', 3, 3],
    [2001, 'NG-TS-3020', 'R-10', 'QR-RESP-010', 'DISPONIBLE', 3, 3],
    [2001, 'NG-TS-3030', 'R-11', 'QR-RESP-011', 'DISPONIBLE', 4, 4],
    [2001, 'NG-NET-003', 'R-12', 'QR-RESP-012', 'EN_USO', 3, 3],
    [2002, 'LF-0982', 'R-13', 'QR-RESP-013', 'DISPONIBLE', 1, 1],
    [2002, 'LF-1104', 'R-14', 'QR-RESP-014', 'DISPONIBLE', 1, 1],
    [2002, 'LF-1150', 'R-15', 'QR-RESP-015', 'EN_USO', 1, 9],
    [2002, 'LF-1200', 'R-16', 'QR-RESP-016', 'DISPONIBLE', 2, 2],
    [2002, 'LF-1250', 'R-17', 'QR-RESP-017', 'DISPONIBLE', 4, 4],
    [2002, 'LF-1300', 'R-18', 'QR-RESP-018', 'DISPONIBLE', 4, 4],
    [2002, 'LF-1350', 'R-19', 'QR-RESP-019', 'DISPONIBLE', 5, 5],
    [2002, 'LF-1400', 'R-20', 'QR-RESP-020', 'EN_MANTENIMIENTO', 5, 6],
    [2002, 'LF-1450', 'R-21', 'QR-RESP-021', 'DISPONIBLE', 5, 5],
    [2002, 'LF-1500', 'R-22', 'QR-RESP-022', 'DISPONIBLE', 7, 7],
  ];
  insert(
    `INSERT INTO equipos_biomedicos
     (articulo_id, numero_serie, numero_sticker, codigo_qr, estado_operativo, deposito_propietario_id, ubicacion_actual_id, habilitado_ministerio, es_propio)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
    respiradores
  );

  // Movimientos activos para equipos EN_USO
  const equiposEnUso = db
    .prepare("SELECT id_equipo, deposito_propietario_id, ubicacion_actual_id FROM equipos_biomedicos WHERE estado_operativo = 'EN_USO'")
    .all();
  for (const eq of equiposEnUso) {
    db.prepare(
      `INSERT INTO movimientos_equipos
       (id_equipo, ubicacion_origen_id, ubicacion_destino_id, fecha_salida, fecha_retorno_estimada, desinfeccion_realizada, usuario_envia_id, estado_movimiento, observaciones)
       VALUES (?, ?, ?, datetime('now', '-18 hours'), datetime('now', '+30 hours'), 0, 2, 'EN_CURSO', 'Préstamo activo de guardia')`
    ).run(eq.id_equipo, eq.deposito_propietario_id, eq.ubicacion_actual_id);
  }

  // Mantenimientos activos para equipos EN_MANTENIMIENTO
  const equiposEnTaller = db
    .prepare("SELECT id_equipo FROM equipos_biomedicos WHERE estado_operativo = 'EN_MANTENIMIENTO'")
    .all();
  const fallas = [
    'Error en sensor de flujo y calibración de volumen',
    'Falla en sensor de presión - alarma no operativa',
    'Batería interna agotada - requiere recambio de celdas',
  ];
  equiposEnTaller.forEach((eq, idx) => {
    db.prepare(
      `INSERT INTO mantenimientos_equipos
       (id_equipo, fecha_reporte, usuario_reporta_id, fecha_envio, falla_declarada, tipo_taller, proveedor_externo, numero_remito_externo, numero_acta_papel, usuario_entrego_id, estado_orden)
       VALUES (?, datetime('now', '-5 days'), 3, datetime('now', '-5 days'), ?, 'INTERNO', 'Taller Bioingeniería CPVS', 'REM-2026-089', 'Folio 42 Libro UTI', 3, 'EN_REPARACION')`
    ).run(eq.id_equipo, fallas[idx % fallas.length]);
  });

  insert('INSERT INTO tipos_equipo (codigo, nombre, activo) VALUES (?, ?, ?)', [
    ['BOMBA_INFUSION', 'Bombas de Infusión', 1],
    ['RESPIRADOR', 'Respiradores Volumétricos', 1],
    ['MONITOR', 'Monitores Multiparamétricos', 1],
    ['DESFIBRILADOR', 'Desfibriladores', 1],
    ['OTRO', 'Otros Equipos', 1],
  ]);

  db.exec('COMMIT;');
} catch (error) {
  try {
    db.exec('ROLLBACK;');
  } catch {
    // ignore rollback errors
  }
  db.close();
  throw error;
}

const totalBombas = Number(
  db.prepare('SELECT COUNT(*) AS cnt FROM equipos_biomedicos WHERE articulo_id IN (1001, 1002)').get()?.cnt || 0
);
const totalResp = Number(
  db.prepare('SELECT COUNT(*) AS cnt FROM equipos_biomedicos WHERE articulo_id IN (2001, 2002)').get()?.cnt || 0
);
const totalUbic = Number(db.prepare('SELECT COUNT(*) AS cnt FROM ubicaciones').get()?.cnt || 0);

db.close();

log(`Base creada en ${dbPath}`);
log(`Bombas de infusión: ${totalBombas} (meta 42)`);
log(`Respiradores: ${totalResp} (meta 22)`);
log(`Ubicaciones unificadas: ${totalUbic} (7 servicios + 10 camas)`);
