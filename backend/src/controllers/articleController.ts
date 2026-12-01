import { Request, Response, NextFunction } from 'express';
import { ArticleService } from '../services/articleService';
import { NotFoundError } from '../errors/AppError';

export class ArticleController {
  private service = new ArticleService();

  getAll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const incluirInactivos = req.query.incluir_inactivos === 'true' || req.query.incluir_inactivos === '1';
      const items = this.service.getAllArticles(incluirInactivos);
      res.json({ success: true, count: items.length, data: items });
    } catch (error) {
      next(error);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const item = this.service.getArticleById(Number(req.params.id));
      if (!item) throw NotFoundError('Artículo/Modelo no encontrado.');
      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const created = this.service.createArticle(req.body, req.user, req.correlationId);
      res.status(201).json({
        success: true,
        message: `Modelo "${created.nombre}" agregado al catálogo.`,
        data: created,
      });
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const updated = this.service.updateArticle(Number(req.params.id), req.body, req.user, req.correlationId);
      res.json({
        success: true,
        message: `Modelo "${updated.nombre}" actualizado.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  toggleStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const activo = Boolean(req.body?.activo);
      const updated = this.service.toggleArticleStatus(Number(req.params.id), activo, req.user, req.correlationId);
      res.json({
        success: true,
        message: updated.activo ? `Modelo "${updated.nombre}" reactivado.` : `Modelo "${updated.nombre}" desactivado.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  };

  hardDelete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      this.service.hardDeleteArticle(Number(req.params.id), req.user, req.correlationId);
      res.json({ success: true, message: 'Modelo eliminado definitivamente del catálogo.' });
    } catch (error) {
      next(error);
    }
  };
}
