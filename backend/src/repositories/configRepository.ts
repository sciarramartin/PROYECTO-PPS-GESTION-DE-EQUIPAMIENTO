import { db } from '../config/database';

export interface ConfigRow {
  clave: string;
  valor: string;
  tipo: 'TEXTO' | 'ENTERO';
  descripcion: string | null;
  publico: number;
  actualizado_el: string | null;
}

export class ConfigRepository {
  findByKey(clave: string): ConfigRow | null {
    return db.queryOne<ConfigRow>('SELECT * FROM configuracion_sistema WHERE clave = ?', [clave]);
  }

  findPublic(): ConfigRow[] {
    return db.query<ConfigRow>('SELECT * FROM configuracion_sistema WHERE publico = 1 ORDER BY clave');
  }
}
