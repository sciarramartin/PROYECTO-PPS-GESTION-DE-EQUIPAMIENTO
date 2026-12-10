import { db } from '../config/database';

export interface ConfigRow {
  clave: string;
  valor: string;
  tipo: 'TEXTO' | 'ENTERO';
  descripcion: string | null;
  publico: number;
  actualizado_por: number | null;
  nombre_actualizado_por?: string | null;
  actualizado_el: string | null;
}

export class ConfigRepository {
  findAll(): ConfigRow[] {
    return db.query<ConfigRow>('SELECT * FROM configuracion_sistema');
  }

  findAllWithUser(): ConfigRow[] {
    return db.query<ConfigRow>(
      `SELECT c.*, u.nombre AS nombre_actualizado_por
       FROM configuracion_sistema c
       LEFT JOIN usuarios u ON u.id_usuarios = c.actualizado_por`
    );
  }

  /** Actualiza el valor; si la clave no existiera (base vieja), la crea. */
  upsert(clave: string, valor: string, tipo: 'TEXTO' | 'ENTERO', usuarioId: number | null, fecha: string): void {
    const res = db.execute(
      'UPDATE configuracion_sistema SET valor = ?, actualizado_por = ?, actualizado_el = ? WHERE clave = ?',
      [valor, usuarioId, fecha, clave]
    );
    if (res.changes === 0) {
      db.execute(
        `INSERT INTO configuracion_sistema (clave, valor, tipo, publico, actualizado_por, actualizado_el)
         VALUES (?, ?, ?, 1, ?, ?)`,
        [clave, valor, tipo, usuarioId, fecha]
      );
    }
  }
}
