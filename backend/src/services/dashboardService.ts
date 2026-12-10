import { DashboardRepository } from '../repositories/dashboardRepository';
import { DashboardSummary } from '../models/types';
import { MaintenanceService } from './maintenanceService';

export class DashboardService {
  private repo = new DashboardRepository();
  private maintenance = new MaintenanceService();

  getDashboardSummary(): DashboardSummary {
    // MNT-08: órdenes en rojo (superan el límite de días en taller); se calcula en el servicio.
    const semaforo = this.maintenance.countBySemaforo();
    return { ...this.repo.getSummary(), taller_en_rojo: semaforo.ROJO, taller_en_ambar: semaforo.AMBAR };
  }
}
