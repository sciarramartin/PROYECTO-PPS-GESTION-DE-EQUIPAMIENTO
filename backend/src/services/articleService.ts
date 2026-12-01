import { db } from '../config/database';
import { ArticleRepository } from '../repositories/articleRepository';
import { AuditRepository } from '../repositories/auditRepository';
import { Article, AuthUser, CreateArticleDTO, UpdateArticleDTO } from '../models/types';
import { BadRequestError, NotFoundError } from '../errors/AppError';

export class ArticleService {
  private repo = new ArticleRepository();
  private auditRepo = new AuditRepository();

  getAllArticles(incluirInactivos = false): Article[] {
    return this.repo.findAll(incluirInactivos);
  }

  getArticleById(id: number): Article | null {
    return this.repo.findById(id);
  }

  createArticle(dto: CreateArticleDTO, actor?: AuthUser, correlationId?: string): Article {
    if (!dto.nombre || dto.nombre.trim().length < 2) {
      throw BadRequestError('El nombre del artículo/modelo es obligatorio.');
    }

    return db.transaction(() => {
      const created = this.repo.create(dto);
      this.auditRepo.log({
        entidad: 'articulos',
        entidad_id: created.articulo,
        accion: 'INSERT',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_nuevos: created,
        motivo: `Alta de modelo ${created.nombre} (${created.categoria})`,
        correlation_id: correlationId,
      });
      return created;
    });
  }

  updateArticle(id: number, dto: UpdateArticleDTO, actor?: AuthUser, correlationId?: string): Article {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) throw NotFoundError(`Artículo con ID ${id} no encontrado.`);
      const updated = this.repo.update(id, dto);
      this.auditRepo.log({
        entidad: 'articulos',
        entidad_id: id,
        accion: 'UPDATE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        datos_nuevos: updated,
        motivo: `Edición de modelo ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  toggleArticleStatus(id: number, activo: boolean, actor?: AuthUser, correlationId?: string): Article {
    return db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) throw NotFoundError(`Artículo con ID ${id} no encontrado.`);
      const updated = this.repo.setActive(id, activo);
      this.auditRepo.log({
        entidad: 'articulos',
        entidad_id: id,
        accion: activo ? 'RESTORE' : 'SOFT_DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: { activo: before.activo },
        datos_nuevos: { activo: updated.activo },
        motivo: activo ? `Reactivación de modelo ${updated.nombre}` : `Desactivación de modelo ${updated.nombre}`,
        correlation_id: correlationId,
      });
      return updated;
    });
  }

  hardDeleteArticle(id: number, actor?: AuthUser, correlationId?: string): void {
    db.transaction(() => {
      const before = this.repo.findById(id);
      if (!before) throw NotFoundError(`Artículo con ID ${id} no encontrado.`);
      this.repo.hardDelete(id);
      this.auditRepo.log({
        entidad: 'articulos',
        entidad_id: id,
        accion: 'DELETE',
        usuario_id: actor?.id_usuarios,
        usuario_nombre: actor?.nombre,
        datos_anteriores: before,
        motivo: `Eliminación física de modelo ${before.nombre}`,
        correlation_id: correlationId,
      });
    });
  }
}
