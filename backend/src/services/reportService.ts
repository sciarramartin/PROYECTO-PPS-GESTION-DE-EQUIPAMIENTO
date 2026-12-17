import { PlanillaRow, ReportRepository } from '../repositories/reportRepository';
import { BadRequestError, NotFoundError } from '../errors/AppError';
import { nowDbTimestamp } from '../utils/tiempo';
import { buildXlsx } from '../utils/xlsx';

/**
 * MNT-13: marcas conocidas para separar marca y modelo del nombre del
 * artículo (el catálogo guarda un solo texto). Se reconoce la primera que
 * aparece; si ninguna, la marca queda vacía y el modelo es el nombre.
 */
const MARCAS = [
  'Nihon Kohden', 'B. Braun', 'Mindray', 'Neumovent', 'Leistung', 'LEXX', 'Philips', 'Dräger', 'Drager', 'Medtronic',
  'Zoll', 'Fresenius', 'Baxter', 'Covidien', 'Comen', 'Edan', 'Bistos', 'Tecme', 'Hamilton', 'Puritan Bennett',
  'GE', 'Schiller', 'Welch Allyn', 'Masimo', 'Nellcor', 'Samtronic', 'Hospira',
];

export function separarMarcaModelo(nombre: string): { marca: string; modelo: string } {
  for (const marca of MARCAS) {
    const re = new RegExp(`(^|\\s)${marca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'i');
    const m = re.exec(nombre);
    if (m) {
      const fin = m.index + m[0].length;
      const modelo = nombre.slice(fin).trim();
      return { marca, modelo: modelo || nombre.slice(0, m.index).trim() };
    }
  }
  return { marca: '', modelo: nombre };
}

export interface PlanillaItem {
  servicio: string;
  sede: string;
  equipo: string;
  marca: string;
  modelo: string;
  numero_serie: string;
  sticker: string;
  tipo_mantenimiento: string;
  fecha_ultimo_service: string;
  condicion: string;
  propietario: string;
  cuit_propietario: string;
  habilitado: string;
  /** Interno / Externo / No requiere (dato del equipo, como pide el formulario). */
  mantenimiento: string;
  /** Persona física o jurídica titular, solo si el equipo no es propio. */
  persona: string;
  /** Observación del equipo cargada en su ficha. */
  observaciones: string;
  /** Uso interno: taller, falla o baja. No sale en la planilla oficial. */
  estado_actual: string;
}

/** Columnas del formulario oficial (el servicio es el título de cada grupo). */
const COLUMNAS_OFICIALES: Array<{ clave: keyof PlanillaItem; titulo: string; ancho: number }> = [
  { clave: 'equipo', titulo: 'Equipo', ancho: 30 },
  { clave: 'marca', titulo: 'Marca', ancho: 16 },
  { clave: 'modelo', titulo: 'Modelo', ancho: 22 },
  { clave: 'numero_serie', titulo: 'N° de serie', ancho: 18 },
  { clave: 'mantenimiento', titulo: 'Mantenimiento (Interno / Externo)', ancho: 18 },
  { clave: 'fecha_ultimo_service', titulo: 'Fecha del último mantenimiento', ancho: 16 },
  { clave: 'persona', titulo: 'Persona física o jurídica', ancho: 26 },
  { clave: 'cuit_propietario', titulo: 'CUIT', ancho: 15 },
];

/** Columnas de la planilla oficial; "Habilitación" y "Observaciones" solo salen si algún equipo las necesita. */
export function columnasPlanilla(items: PlanillaItem[]) {
  const cols = [...COLUMNAS_OFICIALES];
  if (items.some((i) => i.habilitado !== 'Sí')) cols.push({ clave: 'habilitado', titulo: 'Habilitación', ancho: 13 });
  if (items.some((i) => i.observaciones)) cols.push({ clave: 'observaciones', titulo: 'Observaciones', ancho: 36 });
  return cols;
}

export interface CabeceraPlanilla {
  expediente?: string;
  localidad?: string;
  director?: string;
  matricula?: string;
  cargo?: string;
}

export const PLANILLA_COLUMNAS: Array<{ clave: keyof PlanillaItem; titulo: string; ancho: number }> = [
  { clave: 'servicio', titulo: 'Servicio', ancho: 24 },
  { clave: 'equipo', titulo: 'Equipo', ancho: 24 },
  { clave: 'marca', titulo: 'Marca', ancho: 14 },
  { clave: 'modelo', titulo: 'Modelo', ancho: 18 },
  { clave: 'numero_serie', titulo: 'N° de serie', ancho: 18 },
  { clave: 'tipo_mantenimiento', titulo: 'Tipo de mantenimiento', ancho: 14 },
  { clave: 'fecha_ultimo_service', titulo: 'Fecha último service', ancho: 14 },
  { clave: 'condicion', titulo: 'Condición', ancho: 11 },
  { clave: 'propietario', titulo: 'Propietario', ancho: 22 },
  { clave: 'cuit_propietario', titulo: 'CUIT propietario', ancho: 15 },
  { clave: 'habilitado', titulo: 'Habilitado', ancho: 11 },
  { clave: 'observaciones', titulo: 'Observaciones', ancho: 44 },
];

const fechaAr = (iso: string | null) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

/** Observación de la planilla: taller y contacto si el equipo está ausente por service. */
export function observacionPlanilla(r: PlanillaRow): string {
  if (r.estado_operativo === 'DE_BAJA') return `Dado de baja${r.motivo_baja ? `: ${r.motivo_baja}` : ''}`;
  if (r.orden_estado === 'ABIERTA' || r.orden_estado === 'EN_REPARACION') {
    return `En taller${r.proveedor_externo ? `: ${r.proveedor_externo}` : ''}${r.taller_contacto ? ` (${r.taller_contacto})` : ''}`;
  }
  if (r.orden_estado === 'REPORTADA') return 'Fuera de servicio por falla reportada';
  if (r.estado_operativo === 'EN_MANTENIMIENTO') return 'Fuera de servicio (pendiente de baja)';
  return '';
}

export interface HabilitacionItem {
  total: number;
  habilitados: number;
  en_tramite: number;
  /** Equipos reales menos habilitados: los que circulan fuera de la planilla oficial. */
  diferencia: number;
  porcentaje_habilitado: number;
}

const item = (total: number, habilitados: number, enTramite: number): HabilitacionItem => ({
  total,
  habilitados,
  en_tramite: enTramite,
  diferencia: total - habilitados,
  porcentaje_habilitado: total > 0 ? Math.round((habilitados / total) * 100) : 0,
});

// ---------------------------------------------------------------- MNT-14 (#40)
export type DataQualityType = 'SERIE_FICTICIA' | 'SIN_SERVICIO_BASE' | 'SIN_HABILITACION' | 'CODIGO_ATIPICO';

export const CALIDAD_ETIQUETAS: Record<DataQualityType, string> = {
  SERIE_FICTICIA: 'Serie ficticia o ilegible',
  SIN_SERVICIO_BASE: 'Sin servicio base',
  SIN_HABILITACION: 'Sin habilitación ministerial',
  CODIGO_ATIPICO: 'Código atípico o de prueba',
};

/** Series que no identifican al equipo: "S/N 01", "SIN SERIE", "N/A", "0000", "XXX", muy cortas. */
export function esSerieFicticia(serie: string): boolean {
  const s = serie.trim();
  if (s.length < 3) return true;
  if (/^(s\s*\/\s*n|s\.?\s*n\.?|sn|n\s*\/\s*a|na|sin\s*(n(u|ú)mero|nro|n°)?\s*(de\s*)?serie|ilegible)\b[\s\-_.#°]*\d{0,3}$/i.test(s)) return true;
  if (/^(0+|x+|-+|\?+)$/i.test(s)) return true;
  return /\b(prueba|test|demo)\b/i.test(s);
}

/** Servicio dueño genérico (taller, sin asignar, pool) en lugar de un servicio clínico. */
export function esServicioGenerico(nombre: string): boolean {
  return !nombre || /taller|mantenimiento|sin (servicio|asignar)|a asignar|pool|general|stock/i.test(nombre);
}

/** Stickers o QR de prueba: palabras de prueba o numeración fuera de rango (ej. R-033333, R-10000). */
export function esCodigoAtipico(sticker: string | null, qr: string): boolean {
  const st = (sticker ?? '').trim();
  if (/(prueba|test|demo|xxx)/i.test(st) || /(prueba|test|demo)/i.test(qr)) return true;
  const digitos = st.replace(/\D/g, '');
  return digitos.length >= 4;
}

export interface DataQualityCase {
  id_equipo: number;
  numero_serie: string;
  numero_sticker: string | null;
  articulo: string;
  servicio: string;
  estado_operativo: string;
  motivo: string;
  observacion: string | null;
  regularizado: boolean;
  revisado_por: string | null;
  revisado_el: string | null;
}

/** Reportes de gestión (solo lectura). */
export class ReportService {
  private repo = new ReportRepository();

  /** MNT-14 (#40): equipos con datos dudosos agrupados por tipo de inconsistencia. */
  calidadDatos() {
    const revisiones = new Map(this.repo.qualityReviews().map((r) => [`${r.id_equipo}:${r.tipo}`, r]));
    const grupos: Record<DataQualityType, DataQualityCase[]> = {
      SERIE_FICTICIA: [],
      SIN_SERVICIO_BASE: [],
      SIN_HABILITACION: [],
      CODIGO_ATIPICO: [],
    };
    for (const e of this.repo.qualityEquipment()) {
      const detectados: Array<[DataQualityType, string]> = [];
      if (esSerieFicticia(e.numero_serie)) detectados.push(['SERIE_FICTICIA', `Serie "${e.numero_serie}"`]);
      if (esServicioGenerico(e.nombre_servicio)) {
        detectados.push(['SIN_SERVICIO_BASE', e.nombre_servicio ? `Asignado a "${e.nombre_servicio}"` : 'Sin servicio']);
      }
      if (e.habilitado_ministerio !== 1) detectados.push(['SIN_HABILITACION', 'Fuera de la planilla ministerial']);
      if (esCodigoAtipico(e.numero_sticker, e.codigo_qr)) detectados.push(['CODIGO_ATIPICO', `Sticker "${e.numero_sticker ?? ''}"`]);
      for (const [tipo, motivo] of detectados) {
        const rev = revisiones.get(`${e.id_equipo}:${tipo}`);
        grupos[tipo].push({
          id_equipo: e.id_equipo,
          numero_serie: e.numero_serie,
          numero_sticker: e.numero_sticker,
          articulo: e.articulo,
          servicio: e.nombre_servicio,
          estado_operativo: e.estado_operativo,
          motivo,
          observacion: rev?.observacion ?? null,
          regularizado: rev?.regularizado === 1,
          revisado_por: rev?.nombre_usuario ?? null,
          revisado_el: rev?.actualizado_el ?? null,
        });
      }
    }
    const lista = (Object.keys(grupos) as DataQualityType[]).map((tipo) => ({
      tipo,
      etiqueta: CALIDAD_ETIQUETAS[tipo],
      cantidad: grupos[tipo].length,
      pendientes: grupos[tipo].filter((c) => !c.regularizado).length,
      equipos: grupos[tipo],
    }));
    return {
      total_casos: lista.reduce((n, g) => n + g.cantidad, 0),
      pendientes: lista.reduce((n, g) => n + g.pendientes, 0),
      grupos: lista,
    };
  }

  /** MNT-14: observación y marca "regularizado" de un caso. */
  guardarRevision(idEquipo: number, tipoIn: string, dto: { observacion?: unknown; regularizado?: unknown }, usuario: number): void {
    const tipo = String(tipoIn || '').toUpperCase() as DataQualityType;
    if (!CALIDAD_ETIQUETAS[tipo]) {
      throw BadRequestError(`Tipo inválido. Permitidos: ${Object.keys(CALIDAD_ETIQUETAS).join(', ')}`);
    }
    if (!Number.isInteger(idEquipo) || idEquipo <= 0) throw BadRequestError('Equipo inválido.');
    const obs = dto.observacion === undefined || dto.observacion === null ? null : String(dto.observacion).trim().slice(0, 500) || null;
    const regularizado = dto.regularizado === true || dto.regularizado === 1 || dto.regularizado === '1';
    if (regularizado && !obs) {
      throw BadRequestError('Para marcar un caso como regularizado indicá la justificación en la observación.');
    }
    const caso = this.calidadDatos().grupos.find((g) => g.tipo === tipo)?.equipos.find((c) => c.id_equipo === idEquipo);
    if (!caso) throw NotFoundError(`El equipo ${idEquipo} no tiene la inconsistencia ${tipo}.`);
    this.repo.saveQualityReview(idEquipo, tipo, obs, regularizado, usuario, nowDbTimestamp());
  }

  calidadDatosXlsx(): Buffer {
    const data = this.calidadDatos();
    const filas = data.grupos.flatMap((g) =>
      g.equipos.map((c) => [g.etiqueta, c.numero_sticker ?? '', c.numero_serie, c.articulo, c.servicio, c.motivo, c.regularizado ? 'Sí' : 'No', c.observacion ?? ''])
    );
    return buildXlsx(
      'Calidad de datos',
      ['Inconsistencia', 'Sticker', 'N° de serie', 'Modelo', 'Servicio', 'Detalle', 'Regularizado', 'Observación'],
      filas,
      [26, 12, 18, 36, 26, 30, 12, 50]
    );
  }

  /** MNT-13 (#39): filas de la planilla ministerial con los filtros pedidos. */
  planilla(filtros: { servicio?: number; sede?: number; incluir_bajas?: boolean }): PlanillaItem[] {
    if (filtros.servicio !== undefined && !Number.isInteger(filtros.servicio)) throw BadRequestError('Servicio inválido.');
    if (filtros.sede !== undefined && !Number.isInteger(filtros.sede)) throw BadRequestError('Sede inválida.');
    return this.repo
      .planilla({ deposito_id: filtros.servicio, id_sucursal: filtros.sede, incluir_bajas: filtros.incluir_bajas })
      .map((r) => {
        const { marca, modelo } = separarMarcaModelo(r.articulo);
        const propio = r.es_propio === 1;
        return {
          servicio: r.nombre_servicio,
          sede: r.nombre_sede ?? '',
          equipo: r.denominacion_oficial || (r.familia ?? r.categoria),
          marca: r.marca || marca,
          modelo: r.modelo || modelo,
          numero_serie: r.numero_serie,
          sticker: r.numero_sticker ?? '',
          tipo_mantenimiento: r.tipo_ultimo_mantenimiento === 'PREVENTIVO' ? 'Preventivo' : r.tipo_ultimo_mantenimiento === 'CORRECTIVO' ? 'Correctivo' : '',
          fecha_ultimo_service: fechaAr(r.ultimo_service_fecha),
          condicion: propio ? 'Propio' : 'Comodato',
          propietario: propio ? 'Clínica Privada Vélez Sarsfield' : r.propietario_tercero ?? '',
          cuit_propietario: propio ? '' : r.cuit_tercero ?? '',
          habilitado: r.habilitado_ministerio === 1 ? 'Sí' : 'En trámite',
          mantenimiento: r.mantenimiento_tipo === 'INTERNO' ? 'Interno' : r.mantenimiento_tipo === 'EXTERNO' ? 'Externo' : r.mantenimiento_tipo === 'NO_REQUIERE' ? 'No requiere' : '',
          persona: propio ? '' : r.propietario_tercero ?? '',
          observaciones: r.observaciones ?? '',
          estado_actual: observacionPlanilla(r),
        };
      });
  }

  /** MNT-13: la misma planilla como Excel (.xlsx). */
  planillaXlsx(items: PlanillaItem[], cabecera: CabeceraPlanilla = {}): Buffer {
    const cols = columnasPlanilla(items);
    const rows: Array<Array<string | number>> = [];
    const filasNegrita = new Set<number>();
    let servicioActual: string | null = null;
    for (const i of items) {
      if (i.servicio !== servicioActual) {
        servicioActual = i.servicio;
        filasNegrita.add(rows.length);
        rows.push([`Servicio: ${i.servicio}`, ...cols.slice(1).map(() => '')]);
      }
      rows.push(cols.map((c) => i[c.clave]));
    }
    const hoy = fechaAr(nowDbTimestamp());
    const dato = (etiqueta: string, v?: string) => `${etiqueta}: ${v?.trim() || '..................................'}`;
    return buildXlsx(
      'Planilla de equipamiento',
      cols.map((c) => c.titulo),
      rows,
      cols.map((c) => c.ancho),
      {
        antes: [
          ['Planilla de equipamiento biomédico — Dirección General de Regulación Sanitaria'],
          [`Establecimiento: Clínica Privada Vélez Sarsfield · ${dato('Localidad', cabecera.localidad)}`],
          [`${dato('Expediente N°', cabecera.expediente)} · Fecha: ${hoy} · ${items.length} equipos cargados en el sistema`],
          [],
        ],
        despues: [
          [],
          ['Declaración jurada: los datos consignados son correctos y reflejan el equipamiento del establecimiento.'],
          [],
          [dato('Firma', '')],
          [dato('Aclaración', cabecera.director)],
          [`${dato('Matrícula', cabecera.matricula)} · ${dato('Cargo', cabecera.cargo || 'Director médico')}`],
        ],
        filasNegrita,
      }
    );
  }

  /** MNT-12 (#38): equipos reales vs habilitados por servicio y por familia. */
  habilitacion() {
    const servicios = this.repo
      .habilitacionPorServicio()
      .map((s) => ({ deposito_id: s.deposito_id, nombre_servicio: s.nombre_servicio, ...item(s.total, s.habilitados, s.en_tramite) }))
      .sort((a, b) => b.diferencia - a.diferencia || a.nombre_servicio.localeCompare(b.nombre_servicio));
    const familias = this.repo
      .habilitacionPorFamilia()
      .map((f) => ({ categoria: f.categoria, nombre: f.nombre, ...item(f.total, f.habilitados, f.en_tramite) }));
    const tot = servicios.reduce(
      (acc, s) => ({ total: acc.total + s.total, habilitados: acc.habilitados + s.habilitados, en_tramite: acc.en_tramite + s.en_tramite }),
      { total: 0, habilitados: 0, en_tramite: 0 }
    );
    return { totales: item(tot.total, tot.habilitados, tot.en_tramite), servicios, familias };
  }
}
