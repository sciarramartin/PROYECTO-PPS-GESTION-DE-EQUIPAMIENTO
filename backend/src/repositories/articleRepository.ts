import { db } from '../config/database';
import { Article, CreateArticleDTO, UpdateArticleDTO } from '../models/types';
import { ConflictError, NotFoundError } from '../errors/AppError';

export class ArticleRepository {
  private baseSelect = `
    SELECT
      a.articulo,
      a.nombre,
      COALESCE(a.categoria, 'OTRO') AS categoria,
      COALESCE(te.nombre, a.categoria, 'Otros Equipos') AS categoria_nombre,
      a.stock,
      a.baja,
      (a.baja IS NULL) = 1 AS activo,
      (SELECT COUNT(*) FROM equipos_biomedicos e WHERE e.articulo_id = a.articulo AND e.estado_operativo != 'DE_BAJA') AS equipos_count
    FROM articulos a
    LEFT JOIN tipos_equipo te ON te.codigo = UPPER(COALESCE(a.categoria, 'OTRO'))
  `;

  findAll(incluirInactivos = false): Article[] {
    let sql = this.baseSelect;
    if (!incluirInactivos) {
      sql += ' WHERE a.baja IS NULL';
    }
    sql += ' ORDER BY a.baja IS NOT NULL ASC, a.nombre ASC';
    return db.query<any>(sql).map((r) => ({
      ...r,
      activo: Boolean(r.activo),
      equipos_count: Number(r.equipos_count || 0),
    }));
  }

  findById(id: number): Article | null {
    const row = db.queryOne<any>(`${this.baseSelect} WHERE a.articulo = ?`, [id]);
    if (!row) return null;
    return {
      ...row,
      activo: Boolean(row.activo),
      equipos_count: Number(row.equipos_count || 0),
    };
  }

  create(dto: CreateArticleDTO): Article {
    const cleanName = dto.nombre.trim();
    const dup = db.queryOne<{ articulo: number }>(
      'SELECT articulo FROM articulos WHERE LOWER(nombre) = LOWER(?)',
      [cleanName]
    );
    if (dup) {
      throw ConflictError(`Ya existe un artículo/modelo llamado "${cleanName}".`);
    }

    const maxRow = db.queryOne<{ max_id: number }>('SELECT COALESCE(MAX(articulo), 4000) AS max_id FROM articulos');
    const nextId = Number(maxRow?.max_id || 4000) + 1;
    const categoria = (dto.categoria || 'OTRO').trim().toUpperCase();

    db.execute(
      "INSERT INTO articulos (articulo, nombre, stock, baja, categoria) VALUES (?, ?, 'S', NULL, ?)",
      [nextId, cleanName, categoria]
    );

    return this.findById(nextId)!;
  }

  update(id: number, dto: UpdateArticleDTO): Article {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Artículo/Modelo con ID ${id} no encontrado.`);
    }

    const nextName = dto.nombre !== undefined ? dto.nombre.trim() : current.nombre;
    if (nextName.toLowerCase() !== current.nombre.toLowerCase()) {
      const dup = db.queryOne<{ articulo: number }>(
        'SELECT articulo FROM articulos WHERE LOWER(nombre) = LOWER(?) AND articulo != ?',
        [nextName, id]
      );
      if (dup) {
        throw ConflictError(`Ya existe otro artículo/modelo llamado "${nextName}".`);
      }
    }

    const nextCategoria =
      dto.categoria !== undefined ? dto.categoria.trim().toUpperCase() : current.categoria;

    db.execute('UPDATE articulos SET nombre = ?, categoria = ? WHERE articulo = ?', [
      nextName,
      nextCategoria,
      id,
    ]);

    return this.findById(id)!;
  }

  setActive(id: number, activo: boolean): Article {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Artículo/Modelo con ID ${id} no encontrado.`);
    }

    db.execute("UPDATE articulos SET baja = CASE WHEN ? = 1 THEN NULL ELSE datetime('now') END WHERE articulo = ?", [
      activo ? 1 : 0,
      id,
    ]);

    return this.findById(id)!;
  }

  hardDelete(id: number): void {
    const current = this.findById(id);
    if (!current) {
      throw NotFoundError(`Artículo/Modelo con ID ${id} no encontrado.`);
    }

    const ref = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM equipos_biomedicos WHERE articulo_id = ?', [
      id,
    ]);
    if (Number(ref?.cnt || 0) > 0) {
      throw ConflictError(
        `No es posible eliminar este modelo porque tiene ${ref?.cnt} equipo(s) asociados. Puede desactivarlo en su lugar.`,
        { equipos: ref?.cnt },
        'HISTORY_EXISTS'
      );
    }

    db.execute('DELETE FROM articulos WHERE articulo = ?', [id]);
  }
}
