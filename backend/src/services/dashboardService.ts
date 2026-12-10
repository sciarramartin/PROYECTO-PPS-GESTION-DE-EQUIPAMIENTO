import { DashboardRepository } from '../repositories/dashboardRepository';
import { DashboardSummary } from '../models/types';
import { MaintenanceService } from './maintenanceService';
import { ReportService } from './reportService';

export class DashboardService {
  private repo = new DashboardRepository();
  private maintenance = new MaintenanceService();

  getDashboardSummary(): DashboardSummary {
    // MNT-08: órdenes en rojo (superan el límite de días en taller); se calcula en el servicio.
    const semaforo = this.maintenance.countBySemaforo();
    // MNT-12: tarjeta "habilitados / en trámite" del Tablero.
    const hab = new ReportService().habilitacion().totales;
    return {
      ...this.repo.getSummary(),
      taller_en_rojo: semaforo.ROJO,
      taller_en_ambar: semaforo.AMBAR,
      habilitacion: { habilitados: hab.habilitados, en_tramite: hab.en_tramite, total: hab.total },
    };
  }
}
