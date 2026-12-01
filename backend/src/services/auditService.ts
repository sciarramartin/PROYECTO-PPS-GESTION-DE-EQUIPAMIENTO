import { AuditRepository, CreateAuditDTO, AuditEntry } from '../repositories/auditRepository';

export class AuditService {
  private repo = new AuditRepository();

  record(dto: CreateAuditDTO): void {
    this.repo.log(dto);
  }

  getLogs(filters?: { entidad?: string; accion?: string; limit?: number }): AuditEntry[] {
    return this.repo.findAll(filters);
  }
}
