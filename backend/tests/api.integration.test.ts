import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpvs-test-'));
const tempDbPath = path.join(tempDir, 'test_clinica.sqlite');

// Base limpia armada con el script de datos de ejemplo: las pruebas no dependen de los datos reales de la clínica.
execFileSync(process.execPath, [path.resolve(__dirname, '../scripts/seed.mjs'), '--force'], {
  env: { ...process.env, DB_PATH: tempDbPath },
  stdio: 'ignore',
});
process.env.DB_PATH = tempDbPath;
process.env.NODE_ENV = 'test';

let app: any;
let adminToken = '';
let guardiaToken = '';

beforeAll(async () => {
  const mod = await import('../src/app');
  app = mod.createApp();
});

afterAll(async () => {
  const dbMod = await import('../src/config/database');
  try {
    dbMod.db.close();
  } catch {
    // ignore
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('CPVS Biomédico API & Backoffice Integration Tests', () => {
  it('GET /health y /docs.json responden correctamente', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('OK');
    expect(health.body.database).toBe('connected');
    expect(health.headers['x-correlation-id']).toBeTruthy();

    const docs = await request(app).get('/docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.1.0');
  });

  it('POST /api/auth/login autentica ADMIN y SUPERVISOR_GENERAL con JWT y rechaza clave errónea (RFC 7807)', async () => {
    const bad = await request(app).post('/api/auth/login').send({ login_name: 'alejandra', password: 'wrong' });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('UNAUTHORIZED');
    expect(bad.body.correlationId).toBeTruthy();

    const okAdmin = await request(app).post('/api/auth/login').send({ login_name: 'alejandra', password: '1234' });
    expect(okAdmin.status).toBe(200);
    expect(okAdmin.body.data.token).toBeTruthy();
    expect(okAdmin.body.data.user.rol).toBe('ADMIN');
    adminToken = okAdmin.body.data.token;

    const okGuardia = await request(app).post('/api/auth/login').send({ login_name: 'guardia24', password: '1234' });
    expect(okGuardia.status).toBe(200);
    expect(okGuardia.body.data.user.rol).toBe('SUPERVISOR_GENERAL');
    guardiaToken = okGuardia.body.data.token;
  });

  it('RBAC bloquea acceso sin token (401) o sin rol ADMIN (403)', async () => {
    const unauth = await request(app).post('/api/equipos').send({});
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .post('/api/equipos')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ articulo_id: 1001, numero_serie: 'TEST-FORBID', deposito_propietario_id: 1 });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('FORBIDDEN');
  });

  it('CRUD completo de Equipos: alta De Tercero opcional, 409 serie duplicada, baja patrimonial, reactivación y DELETE condicional', async () => {
    // 1. Alta como De Tercero sin CUIT ni empresa obligatoria
    const created = await request(app)
      .post('/api/equipos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        articulo_id: 1001,
        numero_serie: 'TEST-TERCERO-001',
        numero_sticker: '99',
        deposito_propietario_id: 1,
        es_propio: false,
      });
    expect(created.status).toBe(201);
    const idEquipo = created.body.data.id_equipo;
    expect(created.body.data.es_propio).toBe(0);

    // 2. Serie duplicada -> 409 Conflict RFC 7807
    const dup = await request(app)
      .post('/api/equipos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        articulo_id: 1001,
        numero_serie: 'TEST-TERCERO-001',
        deposito_propietario_id: 1,
      });
    expect(dup.status).toBe(409);

    // 3. Edición
    const updated = await request(app)
      .put(`/api/equipos/${idEquipo}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ propietario_tercero: 'Tecme S.A.' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.propietario_tercero).toBe('Tecme S.A.');

    // 4. Baja patrimonial (soft delete) y reactivación
    const baja = await request(app)
      .patch(`/api/equipos/${idEquipo}/baja`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Fin de préstamo de prueba' });
    expect(baja.status).toBe(200);
    expect(baja.body.data.estado_operativo).toBe('DE_BAJA');

    const reactivado = await request(app)
      .patch(`/api/equipos/${idEquipo}/reactivar`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reactivado.status).toBe(200);
    expect(reactivado.body.data.estado_operativo).toBe('DISPONIBLE');

    // 5. Eliminar físicamente equipo SIN historial -> 200 OK
    const deletedSinHistorial = await request(app)
      .delete(`/api/equipos/${idEquipo}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deletedSinHistorial.status).toBe(200);

    // 6. Intentar eliminar equipo CON historial en BD (#12 o #9 tienen movimientos/mantenimiento) -> 409 HISTORY_EXISTS
    const eqList = await request(app).get('/api/equipos?estado=EN_USO');
    const eqWithMov = eqList.body.data[0];
    // Reingresar con LT8 primero para sacarlo de EN_USO
    const ret = await request(app)
      .post('/api/movimientos/retorno')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ id_equipo: eqWithMov.id_equipo, desinfeccion_realizada: true });
    expect(ret.status).toBe(200);

    const blockedDelete = await request(app)
      .delete(`/api/equipos/${eqWithMov.id_equipo}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedDelete.status).toBe(409);
    expect(blockedDelete.body.code).toBe('HISTORY_EXISTS');
  });

  it('Bioseguridad LT8 obligatoria y bloqueo de préstamo para equipo EN_MANTENIMIENTO', async () => {
    const all = await request(app).get('/api/equipos?estado=EN_MANTENIMIENTO');
    const eqTaller = all.body.data[0];

    const loanBlocked = await request(app)
      .post('/api/movimientos/prestamo')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ id_equipo: eqTaller.id_equipo, ubicacion_destino_id: 8 });
    expect(loanBlocked.status).toBe(409);

    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const eqDisp = disp.body.data[0];
    const retWithoutLt8 = await request(app)
      .post('/api/movimientos/retorno')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ id_equipo: eqDisp.id_equipo, desinfeccion_realizada: false });
    expect(retWithoutLt8.status).toBe(400);
  });

  it('MNT-22: LT8 de 15 minutos sale de la configuración y se usa en el mensaje de error', async () => {
    const cfg = await request(app).get('/api/configuracion/publica');
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.LT8_MINUTOS).toBe(15);

    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const eqDisp = disp.body.data[0];
    const sinTilde = await request(app)
      .post('/api/movimientos/retorno')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ id_equipo: eqDisp.id_equipo, desinfeccion_realizada: false });
    expect(sinTilde.status).toBe(400);
    expect(sinTilde.body.detail || sinTilde.body.message).toContain('LT8 (15 min)');

    // Cambiar el valor en la configuración se refleja sin tocar el código
    const put20 = await request(app)
      .put('/api/configuracion/LT8_MINUTOS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 20 });
    expect(put20.status).toBe(200);
    try {
      const cfg20 = await request(app).get('/api/configuracion/publica');
      expect(cfg20.body.data.LT8_MINUTOS).toBe(20);
      const sinTilde20 = await request(app)
        .post('/api/movimientos/retorno')
        .set('Authorization', `Bearer ${guardiaToken}`)
        .send({ id_equipo: eqDisp.id_equipo, desinfeccion_realizada: false });
      expect(sinTilde20.body.detail || sinTilde20.body.message).toContain('LT8 (20 min)');
    } finally {
      await request(app)
        .put('/api/configuracion/LT8_MINUTOS')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ valor: 15 });
    }
  });

  it('MNT-03: préstamo y retorno exigen sesión (401) y rol habilitado (403)', async () => {
    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const eq = disp.body.data[0];

    const sinSesion = await request(app)
      .post('/api/movimientos/prestamo')
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8, usuario_id: 1 });
    expect(sinSesion.status).toBe(401);
    const sinSesionRet = await request(app)
      .post('/api/movimientos/retorno')
      .send({ id_equipo: eq.id_equipo, desinfeccion_realizada: true, usuario_id: 1 });
    expect(sinSesionRet.status).toBe(401);

    const tecnico = await request(app).post('/api/auth/login').send({ login_name: 'pbassi', password: '1234' });
    expect(tecnico.body.data.user.rol).toBe('TECNICO');
    const tecToken = tecnico.body.data.token;
    const prohibido = await request(app)
      .post('/api/movimientos/prestamo')
      .set('Authorization', `Bearer ${tecToken}`)
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(prohibido.status).toBe(403);
    const backoffice = await request(app).get('/api/usuarios').set('Authorization', `Bearer ${tecToken}`);
    expect(backoffice.status).toBe(403);
    const reporte = await request(app).get('/api/movimientos?turno=NOCTURNO').set('Authorization', `Bearer ${tecToken}`);
    expect(reporte.status).toBe(403);

    // Equipo sin cambios por los intentos rechazados
    const after = await request(app).get(`/api/equipos/${eq.id_equipo}`);
    expect(after.body.data.estado_operativo).toBe('DISPONIBLE');
  });

  it('MNT-03: el movimiento queda a nombre del usuario autenticado aunque el cuerpo diga otro usuario', async () => {
    const supArea = await request(app).post('/api/auth/login').send({ login_name: 'sup_uti', password: '1234' });
    const areaToken = supArea.body.data.token;
    const areaId = supArea.body.data.user.id_usuarios;

    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const eq = disp.body.data[0];

    const loan = await request(app)
      .post('/api/movimientos/prestamo')
      .set('Authorization', `Bearer ${areaToken}`)
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8, usuario_id: 1 });
    expect(loan.status).toBe(201);
    expect(loan.body.data.usuario_envia_id).toBe(areaId);
    expect(loan.body.data).not.toHaveProperty('turno_salida');

    const ret = await request(app)
      .post('/api/movimientos/retorno')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ id_equipo: eq.id_equipo, desinfeccion_realizada: true, usuario_id: 1 });
    expect(ret.status).toBe(200);
    expect(ret.body.data.usuario_recibe_id).toBe(2);
    expect(ret.body.data.usuario_envia_id).toBe(areaId);
    expect(ret.body.data).not.toHaveProperty('turno_retorno');

    // Reporte por usuario: quién registró cada salida y cada retorno (sin turnos)
    const hoy = new Date().toISOString().slice(0, 10);
    const rep = await request(app).get(`/api/movimientos?desde=${hoy}&hasta=${hoy}`).set('Authorization', `Bearer ${adminToken}`);
    expect(rep.status).toBe(200);
    expect(rep.body.data.eventos.every((e: any) => !('turno' in e))).toBe(true);
    const grupoArea = rep.body.data.por_usuario.find((g: any) => g.usuario_id === areaId);
    expect(grupoArea.salidas).toBeGreaterThanOrEqual(1);
  });

  it('MNT-03: el Backoffice crea supervisores sin concepto de turno', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ login_name: 'sup_noche_test', password: '1234', nombre: 'Supervisor Nocturno', rol: 'SUPERVISOR_GENERAL', turno_asignado: 'NOCTURNO' });
    expect(res.status).toBe(201);
    expect(res.body.data.rol).toBe('SUPERVISOR_GENERAL');
    expect(res.body.data).not.toHaveProperty('turno_asignado');
  });

  it('MNT-01: la base existente queda migrada y el Tablero sigue mostrando los equipos en taller', async () => {
    const dbMod = await import('../src/config/database');
    const ordenes = dbMod.db.query<any>('SELECT * FROM mantenimientos_equipos');
    expect(ordenes.length).toBeGreaterThanOrEqual(4);
    for (const o of ordenes) {
      expect(o.usuario_reporta_id).toBeTruthy();
      expect(o.fecha_reporte).toBeTruthy();
    }
    const enTaller = await request(app).get('/api/equipos?estado=EN_MANTENIMIENTO');
    expect(enTaller.body.data.length).toBe(4);
    const resumen = await request(app).get('/api/dashboard/resumen');
    expect(resumen.status).toBe(200);
  });

  it('MNT-27: configuración editable por ADMIN, validada y auditada, sin reiniciar', async () => {
    const sinSesion = await request(app).get('/api/configuracion');
    expect(sinSesion.status).toBe(401);
    const guardia = await request(app).get('/api/configuracion').set('Authorization', `Bearer ${guardiaToken}`);
    expect(guardia.status).toBe(403);

    const all = await request(app).get('/api/configuracion').set('Authorization', `Bearer ${adminToken}`);
    expect(all.status).toBe(200);
    const claves = all.body.data.map((i: any) => i.clave);
    expect(claves).toEqual(
      expect.arrayContaining([
        'LT8_MINUTOS', 'TALLER_RECORDATORIO_DIAS', 'TALLER_LIMITE_DIAS', 'RETENCION_AVISO_HORAS',
        'RETENCION_CRITICA_HORAS', 'SERVICE_AVISO_DIAS',
      ])
    );
    // Sin turnos y sin valor por defecto para el aviso de service
    expect(claves.filter((c: string) => c.startsWith('TURNO_'))).toHaveLength(0);
    const servicio = all.body.data.find((i: any) => i.clave === 'SERVICE_AVISO_DIAS');
    expect(servicio.valor).toBeNull();
    expect(servicio.opcional).toBe(true);

    const ok = await request(app)
      .put('/api/configuracion/TALLER_LIMITE_DIAS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 20 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.valor).toBe(20);
    expect(ok.body.data.actualizado_por).toBe(1);
    const pub = await request(app).get('/api/configuracion/publica');
    expect(pub.body.data.TALLER_LIMITE_DIAS).toBe(20);

    const audit = await request(app)
      .get('/api/auditoria?entidad=configuracion_sistema')
      .set('Authorization', `Bearer ${adminToken}`);
    const entry = audit.body.data.find((a: any) => a.motivo?.includes('TALLER_LIMITE_DIAS'));
    expect(entry).toBeTruthy();
    expect(entry.datos_anteriores.valor).toBe(15);
    expect(entry.datos_nuevos.valor).toBe(20);

    const fueraDeRango = await request(app)
      .put('/api/configuracion/LT8_MINUTOS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 0 });
    expect(fueraDeRango.status).toBe(400);
    const texto = await request(app)
      .put('/api/configuracion/LT8_MINUTOS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 'quince' });
    expect(texto.status).toBe(400);
    // Un parámetro obligatorio no se puede vaciar; el opcional sí
    const vacioObligatorio = await request(app)
      .put('/api/configuracion/LT8_MINUTOS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: '' });
    expect(vacioObligatorio.status).toBe(400);
    const activaServicio = await request(app)
      .put('/api/configuracion/SERVICE_AVISO_DIAS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 20 });
    expect(activaServicio.status).toBe(200);
    expect(activaServicio.body.data.valor).toBe(20);
    const vaciaServicio = await request(app)
      .put('/api/configuracion/SERVICE_AVISO_DIAS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: '' });
    expect(vaciaServicio.status).toBe(200);
    expect(vaciaServicio.body.data.valor).toBeNull();
    const cruzado = await request(app)
      .put('/api/configuracion/RETENCION_AVISO_HORAS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 80 });
    expect(cruzado.status).toBe(400);
    const inexistente = await request(app)
      .put('/api/configuracion/NO_EXISTE')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 1 });
    expect(inexistente.status).toBe(404);

    await request(app)
      .put('/api/configuracion/TALLER_LIMITE_DIAS')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: 15 });
  });

  it('MNT-02: falla -> derivar -> en reparación -> recibir, con estados del equipo, permisos y auditoría', async () => {
    const tecnico = await request(app).post('/api/auth/login').send({ login_name: 'pbassi', password: '1234' });
    const tecToken = tecnico.body.data.token;
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

    // Equipo en una cama: reportar la falla cierra el traslado activo
    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const eq = disp.body.data[0];
    const loan = await request(app).post('/api/movimientos/prestamo').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(loan.status).toBe(201);

    const sinSesion = await request(app).post('/api/mantenimientos/falla').send({ id_equipo: eq.id_equipo, falla_declarada: 'x' });
    expect(sinSesion.status).toBe(401);
    const tecFalla = await request(app).post('/api/mantenimientos/falla').set(auth(tecToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'x' });
    expect(tecFalla.status).toBe(403);

    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Alarma de oclusión permanente' });
    expect(falla.status).toBe(201);
    const orden = falla.body.data;
    expect(orden.estado_orden).toBe('REPORTADA');
    expect(orden.usuario_reporta_id).toBe(2);
    expect(orden.proveedor_externo).toBeNull();
    expect(orden.ubicacion_origen_id).toBe(8);
    expect(orden).not.toHaveProperty('turno_reporte');

    const eqDespues = await request(app).get(`/api/equipos/${eq.id_equipo}`);
    // Con la falla reportada espera en su lugar: todavía NO está en el taller
    expect(eqDespues.body.data.estado_operativo).toBe('PENDIENTE_TALLER');
    const activos = await request(app).get('/api/movimientos/activos');
    expect(activos.body.data.some((m: any) => m.id_equipo === eq.id_equipo)).toBe(false);
    const hist = await request(app).get(`/api/movimientos/historial?id_equipo=${eq.id_equipo}`);
    const cerrado = hist.body.data.find((m: any) => m.id_movimiento === loan.body.data.id_movimiento);
    expect(cerrado.estado_movimiento).toBe('DEVUELTO');
    expect(cerrado.observaciones).toContain('Cierre por falla');
    expect(cerrado.desinfeccion_realizada).toBeFalsy();

    // Segunda orden para el mismo equipo -> 409
    const dup = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Otra' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('ACTIVE_ORDER_EXISTS');
    // El equipo bloqueado no se puede prestar
    const prestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(prestamo.status).toBe(409);

    // Transición inválida: recibir una orden REPORTADA
    const recibirAntes = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/recibir`).set(auth(tecToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO' });
    expect(recibirAntes.status).toBe(409);
    expect(recibirAntes.body.code).toBe('INVALID_TRANSITION');

    // Derivar: validaciones y permisos
    const sinActa = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/derivar`).set(auth(guardiaToken))
      .send({ taller_contacto: '351 000-0000' });
    expect(sinActa.status).toBe(400); // falta el nombre del taller
    const tecDeriva = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/derivar`).set(auth(tecToken))
      .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
    expect(tecDeriva.status).toBe(403);

    const derivada = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Service Oficial', taller_contacto: 'Ing. Pérez 351 111-2222' });
    expect(derivada.status).toBe(200);
    expect(derivada.body.data.proveedor_externo).toBe('Service Oficial');
    expect(derivada.body.data.taller_contacto).toBe('Ing. Pérez 351 111-2222');
    // Recién al entregarlo pasa a "En Taller"
    expect((await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data.estado_operativo).toBe('EN_MANTENIMIENTO');
    expect(derivada.body.data.estado_orden).toBe('ABIERTA');
    expect(derivada.body.data.usuario_entrego_id).toBe(2);
    expect(derivada.body.data.fecha_envio).toBeTruthy();

    // Datos complementarios y paso a EN_REPARACION (técnico)
    const enRep = await request(app).patch(`/api/mantenimientos/${orden.id_mantenimiento}`).set(auth(tecToken))
      .send({ estado_orden: 'EN_REPARACION', motivo_demora: 'Espera de repuesto', reclamo: true });
    expect(enRep.status).toBe(200);
    expect(enRep.body.data.estado_orden).toBe('EN_REPARACION');
    expect(enRep.body.data.fecha_reclamo).toBeTruthy();
    const anularTarde = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/anular`).set(auth(guardiaToken))
      .send({ motivo: 'error' });
    expect(anularTarde.status).toBe(409);

    // Filtros del listado
    const lista = await request(app).get('/api/mantenimientos?estado=EN_REPARACION&taller=oficial').set(auth(tecToken));
    expect(lista.status).toBe(200);
    expect(lista.body.data.every((o: any) => o.estado_orden === 'EN_REPARACION' && /oficial/i.test(o.proveedor_externo))).toBe(true);
    expect(lista.body.data.some((o: any) => o.id_mantenimiento === orden.id_mantenimiento)).toBe(true);
    const viejas = await request(app).get('/api/mantenimientos?estado=EN_REPARACION&antiguedad_min=3').set(auth(tecToken));
    expect(viejas.body.data.some((o: any) => o.id_mantenimiento === orden.id_mantenimiento)).toBe(false);
    expect(viejas.body.data.length).toBeGreaterThanOrEqual(4); // las 4 órdenes semilla tienen 5 días

    // Recibir: serie distinta -> 409; serie correcta -> CERRADA y equipo DISPONIBLE
    const serieMal = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/recibir`).set(auth(tecToken))
      .send({ numero_serie_verificado: 'OTRA-SERIE', resultado: 'REPARADO' });
    expect(serieMal.status).toBe(409);
    expect(serieMal.body.code).toBe('SERIAL_MISMATCH');
    const recibida = await request(app).post(`/api/mantenimientos/${orden.id_mantenimiento}/recibir`).set(auth(tecToken))
      .send({ numero_serie_verificado: ` ${eq.numero_serie.toLowerCase()} `, resultado: 'REPARADO' });
    expect(recibida.status).toBe(200);
    expect(recibida.body.data.estado_orden).toBe('CERRADA');
    expect(recibida.body.data.usuario_recibio_id).toBe(3);
    const eqFinal = await request(app).get(`/api/equipos/${eq.id_equipo}`);
    expect(eqFinal.body.data.estado_operativo).toBe('DISPONIBLE');

    const porEquipo = await request(app).get(`/api/equipos/${eq.id_equipo}/mantenimientos`).set(auth(adminToken));
    expect(porEquipo.body.data[0].id_mantenimiento).toBe(orden.id_mantenimiento);

    const audit = await request(app).get('/api/auditoria?entidad=mantenimientos_equipos').set(auth(adminToken));
    const pasos = audit.body.data.filter((a: any) => a.entidad_id === orden.id_mantenimiento);
    expect(pasos.length).toBeGreaterThanOrEqual(4); // alta, derivar, en reparación, recibir
  });

  it('MNT-02: anulación, equipo de baja, inexistente y rollback ante error', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const [eqA, eqB] = disp.body.data;

    const noExiste = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: 999999, falla_declarada: 'x' });
    expect(noExiste.status).toBe(404);

    // Anulación por error de carga: el equipo vuelve a DISPONIBLE
    const f = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eqA.id_equipo, falla_declarada: 'Cargado por error' });
    const sinMotivo = await request(app).post(`/api/mantenimientos/${f.body.data.id_mantenimiento}/anular`).set(auth(guardiaToken)).send({});
    expect(sinMotivo.status).toBe(400);
    const anulada = await request(app).post(`/api/mantenimientos/${f.body.data.id_mantenimiento}/anular`).set(auth(guardiaToken))
      .send({ motivo: 'Equipo equivocado' });
    expect(anulada.status).toBe(200);
    expect(anulada.body.data.estado_orden).toBe('ANULADA');
    expect((await request(app).get(`/api/equipos/${eqA.id_equipo}`)).body.data.estado_operativo).toBe('DISPONIBLE');

    // Rollback: si falla la auditoría a mitad de la derivación no queda nada a medias
    const f2 = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eqA.id_equipo, falla_declarada: 'Pantalla rota' });
    expect(f2.status).toBe(201);
    const { AuditRepository } = await import('../src/repositories/auditRepository');
    const spy = vi.spyOn(AuditRepository.prototype, 'log').mockImplementationOnce(() => {
      throw new Error('Falla simulada');
    });
    const fallida = await request(app).post(`/api/mantenimientos/${f2.body.data.id_mantenimiento}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
    spy.mockRestore();
    expect(fallida.status).toBe(500);
    const tras = await request(app).get(`/api/mantenimientos/${f2.body.data.id_mantenimiento}`).set(auth(guardiaToken));
    expect(tras.body.data.estado_orden).toBe('REPORTADA');
    expect(tras.body.data.fecha_envio).toBeNull();
    expect(tras.body.data.usuario_entrego_id).toBeNull();
    await request(app).post(`/api/mantenimientos/${f2.body.data.id_mantenimiento}/anular`).set(auth(guardiaToken)).send({ motivo: 'fin de test' });

    // Equipo de baja: no admite reporte de falla
    const baja = await request(app).patch(`/api/equipos/${eqB.id_equipo}/baja`).set(auth(adminToken)).send({ motivo: 'Prueba de baja' });
    expect(baja.status).toBe(200);
    const fallaBaja = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eqB.id_equipo, falla_declarada: 'x' });
    expect(fallaBaja.status).toBe(409);
    await request(app).patch(`/api/equipos/${eqB.id_equipo}/reactivar`).set(auth(adminToken)).send({});
  });

  it('MNT-04: reporte rápido con observación libre, bloqueo con mensaje e insignia', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const eq = disp.body.data[0];

    const sinTexto = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken)).send({ id_equipo: eq.id_equipo });
    expect(sinTexto.status).toBe(400);

    const antes = await request(app).get('/api/dashboard/resumen');
    const rep = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'No alarma de presión' });
    expect(rep.status).toBe(201);
    expect(rep.body.data.falla_declarada).toBe('No alarma de presión');
    expect(rep.body.equipo.estado_operativo).toBe('PENDIENTE_TALLER');
    expect(rep.body.equipo.orden_activa_id).toBe(rep.body.data.id_mantenimiento);

    const despues = await request(app).get('/api/dashboard/resumen');
    expect(despues.body.data.fallas_reportadas).toBe(antes.body.data.fallas_reportadas + 1);

    const prestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(prestamo.status).toBe(409);
    expect(prestamo.body.code).toBe('EQUIPMENT_IN_MAINTENANCE');
    expect(prestamo.body.message).toContain(`#${rep.body.data.id_mantenimiento}`);

    await request(app).post(`/api/mantenimientos/${rep.body.data.id_mantenimiento}/anular`).set(auth(guardiaToken)).send({ motivo: 'fin de test' });
  });

  it('MNT-05: derivación al taller con nombre y contacto, búsqueda y services anteriores', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const [eq, eq2] = disp.body.data;
    const derivar = (id: number, body: any) =>
      request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardiaToken)).send(body);

    const a = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Falla de prueba' });
    const sinNombre = await derivar(a.body.data.id_mantenimiento, { taller_contacto: '351 000-0000' });
    expect(sinNombre.status).toBe(400);
    const interna = await derivar(a.body.data.id_mantenimiento, { taller_nombre: 'Taller de prueba' });
    expect(interna.status).toBe(200);
    expect(interna.body.data.estado_orden).toBe('ABIERTA');
    expect(interna.body.data.taller_contacto).toBeNull(); // el contacto es opcional
    const doble = await derivar(a.body.data.id_mantenimiento, { taller_nombre: 'Taller de prueba' });
    expect(doble.status).toBe(409);
    const cerrada = await request(app).post(`/api/mantenimientos/${a.body.data.id_mantenimiento}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO' });
    expect(cerrada.status).toBe(200);

    const b = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Falla de prueba' });
    const idB = b.body.data.id_mantenimiento;
    const ok = await derivar(idB, { taller_nombre: 'Proveedor X', taller_contacto: 'contacto@proveedorx.test', observaciones: 'Llevó el cable de red' });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ proveedor_externo: 'Proveedor X', taller_contacto: 'contacto@proveedorx.test' });

    const c = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq2.id_equipo, falla_declarada: 'Falla de prueba' });
    await derivar(c.body.data.id_mantenimiento, { taller_nombre: 'Otro Taller' });

    // Búsqueda por taller y por serie
    const porTaller = await request(app).get('/api/mantenimientos?taller=proveedor%20x').set(auth(guardiaToken));
    expect(porTaller.body.data.map((o: any) => o.id_mantenimiento)).toEqual([idB]);
    const porSerie = await request(app).get(`/api/mantenimientos?serie=${encodeURIComponent(eq.numero_serie)}`).set(auth(guardiaToken));
    expect(porSerie.body.data.every((o: any) => o.numero_serie === eq.numero_serie)).toBe(true);
    expect(porSerie.body.data.length).toBeGreaterThanOrEqual(2);

    // El detalle muestra los services anteriores del mismo equipo
    const detalle = await request(app).get(`/api/mantenimientos/${idB}`).set(auth(guardiaToken));
    expect(detalle.body.data.services_anteriores.map((o: any) => o.id_mantenimiento)).toContain(a.body.data.id_mantenimiento);

    // Auditoría de la derivación
    const audit = await request(app).get('/api/auditoria?entidad=mantenimientos_equipos').set(auth(adminToken));
    expect(audit.body.data.some((r: any) => Number(r.entidad_id) === idB && /Derivación al taller Proveedor X/.test(r.motivo))).toBe(true);

    for (const id of [idB, c.body.data.id_mantenimiento]) {
      await request(app).post(`/api/mantenimientos/${id}/anular`).set(auth(guardiaToken)).send({ motivo: 'fin de test' });
    }
  });

  it('MNT-04/06: la falla pide dónde espera el equipo y la recepción dónde queda', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[3];

    const mala = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'No enciende', ubicacion_espera_id: 99999 });
    expect(mala.status).toBe(400);

    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'No enciende', ubicacion_espera_id: 2 });
    expect(falla.status).toBe(201);
    expect(falla.body.equipo.ubicacion_actual_id).toBe(2);
    const id = falla.body.data.id_mantenimiento;
    expect(falla.body.data.ubicacion_espera_id).toBe(2);
    // La pantalla Taller ve dónde espera el equipo (y dónde está ahora)
    const enLista = (await request(app).get('/api/mantenimientos?estado=activas').set(auth(guardiaToken))).body.data
      .find((o: any) => o.id_mantenimiento === id);
    expect(enLista.nombre_ubicacion_espera).toBeTruthy();
    expect(enLista.nombre_ubicacion_actual).toBe(enLista.nombre_ubicacion_espera);

    await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardiaToken)).send({ taller_nombre: 'Taller de prueba' });
    // El historial conserva dónde esperó: falla (→ espera) y entrega al taller (espera →)
    const hist = (await request(app).get(`/api/equipos/${eq.id_equipo}/historial`).set(auth(adminToken))).body.data;
    const evFalla = hist.find((e: any) => e.tipo === 'FALLA' && e.id_mantenimiento === id);
    const evEntrega = hist.find((e: any) => e.tipo === 'DERIVACION' && e.id_mantenimiento === id);
    expect(evFalla.destino).toBeTruthy();
    expect(evFalla.detalle).toContain('hasta entregarlo al taller');
    expect(evEntrega.origen).toBe(evFalla.destino);
    const malaDestino = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO', ubicacion_destino_id: 99999 });
    expect(malaDestino.status).toBe(400);
    const ok = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO', ubicacion_destino_id: 3 });
    expect(ok.status).toBe(200);
    const ficha = (await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data;
    expect(ficha.estado_operativo).toBe('DISPONIBLE');
    expect(ficha.ubicacion_actual_id).toBe(3);
  });

  it('MNT-06: alcanza con la etiqueta QR del equipo y puede quedar en el taller para el traslado siguiente', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const lista = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data;
    const eq = lista[4];
    const otro = lista[5];
    expect(eq.codigo_qr).toBeTruthy();

    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'No enciende' });
    const id = falla.body.data.id_mantenimiento;
    await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardiaToken)).send({ taller_nombre: 'Taller de prueba' });

    // Sin serie ni etiqueta: se pide una de las dos
    const nada = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken)).send({ resultado: 'REPARADO' });
    expect(nada.status).toBe(400);
    // Etiqueta de otro equipo: se bloquea y queda como inconsistencia
    const ajena = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ codigo_etiqueta: otro.codigo_qr, resultado: 'REPARADO' });
    expect(ajena.status).toBe(409);
    expect(ajena.body.code).toBe('SERIAL_MISMATCH');
    // Etiqueta propia: alcanza, sin serie. Queda en el taller (mantener_ubicacion) hasta el traslado
    const ok = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ codigo_etiqueta: eq.codigo_qr, resultado: 'REPARADO', mantener_ubicacion: true });
    expect(ok.status).toBe(200);
    expect(ok.body.data.observaciones).toContain('verificado por la etiqueta QR');
    const ficha = (await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data;
    expect(ficha.estado_operativo).toBe('DISPONIBLE');
    expect(ficha.nombre_ubicacion_actual).toMatch(/taller/i);

    // El traslado siguiente sale del taller y queda en el historial
    const prestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(prestamo.status).toBe(201);
    const hist = (await request(app).get(`/api/equipos/${eq.id_equipo}/historial`).set(auth(adminToken))).body.data;
    const traslado = hist.find((e: any) => e.tipo === 'PRESTAMO' && e.id_movimiento === prestamo.body.data.id_movimiento);
    expect(traslado.origen).toMatch(/taller/i);
  });

  it('MNT-06: reingreso con validación estricta de serie, inconsistencia auditada y excepción ADMIN', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const tecnico = await request(app).post('/api/auth/login').send({ login_name: 'pbassi', password: '1234' });
    const tecToken = tecnico.body.data.token;
    const disp = await request(app).get('/api/equipos?estado=DISPONIBLE');
    const [eqA, eqB, eqC] = disp.body.data;
    const abrir = async (idEquipo: number) => {
      const f = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
        .send({ id_equipo: idEquipo, falla_declarada: 'Falla de prueba' });
      await request(app).post(`/api/mantenimientos/${f.body.data.id_mantenimiento}/derivar`).set(auth(guardiaToken))
        .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
      return f.body.data.id_mantenimiento as number;
    };
    const recibir = (id: number, token: string, body: any) =>
      request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(token)).send(body);

    // Serie de otro equipo: bloquea, marca inconsistencia y audita el intento
    const idA = await abrir(eqA.id_equipo);
    const otra = await recibir(idA, tecToken, { numero_serie_verificado: eqB.numero_serie, resultado: 'REPARADO' });
    expect(otra.status).toBe(409);
    expect(otra.body.code).toBe('SERIAL_MISMATCH');
    expect(otra.body.details.serie_esperada).toBe(eqA.numero_serie);
    expect(otra.body.details.serie_ingresada).toBe(eqB.numero_serie);
    const marcada = await request(app).get(`/api/mantenimientos/${idA}`).set(auth(guardiaToken));
    expect(marcada.body.data.estado_orden).toBe('ABIERTA');
    expect(marcada.body.data.inconsistencia_serie).toBe(true);
    expect(marcada.body.data.serie_intento_fallido).toBe(eqB.numero_serie);
    const eqMarcado = await request(app).get(`/api/equipos/${eqA.id_equipo}`);
    expect(Number(eqMarcado.body.data.orden_activa_inconsistencia)).toBe(1);
    const audit = await request(app).get('/api/auditoria?entidad=mantenimientos_equipos').set(auth(adminToken));
    expect(audit.body.data.some((r: any) => Number(r.entidad_id) === idA && /Reingreso bloqueado/.test(r.motivo))).toBe(true);

    // Serie correcta con espacios y minúsculas: DISPONIBLE sin pedir LT8
    const ok = await recibir(idA, tecToken, { numero_serie_verificado: `  ${eqA.numero_serie.toLowerCase()} `, resultado: 'REPARADO' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.estado_orden).toBe('CERRADA');
    expect(ok.body.data.inconsistencia_serie).toBe(true); // la marca queda en el historial
    expect((await request(app).get(`/api/equipos/${eqA.id_equipo}`)).body.data.estado_operativo).toBe('DISPONIBLE');

    // Excepción por serie ilegible: solo ADMIN y con motivo
    const idB = await abrir(eqB.id_equipo);
    const tecExc = await recibir(idB, tecToken, { serie_ilegible: true, motivo_excepcion_serie: 'Placa borrada', resultado: 'REPARADO' });
    expect(tecExc.status).toBe(403);
    const sinMotivo = await recibir(idB, adminToken, { serie_ilegible: true, resultado: 'REPARADO' });
    expect(sinMotivo.status).toBe(400);
    const exc = await recibir(idB, adminToken, { serie_ilegible: true, motivo_excepcion_serie: 'Sin número, N.G. NET 003', resultado: 'REPARADO' });
    expect(exc.status).toBe(200);
    expect(exc.body.data.motivo_excepcion_serie).toBe('Sin número, N.G. NET 003');

    // Irreparable: el equipo no vuelve a DISPONIBLE
    const idC = await abrir(eqC.id_equipo);
    const irr = await recibir(idC, tecToken, { numero_serie_verificado: eqC.numero_serie, resultado: 'IRREPARABLE' });
    expect(irr.status).toBe(200);
    expect((await request(app).get(`/api/equipos/${eqC.id_equipo}`)).body.data.estado_operativo).toBe('EN_MANTENIMIENTO');
  });

  it('MNT-07: En Taller y En Paciente solo cambian por sus flujos; baja y reactivación siguen permitidas', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const disponibles = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data;
    const eq = disponibles[0];

    // Cambio directo a En Taller: rechazado con el flujo correcto
    const aTaller = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ estado_operativo: 'EN_MANTENIMIENTO' });
    expect(aTaller.status).toBe(409);
    expect(aTaller.body.code).toBe('STATUS_MANAGED_BY_FLOW');
    expect(JSON.stringify(aTaller.body)).toMatch(/Reportar falla/);

    const aPaciente = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ estado_operativo: 'EN_USO' });
    expect(aPaciente.status).toBe(409);
    expect(aPaciente.body.code).toBe('STATUS_MANAGED_BY_FLOW');

    const aBaja = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ estado_operativo: 'DE_BAJA' });
    expect(aBaja.status).toBe(409);

    const invalido = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ estado_operativo: 'ROTO' });
    expect(invalido.status).toBe(400);

    // Mismo estado + otros datos: se guarda normalmente
    const mismo = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ estado_operativo: 'DISPONIBLE', habilitado_ministerio: true });
    expect(mismo.status).toBe(200);
    expect(mismo.body.data.estado_operativo).toBe('DISPONIBLE');

    // Salir de En Taller a mano: rechazado e informa la orden vigente
    const enTaller = (await request(app).get('/api/equipos?estado=EN_MANTENIMIENTO')).body.data
      .find((e: any) => e.orden_activa_id);
    expect(enTaller).toBeTruthy();
    const salir = await request(app).put(`/api/equipos/${enTaller.id_equipo}`).set(auth(adminToken))
      .send({ estado_operativo: 'DISPONIBLE' });
    expect(salir.status).toBe(409);
    expect(salir.body.code).toBe('STATUS_MANAGED_BY_FLOW');
    expect((await request(app).get(`/api/equipos/${enTaller.id_equipo}`)).body.data.estado_operativo).toBe('EN_MANTENIMIENTO');

    // Alta con estado distinto de Disponible: rechazada
    const altaTaller = await request(app).post('/api/equipos').set(auth(adminToken))
      .send({ articulo_id: 1001, numero_serie: 'TEST-MNT07-ALTA', deposito_propietario_id: 1, estado_operativo: 'EN_MANTENIMIENTO' });
    expect(altaTaller.status).toBe(400);
    expect(altaTaller.body.code).toBe('STATUS_MANAGED_BY_FLOW');

    // Baja y reactivación por sus rutas: permitidas
    const baja = await request(app).patch(`/api/equipos/${eq.id_equipo}/baja`).set(auth(adminToken))
      .send({ motivo: 'Prueba MNT-07' });
    expect(baja.status).toBe(200);
    expect(baja.body.data.estado_operativo).toBe('DE_BAJA');
    const react = await request(app).patch(`/api/equipos/${eq.id_equipo}/reactivar`).set(auth(adminToken)).send({});
    expect(react.status).toBe(200);
    expect(react.body.data.estado_operativo).toBe('DISPONIBLE');
  });

  it('MNT-07: la regularización crea una orden ABIERTA para equipos en taller sin orden y es idempotente', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const { db, regularizeWorkshopOrders, REGULARIZACION_FALLA } = await import('../src/config/database');
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[1];
    // Dato heredado: equipo marcado en taller sin orden (como permitía el selector viejo)
    db.execute("UPDATE equipos_biomedicos SET estado_operativo = 'EN_MANTENIMIENTO' WHERE id_equipo = ?", [eq.id_equipo]);

    const conn = new DatabaseSync(tempDbPath);
    try {
      expect(regularizeWorkshopOrders(conn)).toBe(1);
      expect(regularizeWorkshopOrders(conn)).toBe(0);
    } finally {
      conn.close();
    }

    const ficha = (await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data;
    expect(ficha.orden_activa_estado).toBe('ABIERTA');
    expect(ficha.orden_activa_falla).toBe(REGULARIZACION_FALLA);

    // Ningún equipo en taller queda sin orden activa (salvo los irreparables a la espera de la baja)
    const huerfanos = db.query<{ id_equipo: number }>(
      `SELECT e.id_equipo FROM equipos_biomedicos e
       WHERE e.estado_operativo = 'EN_MANTENIMIENTO'
         AND NOT EXISTS (SELECT 1 FROM mantenimientos_equipos m WHERE m.id_equipo = e.id_equipo
                         AND m.estado_orden IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION'))
         AND NOT EXISTS (SELECT 1 FROM mantenimientos_equipos u WHERE u.id_equipo = e.id_equipo AND u.resultado = 'IRREPARABLE')`
    );
    expect(huerfanos).toEqual([]);
  });

  it('MNT-08: pantalla Taller con semáforo por antigüedad, recordatorios, reclamos y contador en el Tablero', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const { db } = await import('../src/config/database');
    const { nowDbTimestamp } = await import('../src/utils/tiempo');
    const haceDias = (d: number) => nowDbTimestamp(new Date(Date.now() - d * 86400000 - 3600000));

    // Listado de activas, más antiguas primero, con semáforo calculado
    const activas = await request(app).get('/api/mantenimientos?estado=activas&orden=antiguedad').set(auth(guardiaToken));
    expect(activas.status).toBe(200);
    for (const o of activas.body.data) {
      expect(['REPORTADA', 'ABIERTA', 'EN_REPARACION']).toContain(o.estado_orden);
      expect(['VERDE', 'AMBAR', 'ROJO']).toContain(o.semaforo);
    }
    const dias = activas.body.data.map((o: any) => o.dias_en_taller);
    expect(dias).toEqual([...dias].sort((a: number, b: number) => b - a));

    expect((await request(app).get('/api/mantenimientos?semaforo=GRIS').set(auth(guardiaToken))).status).toBe(400);
    expect((await request(app).get('/api/mantenimientos?orden=fecha').set(auth(guardiaToken))).status).toBe(400);

    // Orden derivada hace 14 días: ámbar y dos recordatorios (7 y 14)
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[2];
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Falla de prueba' });
    expect(falla.status).toBe(201);
    const id = falla.body.data.id_mantenimiento;

    const reclamoAntes = await request(app).post(`/api/mantenimientos/${id}/reclamar`).set(auth(guardiaToken))
      .send({ nota: 'Llamado al taller' });
    expect(reclamoAntes.status).toBe(409);

    const derivada = await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
    expect(derivada.status).toBe(200);
    expect(derivada.body.data.semaforo).toBe('VERDE');

    db.execute('UPDATE mantenimientos_equipos SET fecha_envio = ? WHERE id_mantenimiento = ?', [haceDias(14), id]);
    const a14 = (await request(app).get(`/api/mantenimientos/${id}`).set(auth(guardiaToken))).body.data;
    expect(a14.dias_en_taller).toBe(14);
    expect(a14.semaforo).toBe('AMBAR');
    expect(a14.recordatorios_generados).toBe(2);
    expect(a14.proximo_recordatorio_en_dias).toBe(7);

    // 15 días: rojo y cuenta en el Tablero
    const tableroAntes = (await request(app).get('/api/dashboard/resumen')).body.data;
    db.execute('UPDATE mantenimientos_equipos SET fecha_envio = ? WHERE id_mantenimiento = ?', [haceDias(15), id]);
    const a15 = (await request(app).get(`/api/mantenimientos/${id}`).set(auth(guardiaToken))).body.data;
    expect(a15.semaforo).toBe('ROJO');
    const tableroDespues = (await request(app).get('/api/dashboard/resumen')).body.data;
    expect(tableroDespues.taller_en_rojo).toBe(tableroAntes.taller_en_rojo + 1);

    const rojas = (await request(app).get('/api/mantenimientos?estado=activas&semaforo=ROJO').set(auth(guardiaToken))).body.data;
    expect(rojas.some((o: any) => o.id_mantenimiento === id)).toBe(true);
    expect(rojas.every((o: any) => o.semaforo === 'ROJO')).toBe(true);

    const porServicio = (await request(app)
      .get(`/api/mantenimientos?estado=activas&servicio=${eq.deposito_propietario_id}`).set(auth(guardiaToken))).body.data;
    expect(porServicio.some((o: any) => o.id_mantenimiento === id)).toBe(true);
    expect(porServicio.every((o: any) => o.deposito_propietario_id === eq.deposito_propietario_id)).toBe(true);

    // Reclamo: nota obligatoria, queda la fecha y se audita
    const sinNota = await request(app).post(`/api/mantenimientos/${id}/reclamar`).set(auth(guardiaToken)).send({});
    expect(sinNota.status).toBe(400);
    const reclamo = await request(app).post(`/api/mantenimientos/${id}/reclamar`).set(auth(guardiaToken))
      .send({ nota: 'Llamé a Bioingeniería: esperan el repuesto' });
    expect(reclamo.status).toBe(200);
    expect(reclamo.body.data.fecha_reclamo).toBeTruthy();
    expect(reclamo.body.data.nota_reclamo).toBe('Llamé a Bioingeniería: esperan el repuesto');
    const audit = db.queryOne<{ motivo: string }>(
      "SELECT motivo FROM auditoria_cambios WHERE entidad = 'mantenimientos_equipos' AND entidad_id = ? ORDER BY id_auditoria DESC",
      [id]
    );
    expect(audit?.motivo).toMatch(/Reclamo al taller/);

    // Cambiar los umbrales no requiere tocar el código: con límite 20 vuelve a ámbar
    const cfg = await request(app).put('/api/configuracion/TALLER_LIMITE_DIAS').set(auth(adminToken)).send({ valor: 20 });
    expect(cfg.status).toBe(200);
    expect((await request(app).get(`/api/mantenimientos/${id}`).set(auth(guardiaToken))).body.data.semaforo).toBe('AMBAR');
    await request(app).put('/api/configuracion/TALLER_LIMITE_DIAS').set(auth(adminToken)).send({ valor: 15 });
  });

  it('MNT-09: historial por equipo con traslados, services, baja y reincidencia; paginado y de solo lectura', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[3];
    const id = eq.id_equipo;

    // Recorrido: préstamo -> devolución con LT8 -> falla -> taller -> recepción -> baja -> reactivación
    const prestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardiaToken))
      .send({ id_equipo: id, ubicacion_destino_id: 8 });
    expect(prestamo.status).toBe(201);
    const retorno = await request(app).post('/api/movimientos/retorno').set(auth(guardiaToken))
      .send({ id_equipo: id, desinfeccion_realizada: true });
    expect(retorno.status).toBe(200);
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: id, falla_declarada: 'Falla de prueba' });
    const idOrden = falla.body.data.id_mantenimiento;
    await request(app).post(`/api/mantenimientos/${idOrden}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
    const recibido = await request(app).post(`/api/mantenimientos/${idOrden}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO' });
    expect(recibido.status).toBe(200);
    await request(app).patch(`/api/equipos/${id}/baja`).set(auth(adminToken)).send({ motivo: 'Prueba de historial' });
    await request(app).patch(`/api/equipos/${id}/reactivar`).set(auth(adminToken)).send({});

    expect((await request(app).get(`/api/equipos/${id}/historial`)).status).toBe(401);
    const hist = await request(app).get(`/api/equipos/${id}/historial`).set(auth(guardiaToken));
    expect(hist.status).toBe(200);
    const tipos = hist.body.data.map((e: any) => e.tipo);
    const esperado = ['PRESTAMO', 'DEVOLUCION', 'FALLA', 'DERIVACION', 'RECEPCION', 'BAJA', 'REACTIVACION'];
    expect(tipos.filter((t: string) => esperado.includes(t)).slice(-7)).toEqual(esperado);
    const fechas = hist.body.data.map((e: any) => new Date(`${e.fecha.replace(' ', 'T')}Z`).getTime());
    expect(fechas).toEqual([...fechas].sort((a, b) => a - b));
    const devolucion = hist.body.data.filter((e: any) => e.tipo === 'DEVOLUCION').pop();
    expect(devolucion.lt8).toBe('CUMPLIDO');
    expect(devolucion.usuario).toBeTruthy();
    for (const e of hist.body.data) {
      expect(e).not.toHaveProperty('turno');
      expect(e).toHaveProperty('origen');
      expect(e).toHaveProperty('destino');
      expect(typeof e.detalle).toBe('string');
    }

    // Filtro por categoría y validación
    const soloTaller = await request(app).get(`/api/equipos/${id}/historial?categoria=MANTENIMIENTO`).set(auth(guardiaToken));
    expect(soloTaller.body.data.every((e: any) => e.categoria === 'MANTENIMIENTO')).toBe(true);
    expect((await request(app).get(`/api/equipos/${id}/historial?categoria=OTRA`).set(auth(guardiaToken))).status).toBe(400);

    // Paginación y orden inverso
    const total = hist.body.total;
    const p1 = await request(app).get(`/api/equipos/${id}/historial?limit=2&offset=0&orden=desc`).set(auth(guardiaToken));
    const p2 = await request(app).get(`/api/equipos/${id}/historial?limit=2&offset=2&orden=desc`).set(auth(guardiaToken));
    expect(p1.body.data).toHaveLength(2);
    expect(p1.body.total).toBe(total);
    expect(p1.body.data[0].tipo).toBe('REACTIVACION');
    expect(p2.body.data[0]).toEqual(hist.body.data[total - 3]);

    // Solo lectura: no hay rutas de escritura
    expect((await request(app).put(`/api/equipos/${id}/historial`).set(auth(adminToken)).send({})).status).toBe(404);
    expect((await request(app).delete(`/api/equipos/${id}/historial`).set(auth(adminToken))).status).toBe(404);
    expect((await request(app).post(`/api/equipos/${id}/historial`).set(auth(adminToken)).send({})).status).toBe(404);

    // Reincidencia: con umbral 2, un segundo ingreso a taller en 12 meses marca el equipo
    expect(hist.body.reincidencia.ingresos_12m).toBeGreaterThanOrEqual(1);
    await request(app).put('/api/configuracion/TALLER_REINCIDENCIA_INGRESOS').set(auth(adminToken)).send({ valor: 2 });
    const otra = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: id, falla_declarada: 'Falla de prueba' });
    expect(otra.status).toBe(201);
    const ficha = (await request(app).get(`/api/equipos/${id}`)).body.data;
    expect(ficha.ingresos_taller_12m).toBe(hist.body.reincidencia.ingresos_12m + 1);
    expect(ficha.reincidente).toBe(true);
    const enTaller = (await request(app).get('/api/mantenimientos?estado=activas').set(auth(guardiaToken))).body.data
      .find((o: any) => o.id_equipo === id);
    expect(enTaller.reincidente).toBe(true);
    await request(app).put('/api/configuracion/TALLER_REINCIDENCIA_INGRESOS').set(auth(adminToken)).send({ valor: 3 });
  });

  it('MNT-10: ciclo de vida de las alertas (retención, taller, lectura y resolución automática)', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const { db } = await import('../src/config/database');
    const { nowDbTimestamp } = await import('../src/utils/tiempo');
    const haceHoras = (h: number) => nowDbTimestamp(new Date(Date.now() - h * 3600000));
    const supArea = (await request(app).post('/api/auth/login').send({ login_name: 'sup_uti', password: '1234' })).body.data.token;
    const alertas = async (token: string, q = '') => (await request(app).get(`/api/alertas${q}`).set(auth(token))).body;

    expect((await request(app).get('/api/alertas')).status).toBe(401);

    // Retención: 49 h aviso, 73 h crítica (el aviso se resuelve), devolución resuelve todo
    const disponibles = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data;
    const eq = disponibles[4];
    const prestamo = await request(app).post('/api/movimientos/prestamo').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, ubicacion_destino_id: 8 });
    expect(prestamo.status).toBe(201);
    const idMov = prestamo.body.data.id_movimiento;
    db.execute('UPDATE movimientos_equipos SET fecha_salida = ? WHERE id_movimiento = ?', [haceHoras(49), idMov]);
    let lista = await alertas(adminToken);
    const aviso = lista.data.find((a: any) => a.id_movimiento === idMov);
    expect(aviso).toMatchObject({ tipo: 'RETENIDO_48H', severidad: 'AVISO', accion: 'REINGRESO', leida: false });

    db.execute('UPDATE movimientos_equipos SET fecha_salida = ? WHERE id_movimiento = ?', [haceHoras(73), idMov]);
    lista = await alertas(adminToken);
    const deMov = lista.data.filter((a: any) => a.id_movimiento === idMov);
    expect(deMov.map((a: any) => a.tipo)).toEqual(['RETENIDO_72H']);
    expect(deMov[0].severidad).toBe('CRITICA');
    // Supervisor General ve la retención; Supervisor de Área no recibe alertas
    expect((await alertas(guardiaToken)).data.some((a: any) => a.id_movimiento === idMov)).toBe(true);
    expect((await alertas(supArea)).data).toEqual([]);

    // Lectura por usuario
    const antes = lista.no_leidas;
    const leer = await request(app).post(`/api/alertas/${deMov[0].id_alerta}/leer`).set(auth(adminToken));
    expect(leer.status).toBe(200);
    const trasLeer = await alertas(adminToken);
    expect(trasLeer.no_leidas).toBe(antes - 1);
    expect(trasLeer.data.find((a: any) => a.id_alerta === deMov[0].id_alerta).leida).toBe(true);
    expect((await alertas(guardiaToken)).data.find((a: any) => a.id_alerta === deMov[0].id_alerta).leida).toBe(false);

    const ret = await request(app).post('/api/movimientos/retorno').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, desinfeccion_realizada: true });
    expect(ret.status).toBe(200);
    expect((await alertas(adminToken)).data.some((a: any) => a.id_movimiento === idMov)).toBe(false);
    const resueltas = (await alertas(adminToken, '?incluir_resueltas=1')).data.filter((a: any) => a.id_movimiento === idMov);
    expect(resueltas.length).toBe(2);
    expect(resueltas.every((a: any) => a.resuelta_el)).toBe(true);

    // Taller: a los 15 días, dos recordatorios y el límite; solo para ADMIN
    const eq2 = disponibles[5];
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq2.id_equipo, falla_declarada: 'Falla de prueba' });
    const idOrden = falla.body.data.id_mantenimiento;
    await request(app).post(`/api/mantenimientos/${idOrden}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
    db.execute('UPDATE mantenimientos_equipos SET fecha_envio = ? WHERE id_mantenimiento = ?', [haceHoras(15 * 24 + 1), idOrden]);
    const deOrden = (await alertas(adminToken)).data.filter((a: any) => a.id_mantenimiento === idOrden);
    expect(deOrden.map((a: any) => a.tipo).sort()).toEqual(['TALLER_LIMITE', 'TALLER_RECORDATORIO_7D', 'TALLER_RECORDATORIO_7D']);
    expect(deOrden.every((a: any) => a.accion === 'TALLER')).toBe(true);
    expect((await alertas(guardiaToken)).data.some((a: any) => a.id_mantenimiento === idOrden)).toBe(false);
    const ajena = await request(app).post(`/api/alertas/${deOrden[0].id_alerta}/leer`).set(auth(guardiaToken));
    expect(ajena.status).toBe(404);

    // Intento con otra serie: alerta de serie inconsistente (visible para el Supervisor General)
    const mal = await request(app).post(`/api/mantenimientos/${idOrden}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: 'OTRA-SERIE-36', resultado: 'REPARADO' });
    expect(mal.status).toBe(409);
    const serie = (await alertas(guardiaToken)).data.find((a: any) => a.id_mantenimiento === idOrden);
    expect(serie).toMatchObject({ tipo: 'SERIE_INCONSISTENTE', severidad: 'CRITICA' });

    // Cierre correcto: se resuelven solas
    const ok = await request(app).post(`/api/mantenimientos/${idOrden}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq2.numero_serie, resultado: 'REPARADO' });
    expect(ok.status).toBe(200);
    expect((await alertas(adminToken)).data.some((a: any) => a.id_mantenimiento === idOrden)).toBe(false);

    // Sin duplicados al reevaluar y "leer todas" deja el contador en cero
    const { AlertService } = await import('../src/services/alertService');
    const svc = new AlertService();
    svc.evaluar();
    expect(svc.evaluar().creadas).toBe(0);
    const todas = await request(app).post('/api/alertas/leer-todas').set(auth(adminToken));
    expect(todas.status).toBe(200);
    expect((await alertas(adminToken)).no_leidas).toBe(0);
  });

  it('MNT-11: tipo de mantenimiento y fechas de último y próximo service', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const { fechaClinica, calcularProximoService } = await import('../src/utils/fechas');
    const hoy = fechaClinica();
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[6];

    // Carga manual del historial previo: con frecuencia se calcula el próximo
    const manual = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ ultimo_service_fecha: '2026-06-01', tipo_ultimo_mantenimiento: 'PREVENTIVO', frecuencia_service_dias: 180 });
    expect(manual.status).toBe(200);
    expect(manual.body.data).toMatchObject({
      ultimo_service_fecha: '2026-06-01',
      proximo_service_fecha: '2026-11-28',
      tipo_ultimo_mantenimiento: 'PREVENTIVO',
      frecuencia_service_dias: 180,
    });
    expect((await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ ultimo_service_fecha: '2026-02-30' })).status).toBe(400);
    expect((await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ tipo_ultimo_mantenimiento: 'MAGICO' })).status).toBe(400);

    // Sin intervalo configurado no hay aviso de service; al configurarlo, el vencido alerta como crítico
    const sinAviso = (await request(app).get('/api/alertas').set(auth(adminToken))).body.data
      .find((a: any) => a.tipo === 'SERVICE_PROXIMO' && a.id_equipo === eq.id_equipo);
    expect(sinAviso).toBeUndefined();
    await request(app).put('/api/configuracion/SERVICE_AVISO_DIAS').set(auth(adminToken)).send({ valor: 30 });
    const vencida = (await request(app).get('/api/alertas').set(auth(adminToken))).body.data
      .find((a: any) => a.tipo === 'SERVICE_PROXIMO' && a.id_equipo === eq.id_equipo);
    expect(vencida?.severidad).toBe('CRITICA');

    // Service preventivo programado: la orden nace PREVENTIVO sin describir una falla
    const prev = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, tipo_mantenimiento: 'PREVENTIVO' });
    expect(prev.status).toBe(201);
    expect(prev.body.data.tipo_mantenimiento).toBe('PREVENTIVO');
    expect(prev.body.data.falla_declarada).toBe('Service preventivo programado');
    const id = prev.body.data.id_mantenimiento;
    await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Taller de prueba', taller_contacto: '351 000-0000' });
    const futura = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO', fecha_service: '2999-01-01' });
    expect(futura.status).toBe(400);
    const cierre = await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO' });
    expect(cierre.status).toBe(200);

    // Cerrar la orden actualiza el último service, su tipo y el próximo según la frecuencia
    const ficha = (await request(app).get(`/api/equipos/${eq.id_equipo}`)).body.data;
    expect(ficha.ultimo_service_fecha).toBe(hoy);
    expect(ficha.tipo_ultimo_mantenimiento).toBe('PREVENTIVO');
    expect(ficha.proximo_service_fecha).toBe(calcularProximoService(hoy, 180));
    // La alerta de service vencido se resolvió sola
    expect((await request(app).get('/api/alertas').set(auth(adminToken))).body.data
      .some((a: any) => a.tipo === 'SERVICE_PROXIMO' && a.id_equipo === eq.id_equipo)).toBe(false);

    // Una falla nace CORRECTIVO
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Falla de prueba' });
    expect(falla.body.data.tipo_mantenimiento).toBe('CORRECTIVO');
    await request(app).post(`/api/mantenimientos/${falla.body.data.id_mantenimiento}/anular`).set(auth(guardiaToken))
      .send({ motivo: 'Carga de prueba' });
  });

  it('MNT-12: filtro por habilitación ministerial y reporte por servicio', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const todos = (await request(app).get('/api/equipos')).body.data;
    const hab = (await request(app).get('/api/equipos?habilitado=1')).body.data;
    const tram = (await request(app).get('/api/equipos?habilitado=0')).body.data;
    expect(hab.every((e: any) => Number(e.habilitado_ministerio) === 1)).toBe(true);
    expect(tram.every((e: any) => Number(e.habilitado_ministerio) === 0)).toBe(true);
    expect(hab.length + tram.length).toBe(todos.length);
    expect((await request(app).get('/api/equipos?habilitado=2')).status).toBe(400);

    // Se combina con estado y servicio
    const dep = todos[0].deposito_propietario_id;
    const combinado = (await request(app).get(`/api/equipos?habilitado=0&estado=DISPONIBLE&deposito_id=${dep}`)).body.data;
    expect(combinado.every((e: any) =>
      Number(e.habilitado_ministerio) === 0 && e.estado_operativo === 'DISPONIBLE' && e.deposito_propietario_id === dep)).toBe(true);

    // Reporte: solo roles de gestión
    expect((await request(app).get('/api/reportes/habilitacion')).status).toBe(401);
    const supArea = (await request(app).post('/api/auth/login').send({ login_name: 'sup_uti', password: '1234' })).body.data.token;
    expect((await request(app).get('/api/reportes/habilitacion').set(auth(supArea))).status).toBe(403);
    const rep = await request(app).get('/api/reportes/habilitacion').set(auth(adminToken));
    expect(rep.status).toBe(200);
    const { totales, servicios, familias } = rep.body.data;

    // Los conteos coinciden con el inventario
    expect(totales.total).toBe(todos.length);
    expect(totales.habilitados).toBe(hab.length);
    expect(totales.en_tramite).toBe(tram.length);
    expect(totales.diferencia).toBe(totales.total - totales.habilitados);
    for (const s of servicios) {
      const delServicio = todos.filter((e: any) => e.deposito_propietario_id === s.deposito_id);
      expect(s.total).toBe(delServicio.length);
      expect(s.habilitados).toBe(delServicio.filter((e: any) => Number(e.habilitado_ministerio) === 1).length);
      expect(s.diferencia).toBe(s.total - s.habilitados);
    }
    expect(familias.reduce((n: number, f: any) => n + f.total, 0)).toBe(todos.length);

    // Tarjeta del Tablero
    const tablero = (await request(app).get('/api/dashboard/resumen')).body.data;
    expect(tablero.habilitacion).toEqual({ habilitados: hab.length, en_tramite: tram.length, total: todos.length });
  });

  it('MNT-13: planilla ministerial en JSON y Excel con el taller de los equipos en service', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const zlib = await import('node:zlib');
    const eq = (await request(app).get('/api/equipos?estado=DISPONIBLE')).body.data[7];

    // Equipo en service externo con remito
    const falla = await request(app).post('/api/mantenimientos/falla').set(auth(guardiaToken))
      .send({ id_equipo: eq.id_equipo, falla_declarada: 'Falla de prueba' });
    const id = falla.body.data.id_mantenimiento;
    const der = await request(app).post(`/api/mantenimientos/${id}/derivar`).set(auth(guardiaToken))
      .send({ taller_nombre: 'Service Oficial', taller_contacto: '351 222-3333' });
    expect(der.status).toBe(200);

    // La ficha técnica alimenta la planilla: denominación, marca, modelo, mantenimiento y observaciones
    const ficha = await request(app).put(`/api/equipos/${eq.id_equipo}`).set(auth(adminToken))
      .send({ marca: 'MarcaPrueba', modelo: 'M-1', denominacion_oficial: 'Equipo oficial de prueba', mantenimiento_tipo: 'EXTERNO', observaciones: 'Nota oficial' });
    expect(ficha.status).toBe(200);

    expect((await request(app).get('/api/reportes/planilla-ministerial')).status).toBe(401);
    const t0 = Date.now();
    const json = await request(app).get('/api/reportes/planilla-ministerial?formato=json').set(auth(adminToken));
    expect(json.status).toBe(200);
    expect(Date.now() - t0).toBeLessThan(3000);
    const activos = (await request(app).get('/api/equipos')).body.data;
    expect(json.body.count).toBe(activos.length);
    const fila = json.body.data.find((f: any) => f.numero_serie === eq.numero_serie);
    // El taller y su contacto son de uso interno: no van en las observaciones de la planilla oficial
    expect(fila.estado_actual).toContain('Service Oficial');
    expect(fila.estado_actual).toContain('351 222-3333');
    expect(fila.observaciones).not.toContain('Service Oficial');
    expect(fila).toMatchObject({ equipo: 'Equipo oficial de prueba', marca: 'MarcaPrueba', modelo: 'M-1', mantenimiento: 'Externo', observaciones: 'Nota oficial' });
    for (const k of ['servicio', 'equipo', 'marca', 'modelo', 'numero_serie', 'mantenimiento', 'persona', 'fecha_ultimo_service', 'cuit_propietario']) {
      expect(fila).toHaveProperty(k);
    }

    // Filtro por servicio; las bajas solo si se piden
    const porServicio = await request(app)
      .get(`/api/reportes/planilla-ministerial?servicio=${eq.deposito_propietario_id}`).set(auth(adminToken));
    expect(porServicio.body.data.every((f: any) => f.servicio === fila.servicio)).toBe(true);
    const conBajas = await request(app).get('/api/reportes/planilla-ministerial?incluir_bajas=1').set(auth(adminToken));
    expect(conBajas.body.count).toBeGreaterThanOrEqual(json.body.count);
    expect((await request(app).get('/api/reportes/planilla-ministerial?formato=pdf').set(auth(adminToken))).status).toBe(400);

    // Excel: paquete .xlsx válido con la hoja y los datos
    const xlsx = await request(app).get('/api/reportes/planilla-ministerial?formato=xlsx&expediente=EX-2026-77&localidad=Cordoba&director=Dr.%20Prueba').set(auth(adminToken))
      .buffer(true).parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    const buf: Buffer = xlsx.body;
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    // Recorre las entradas locales del ZIP y descomprime la hoja
    let off = 0;
    let hoja = '';
    while (buf.readUInt32LE(off) === 0x04034b50) {
      const comp = buf.readUInt32LE(off + 18);
      const nameLen = buf.readUInt16LE(off + 26);
      const extra = buf.readUInt16LE(off + 28);
      const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
      const data = buf.subarray(off + 30 + nameLen + extra, off + 30 + nameLen + extra + comp);
      if (name === 'xl/worksheets/sheet1.xml') hoja = zlib.inflateRawSync(data).toString('utf8');
      off += 30 + nameLen + extra + comp;
    }
    expect(hoja).toContain('N° de serie');
    expect(hoja).toContain(eq.numero_serie);
    expect(hoja).toContain('Mantenimiento (Interno / Externo)');
    expect(hoja).toContain('Servicio: ');
    expect(hoja).toContain('EX-2026-77');
    expect(hoja).toContain('Declaración jurada');
    expect(hoja).toContain('Dr. Prueba');
    expect(hoja).toContain('Nota oficial');
    expect(hoja).not.toContain('Service Oficial');

    await request(app).post(`/api/mantenimientos/${id}/recibir`).set(auth(guardiaToken))
      .send({ numero_serie_verificado: eq.numero_serie, resultado: 'REPARADO' });
  });

  it('MNT-14: reporte de calidad de datos con casos conocidos y regularización', async () => {
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    expect((await request(app).get('/api/reportes/calidad-datos').set(auth(guardiaToken))).status).toBe(403);

    // Equipo con serie ficticia (se elimina al final: no tiene historial)
    const alta = await request(app).post('/api/equipos').set(auth(adminToken))
      .send({ articulo_id: 4001, numero_serie: 'S/N 01', deposito_propietario_id: 1 });
    expect(alta.status).toBe(201);
    const idFicticio = alta.body.data.id_equipo;
    // Equipos con etiquetas de prueba (numeración fuera de rango): el test los crea, no depende de datos reales
    const idsAtipicos: number[] = [];
    for (const [i, sticker] of ['R-033333', 'R-10000'].entries()) {
      const a = await request(app).post('/api/equipos').set(auth(adminToken))
        .send({ articulo_id: 2001, numero_serie: `CALIDAD-ATIPICO-${i}`, numero_sticker: sticker, deposito_propietario_id: 1 });
      expect(a.status).toBe(201);
      idsAtipicos.push(a.body.data.id_equipo);
    }

    const rep = await request(app).get('/api/reportes/calidad-datos').set(auth(adminToken));
    expect(rep.status).toBe(200);
    const grupo = (tipo: string) => rep.body.data.grupos.find((g: any) => g.tipo === tipo);
    expect(grupo('SERIE_FICTICIA').equipos.some((c: any) => c.id_equipo === idFicticio)).toBe(true);
    const atipicos = grupo('CODIGO_ATIPICO').equipos.map((c: any) => c.numero_sticker);
    expect(atipicos).toEqual(expect.arrayContaining(['R-033333', 'R-10000']));
    expect(grupo('SIN_HABILITACION').cantidad).toBe(
      (await request(app).get('/api/equipos?habilitado=0')).body.data.length
    );

    // Regularizar exige justificación
    const sinObs = await request(app).put(`/api/reportes/calidad-datos/${idFicticio}/SERIE_FICTICIA`).set(auth(adminToken))
      .send({ regularizado: true });
    expect(sinObs.status).toBe(400);
    const noAplica = await request(app).put(`/api/reportes/calidad-datos/${idFicticio}/CODIGO_ATIPICO`).set(auth(adminToken))
      .send({ observacion: 'x' });
    expect(noAplica.status).toBe(404);
    const ok = await request(app).put(`/api/reportes/calidad-datos/${idFicticio}/SERIE_FICTICIA`).set(auth(adminToken))
      .send({ observacion: 'Placa ilegible: se pidió la serie al proveedor', regularizado: true });
    expect(ok.status).toBe(200);
    const tras = (await request(app).get('/api/reportes/calidad-datos').set(auth(adminToken))).body.data;
    const caso = tras.grupos.find((g: any) => g.tipo === 'SERIE_FICTICIA').equipos.find((c: any) => c.id_equipo === idFicticio);
    expect(caso).toMatchObject({ regularizado: true, observacion: 'Placa ilegible: se pidió la serie al proveedor' });
    expect(tras.pendientes).toBe(rep.body.data.pendientes - 1);

    // Exportable a Excel
    const xlsx = await request(app).get('/api/reportes/calidad-datos?formato=xlsx').set(auth(adminToken));
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');

    // La eliminación de un equipo sin historial arrastra sus revisiones de calidad
    expect((await request(app).delete(`/api/equipos/${idFicticio}`).set(auth(adminToken))).status).toBe(200);
    for (const id of idsAtipicos) {
      expect((await request(app).delete(`/api/equipos/${id}`).set(auth(adminToken))).status).toBe(200);
    }
  });

  it('Ficha técnica: marca, modelo, denominación, mantenimiento y observaciones se guardan, validan y limpian', async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const alta = await request(app).post('/api/equipos').set(auth).send({
      articulo_id: 2001, numero_serie: 'FICHA-TEC-001', deposito_propietario_id: 1,
      marca: '  Dräger ', modelo: 'Evita V300', denominacion_oficial: 'Respirador mecánico volumétrico', mantenimiento_tipo: 'externo', observaciones: 'Lleva filtro nuevo',
    });
    expect(alta.status).toBe(201);
    const id = alta.body.data.id_equipo;
    expect(alta.body.data).toMatchObject({ marca: 'Dräger', modelo: 'Evita V300', mantenimiento_tipo: 'EXTERNO', observaciones: 'Lleva filtro nuevo' });

    // Un valor inválido se rechaza y no cambia nada
    const mal = await request(app).put(`/api/equipos/${id}`).set(auth).send({ mantenimiento_tipo: 'A_VECES' });
    expect(mal.status).toBe(400);

    // Editar un solo dato conserva los demás; texto vacío lo borra
    const edit = await request(app).put(`/api/equipos/${id}`).set(auth).send({ modelo: 'Evita V500', observaciones: '   ' });
    expect(edit.status).toBe(200);
    expect(edit.body.data).toMatchObject({ marca: 'Dräger', modelo: 'Evita V500', mantenimiento_tipo: 'EXTERNO', observaciones: null });

    // Se ve al consultar el equipo
    const uno = await request(app).get(`/api/equipos/${id}`).set(auth);
    expect(uno.body.data.denominacion_oficial).toBe('Respirador mecánico volumétrico');

    expect((await request(app).delete(`/api/equipos/${id}`).set(auth)).status).toBe(200);
  });

  it('El Backoffice muestra qué puede hacer cada rol (solo ADMIN)', async () => {
    expect((await request(app).get('/api/usuarios/roles').set('Authorization', `Bearer ${guardiaToken}`)).status).toBe(403);
    const res = await request(app).get('/api/usuarios/roles').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const porRol = Object.fromEntries(res.body.data.map((r: any) => [r.rol, r.permisos]));
    expect(Object.keys(porRol).sort()).toEqual(['ADMIN', 'SUPERVISOR_AREA', 'SUPERVISOR_GENERAL', 'TECNICO']);
    expect(porRol.ADMIN.length).toBeGreaterThan(porRol.SUPERVISOR_GENERAL.length);
    expect(porRol.TECNICO).toContain('Recibir equipos del taller y cerrar órdenes');
    expect(porRol.TECNICO).not.toContain('Entregar equipos al taller');
  });

  it('ABM Ubicaciones, Artículos y Usuarios respeta reglas de integridad y registra Auditoría', async () => {
    // Crear artículo nuevo con categoría MONITOR
    const art = await request(app)
      .post('/api/articulos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Monitor Test Integración', categoria: 'MONITOR' });
    expect(art.status).toBe(201);

    // Crear ubicación nueva y luego eliminarla (sin uso)
    const loc = await request(app)
      .post('/api/ubicaciones')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Hab. Test 999', tipo_ubicacion: 'HABITACION', sector_piso: 'Piso Test' });
    expect(loc.status).toBe(201);

    const delLoc = await request(app)
      .delete(`/api/ubicaciones/${loc.body.data.id_ubicacion}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delLoc.status).toBe(200);

    // No se puede bloquear al último ADMIN activo (alejandra id=1)
    const blockLastAdmin = await request(app)
      .patch('/api/usuarios/1/estado')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ activo: false });
    expect(blockLastAdmin.status).toBe(409);

    // Log de auditoría accesible por ADMIN y con eventos registrados
    const audit = await request(app)
      .get('/api/auditoria?limit=20')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(audit.status).toBe(200);
    expect(audit.body.count).toBeGreaterThan(0);
  });

  it('ABM dinámico de Tipos de Equipo y Sedes funciona y protege integridad', async () => {
    const typeRes = await request(app)
      .post('/api/tipos-equipo')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Electrocardiógrafos' });
    expect(typeRes.status).toBe(201);
    const code = typeRes.body.data.codigo;
    expect(code).toBe('ELECTROCARDIOGRAFOS');

    const art = await request(app)
      .post('/api/articulos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Electrocardiógrafo Fukuda FX-8100', categoria: code });
    expect(art.status).toBe(201);
    expect(art.body.data.categoria_nombre).toBe('Electrocardiógrafos');

    // No permite eliminar tipo en uso por un modelo
    const blockedTypeDel = await request(app)
      .delete(`/api/tipos-equipo/${code}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedTypeDel.status).toBe(409);

    // Crear y eliminar sede sin uso
    const brRes = await request(app)
      .post('/api/ubicaciones/sucursales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Sede Anexo Test', direccion: 'Av. Colón 500' });
    expect(brRes.status).toBe(201);

    const delBr = await request(app)
      .delete(`/api/ubicaciones/sucursales/${brRes.body.data.id_sucursal}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delBr.status).toBe(200);
  });

  it('El Tablero muestra los tipos de equipo nuevos aunque todavía no tengan equipos cargados', async () => {
    const typeRes = await request(app)
      .post('/api/tipos-equipo')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Ecógrafos Test' });
    expect(typeRes.status).toBe(201);
    const code = typeRes.body.data.codigo;

    const summary = await request(app).get('/api/dashboard/resumen');
    expect(summary.status).toBe(200);
    const card = summary.body.data.categorias.find((c: any) => c.categoria === code);
    expect(card).toBeTruthy();
    expect(card.nombre_display).toBe('Ecógrafos Test');
    expect(card.total).toBe(0);

    // Los tipos con equipos siguen apareciendo una sola vez
    const codes = summary.body.data.categorias.map((c: any) => String(c.categoria).toUpperCase());
    expect(new Set(codes).size).toBe(codes.length);
  });
});
