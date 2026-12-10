import { ReportRepository } from '../repositories/reportRepository';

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
