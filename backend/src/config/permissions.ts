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
 * | Reporte de movimientos por usuario       |   ✓   |      ✓       |           |         |
 * | Backoffice (equipos, ubicaciones, users) |   ✓   |              |           |         |
 *
 * Las acciones de mantenimiento se aplican en las rutas de MNT-02 (#28) y
 * siguientes; quedan definidas acá para usar una sola fuente.
 */
export const PERMISOS = {
  MOVIMIENTOS_REGISTRAR: ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA'],
  MOVIMIENTOS_REPORTE: ['ADMIN', 'SUPERVISOR_GENERAL'],
  MANTENIMIENTO_REPORTAR_FALLA: ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA'],
  MANTENIMIENTO_DERIVAR: ['ADMIN', 'SUPERVISOR_GENERAL'],
  MANTENIMIENTO_RECIBIR_CERRAR: ['ADMIN', 'SUPERVISOR_GENERAL', 'TECNICO'],
  MANTENIMIENTO_CONSULTAR: ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA', 'TECNICO'],
  /** MNT-12 / MNT-13: reportes de habilitación y planilla ministerial. */
  REPORTES_GESTION: ['ADMIN', 'SUPERVISOR_GENERAL'],
  BACKOFFICE: ['ADMIN'],
} satisfies Record<string, UserRole[]>;

/** Texto en lenguaje simple de cada permiso (solo para mostrarlo en el Backoffice). */
const PERMISO_ETIQUETAS: Record<keyof typeof PERMISOS, string> = {
  MOVIMIENTOS_REGISTRAR: 'Registrar préstamos y retornos de equipos',
  MOVIMIENTOS_REPORTE: 'Ver el reporte de movimientos por usuario',
  MANTENIMIENTO_REPORTAR_FALLA: 'Reportar fallas de equipos',
  MANTENIMIENTO_DERIVAR: 'Entregar equipos al taller',
  MANTENIMIENTO_RECIBIR_CERRAR: 'Recibir equipos del taller y cerrar órdenes',
  MANTENIMIENTO_CONSULTAR: 'Consultar las órdenes de mantenimiento',
  REPORTES_GESTION: 'Reportes de habilitación y planilla para Regulación Sanitaria',
  BACKOFFICE: 'Administrar el sistema: usuarios, equipos, catálogos y configuración',
};

const ROLES_INFO: Record<UserRole, { nombre: string; descripcion: string }> = {
  ADMIN: { nombre: 'Administración', descripcion: 'Control total del sistema.' },
  SUPERVISOR_GENERAL: { nombre: 'Supervisor general (24/7)', descripcion: 'Coordina la guardia y gestiona el circuito del taller.' },
  SUPERVISOR_AREA: { nombre: 'Supervisor de área', descripcion: 'Responsable de un servicio: mueve equipos y reporta fallas.' },
  TECNICO: { nombre: 'Técnico de taller', descripcion: 'Recibe los equipos reparados y consulta las órdenes.' },
};

/** Qué puede hacer cada rol, calculado desde la misma matriz que usa el servidor. */
export function permisosPorRol(): Array<{ rol: UserRole; nombre: string; descripcion: string; permisos: string[] }> {
  return (Object.keys(ROLES_INFO) as UserRole[]).map((rol) => ({
    rol,
    ...ROLES_INFO[rol],
    permisos: (Object.keys(PERMISOS) as Array<keyof typeof PERMISOS>)
      .filter((clave) => (PERMISOS[clave] as readonly UserRole[]).includes(rol))
      .map((clave) => PERMISO_ETIQUETAS[clave]),
  }));
}
