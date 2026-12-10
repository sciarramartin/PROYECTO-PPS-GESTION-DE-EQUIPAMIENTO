import { PlanillaRow, ReportRepository } from '../repositories/reportRepository';
import { BadRequestError } from '../errors/AppError';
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
  observaciones: string;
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

/** Observación de la planilla: remito vigente si el equipo está ausente por service. */
export function observacionPlanilla(r: PlanillaRow): string {
  if (r.estado_operativo === 'DE_BAJA') return `Dado de baja${r.motivo_baja ? `: ${r.motivo_baja}` : ''}`;
  if (r.orden_estado === 'ABIERTA' || r.orden_estado === 'EN_REPARACION') {
    if (r.tipo_taller === 'EXTERNO') {
      return `Ausente por service externo${r.proveedor_externo ? ` (${r.proveedor_externo})` : ''}. Remito ${r.numero_remito_externo ?? 'sin número'}`;
    }
    return `En taller interno${r.numero_acta_papel ? ` (folio ${r.numero_acta_papel})` : ''}`;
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

/** Reportes de gestión (solo lectura). */
export class ReportService {
  private repo = new ReportRepository();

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
          equipo: r.familia ?? r.categoria,
          marca,
          modelo,
          numero_serie: r.numero_serie,
          sticker: r.numero_sticker ?? '',
          tipo_mantenimiento: r.tipo_ultimo_mantenimiento === 'PREVENTIVO' ? 'Preventivo' : r.tipo_ultimo_mantenimiento === 'CORRECTIVO' ? 'Correctivo' : '',
          fecha_ultimo_service: fechaAr(r.ultimo_service_fecha),
          condicion: propio ? 'Propio' : 'Comodato',
          propietario: propio ? 'Clínica Privada Vélez Sarsfield' : r.propietario_tercero ?? '',
          cuit_propietario: propio ? '' : r.cuit_tercero ?? '',
          habilitado: r.habilitado_ministerio === 1 ? 'Sí' : 'En trámite',
          observaciones: observacionPlanilla(r),
        };
      });
  }

  /** MNT-13: la misma planilla como Excel (.xlsx). */
  planillaXlsx(items: PlanillaItem[]): Buffer {
    return buildXlsx(
      'Planilla ministerial',
      PLANILLA_COLUMNAS.map((c) => c.titulo),
      items.map((i) => PLANILLA_COLUMNAS.map((c) => i[c.clave])),
      PLANILLA_COLUMNAS.map((c) => c.ancho)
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
