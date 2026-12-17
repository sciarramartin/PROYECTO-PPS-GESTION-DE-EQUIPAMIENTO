import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * MNT-15 (#41): circuito completo de mantenimiento de punta a punta sobre una
 * copia de la base: préstamo → falla desde la cama → derivación externa →
 * reclamo → recepción con serie distinta (bloqueada) → recepción correcta;
 * y un segundo equipo por taller interno que termina irreparable y en baja.
 */
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpvs-circuito-'));
const tempDbPath = path.join(tempDir, 'circuito.sqlite');
// Base limpia armada con el script de datos de ejemplo: las pruebas no dependen de los datos reales de la clínica.
execFileSync(process.execPath, [path.resolve(__dirname, '../scripts/seed.mjs'), '--force'], {
  env: { ...process.env, DB_PATH: tempDbPath },
  stdio: 'ignore',
});
process.env.DB_PATH = tempDbPath;
process.env.NODE_ENV = 'test';

let app: any;
let admin = '';
let guardia = '';
let tecnico = '';
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const login = async (u: string) => (await request(app).post('/api/auth/login').send({ login_name: u, password: '1234' })).body.data.token;

beforeAll(async () => {
  app = (await import('../src/app')).createApp();
  admin = await login('alejandra');
  guardia = await login('guardia24');
  tecnico = await login('pbassi');
});

afterAll(async () => {
  const { db } = await import('../src/config/database');
  try {
    db.close();
  } catch {
    // ignore
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('MNT-15: circuito falla → taller → reingreso', () => {
  it('reparado por service externo, con reclamo y un intento con otra serie', async () => {
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[0];
    const ficha = async () => (await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data;

    // 1. Préstamo a una cama
    const prestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardia))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(prestamo.status).toBe(201);
    expect((await ficha()).estado_operativo).toBe('EN_USO');

    // 2. Falla desde la cama: bloquea y cierra el traslado sin LT8
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardia))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'No alarma de presión' });
    expect(falla.status).toBe(201);
    const id = falla.body.data.id_mantenimiento;
    expect(falla.body.data).toMatchObject({ estado_orden: 'REPORTADA', falla_declarada: 'No alarma de presión', tipo_mantenimiento: 'CORRECTIVO' });
    expect((await ficha()).estado_operativo).toBe('PENDIENTE_TALLER');
    const otroPrestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardia))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(otroPrestamo.status).toBeGreaterThanOrEqual(400);
    // El estado no se puede cambiar a mano
    expect((await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(admin)).send({ estado_operativo: 'DISPONIBLE' })).status).toBe(409);

    // 3. Entrega al taller: solo nombre y contacto
    const derivada = await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardia))
      .send({ taller_nombre: 'Service Oficial', taller_contacto: '351 444-5555' });
    expect(derivada.status).toBe(200);
    expect(derivada.body.data.estado_orden).toBe('ABIERTA');
    expect((await ficha()).estado_operativo).toBe('EN_MANTENIMIENTO');
    const enTaller = (await request(app).get('/api/mantenimientos?estado=activas').set(auth(guardia))).body.data
      .find((o: any) => o.id_mantenimiento === id);
    expect(enTaller.semaforo).toBe('VERDE');

    // 4. Reclamo con nota
    const reclamo = await request(app).post(`/api/mantenimientos/${id}/reclamar`).set(auth(guardia))
      .send({ nota: 'Llamado al proveedor: entrega estimada en 5 días' });
    expect(reclamo.status).toBe(200);

    // 5. Recepción con otra serie: bloqueada, marcada y con alerta
    const mal = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(tecnico))
      .send({ numero_serie_verificado: 'OTRO-EQUIPO-999', resultado: 'REPARADO' });
    expect(mal.status).toBe(409);
    expect(mal.body.code).toBe('SERIAL_MISMATCH');
    expect((await ficha()).orden_activa_inconsistencia).toBeTruthy();
    const alertas = (await request(app).get('/api/alertas').set(auth(admin))).body.data;
    expect(alertas.some((a: any) => a.tipo === 'SERIE_INCONSISTENTE' && a.id_mantenimiento === id)).toBe(true);

    // 6. Recepción correcta: disponible en su servicio y alertas resueltas
    const ok = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(tecnico))
      .send({ numero_serie_verificado: ` ${eq.numero_serie.toLowerCase()} `, resultado: 'REPARADO' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.estado_orden).toBe('CERRADA');
    const final = await ficha();
    expect(final.estado_operativo).toBe('DISPONIBLE');
    expect(final.ultimo_service_fecha).toBeTruthy();
    expect((await request(app).get('/api/alertas').set(auth(admin))).body.data.some((a: any) => a.id_mantenimiento === id)).toBe(false);

    // 7. El historial refleja todo el recorrido en orden
    const hist = (await request(app).get(`/api/equipos/${eq.id_equipo}/historial`).set(auth(admin))).body.data.map((e: any) => e.tipo);
    const recorrido = ['PRESTAMO', 'DEVOLUCION', 'FALLA', 'DERIVACION', 'RECLAMO', 'RECEPCION'];
    expect(hist.filter((t: string) => recorrido.includes(t)).slice(-6)).toEqual(recorrido);
  });

  it('irreparable por taller interno: queda fuera de servicio hasta la baja patrimonial', async () => {
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[1];
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardia))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Golpe en la carcasa' });
    const id = falla.body.data.id_mantenimiento;
    expect((await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardia))
      .send({ taller_nombre: 'Taller de Bioingeniería' })).status).toBe(200);
    const enRep = await request(app).patch(`/api/mantenimientos/${id}`).set(auth(tecnico)).send({ estado_orden: 'EN_REPARACION' });
    expect(enRep.status).toBe(200);
    const irr = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(tecnico))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'IRREPARABLE' });
    expect(irr.status).toBe(200);
    expect((await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data.estado_operativo).toBe('EN_MANTENIMIENTO');

    // La regularización no le crea una orden nueva (espera la baja)
    const { DatabaseSync } = await import('node:sqlite');
    const { regularizeWorkshopOrders } = await import('../src/config/database');
    const conn = new DatabaseSync(tempDbPath);
    try {
      expect(regularizeWorkshopOrders(conn)).toBe(0);
    } finally {
      conn.close();
    }

    const baja = await request(app).patch(`/api/equipos/${eq.id_equipo}/baja`).set(auth(admin)).send({ motivo: 'Irreparable según taller interno' });
    expect(baja.status).toBe(200);
    expect(baja.body.data.estado_operativo).toBe('DE_BAJA');
  });
});
