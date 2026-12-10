import { UserRole } from '../models/types';

/**
 * MNT-03 (#29): matriz de permisos por rol.
 *
 * | Acción                                   | ADMIN | SUP. GENERAL | SUP. ÁREA | TÉCNICO |
 * |------------------------------------------|:-----:|:------------:|:---------:|:-------:|
 * | Registrar préstamos y retornos           |   ✓   |   ✓ (24 h)   |  ✓ (L-V)  |         |
 * | Reportar falla de un equipo              |   ✓   |      ✓       |     ✓     |         |
 * | Derivar a taller                         |   ✓   |      ✓       |           |         |
 * | Recibir del taller y cerrar la orden     |   ✓   |      ✓       |           |    ✓    |
 * | Consultar órdenes de mantenimiento       |   ✓   |      ✓       |     ✓     |    ✓    |
 * | Reportes de movimientos por turno        |   ✓   |      ✓       |           |         |
 * | Backoffice (equipos, ubicaciones, users) |   ✓   |              |           |         |
 *
 * Las acciones de mantenimiento se aplican en las rutas de MNT-02 (#28) y
 * siguientes; quedan definidas acá para usar una sola fuente.
 */
export const PERMISOS = {
  MOVIMIENTOS_REGISTRAR: ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA'],
  MOVIMIENTOS_REPORTE_TURNOS: ['ADMIN', 'SUPERVISOR_GENERAL'],
  MANTENIMIENTO_REPORTAR_FALLA: ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA'],
  MANTENIMIENTO_DERIVAR: ['ADMIN', 'SUPERVISOR_GENERAL'],
  MANTENIMIENTO_RECIBIR_CERRAR: ['ADMIN', 'SUPERVISOR_GENERAL', 'TECNICO'],
  MANTENIMIENTO_CONSULTAR: ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA', 'TECNICO'],
  /** MNT-12 / MNT-13: reportes de habilitación y planilla ministerial. */
  REPORTES_GESTION: ['ADMIN', 'SUPERVISOR_GENERAL'],
  BACKOFFICE: ['ADMIN'],
} satisfies Record<string, UserRole[]>;
