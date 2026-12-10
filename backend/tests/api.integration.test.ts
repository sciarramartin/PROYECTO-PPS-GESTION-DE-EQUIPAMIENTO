import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';

const sourceDb = path.resolve(__dirname, '../../database/clinica_biomedico.sqlite');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpvs-test-'));
const tempDbPath = path.join(tempDir, 'test_clinica.sqlite');

fs.copyFileSync(sourceDb, tempDbPath);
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

  it('MNT-03: el movimiento queda a nombre del usuario autenticado, con turno, aunque el cuerpo diga otro usuario', async () => {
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
    expect(['DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA']).toContain(loan.body.data.turno_salida);

    const ret = await request(app)
      .post('/api/movimientos/retorno')
      .set('Authorization', `Bearer ${guardiaToken}`)
      .send({ id_equipo: eq.id_equipo, desinfeccion_realizada: true, usuario_id: 1 });
    expect(ret.status).toBe(200);
    expect(ret.body.data.usuario_recibe_id).toBe(2);
    expect(ret.body.data.usuario_envia_id).toBe(areaId);
    expect(ret.body.data.turno_retorno).toBeTruthy();

    // Reporte por turno agrupable por usuario
    const turno = loan.body.data.turno_salida;
    const hoy = new Date().toISOString().slice(0, 10);
    const rep = await request(app)
      .get(`/api/movimientos?turno=${turno}&desde=${hoy}&hasta=${hoy}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rep.status).toBe(200);
    expect(rep.body.data.eventos.every((e: any) => e.turno === turno)).toBe(true);
    const grupoArea = rep.body.data.por_usuario.find((g: any) => g.usuario_id === areaId);
    expect(grupoArea.salidas).toBeGreaterThanOrEqual(1);

    const invalido = await request(app).get('/api/movimientos?turno=TARDE').set('Authorization', `Bearer ${adminToken}`);
    expect(invalido.status).toBe(400);
  });

  it('MNT-03: el Backoffice crea supervisores con turno asignado', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ login_name: 'sup_noche_test', password: '1234', nombre: 'Supervisor Nocturno', rol: 'SUPERVISOR_GENERAL', turno_asignado: 'NOCTURNO' });
    expect(res.status).toBe(201);
    expect(res.body.data.turno_asignado).toBe('NOCTURNO');

    const upd = await request(app)
      .put(`/api/usuarios/${res.body.data.id_usuarios}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ turno_asignado: 'FIN_DE_SEMANA' });
    expect(upd.body.data.turno_asignado).toBe('FIN_DE_SEMANA');

    const bad = await request(app)
      .put(`/api/usuarios/${res.body.data.id_usuarios}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ turno_asignado: 'TARDE' });
    expect(bad.status).toBe(400);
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
        'RETENCION_CRITICA_HORAS', 'SERVICE_AVISO_DIAS', 'TURNO_DIURNO_DESDE', 'TURNO_DIURNO_HASTA',
      ])
    );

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
    const hora = await request(app)
      .put('/api/configuracion/TURNO_DIURNO_DESDE')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ valor: '7am' });
    expect(hora.status).toBe(400);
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
