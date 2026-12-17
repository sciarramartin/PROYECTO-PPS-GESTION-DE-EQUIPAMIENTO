/** PENDIENTE_TALLER: con falla reportada, bloqueado y ubicado en algún lugar, esperando que se lo entregue al taller. */
export type EstadoOperativo = 'DISPONIBLE' | 'EN_USO' | 'PENDIENTE_TALLER' | 'EN_MANTENIMIENTO' | 'DE_BAJA';
export type TipoUbicacion = 'HABITACION' | 'DEPOSITO' | 'SERVICIO' | 'TALLER';

export interface Equipment {
  id_equipo: number;
  articulo_id: number;
  nombre_articulo: string;
  categoria: string;
  categoria_nombre?: string;
  numero_serie: string;
  numero_sticker: string | null;
  codigo_qr: string;
  estado_operativo: EstadoOperativo;
  deposito_propietario_id: number;
  nombre_servicio_propietario: string;
  ubicacion_actual_id: number;
  nombre_ubicacion_actual: string;
  tipo_ubicacion_actual: TipoUbicacion;
  sector_piso: string | null;
  habilitado_ministerio: boolean;
  es_propio: boolean;
  propietario_tercero?: string | null;
  cuit_tercero?: string | null;
  motivo_baja?: string | null;
  fecha_baja?: string | null;
  /** MNT-04: orden de mantenimiento activa (si la hay). */
  orden_activa_id?: number | null;
  orden_activa_estado?: string | null;
  orden_activa_falla?: string | null;
  orden_activa_inconsistencia?: boolean | null;
  /** MNT-11 (#37): último y próximo service. */
  ultimo_service_fecha?: string | null;
  proximo_service_fecha?: string | null;
  tipo_ultimo_mantenimiento?: MaintenanceType | null;
  frecuencia_service_dias?: number | null;
  /** Ficha técnica (formulario del Ministerio). */
  marca?: string | null;
  modelo?: string | null;
  denominacion_oficial?: string | null;
  mantenimiento_tipo?: MantenimientoTipo | null;
  observaciones?: string | null;
  /** MNT-09 (#35): ingresos a taller en los últimos 12 meses y marca de reincidencia. */
  ingresos_taller_12m?: number;
  reincidente?: boolean;
  creado_el: string;
  actualizado_el: string;
}

export interface CreateEquipmentDTO {
  articulo_id: number;
  numero_serie: string;
  numero_sticker?: string | null;
  codigo_qr?: string;
  estado_operativo?: EstadoOperativo;
  deposito_propietario_id: number;
  ubicacion_actual_id?: number;
  habilitado_ministerio?: boolean;
  es_propio?: boolean;
  propietario_tercero?: string | null;
  cuit_tercero?: string | null;
  /** MNT-11 (#37): carga manual de fechas de service (YYYY-MM-DD). */
  ultimo_service_fecha?: string | null;
  proximo_service_fecha?: string | null;
  tipo_ultimo_mantenimiento?: MaintenanceType | null;
  frecuencia_service_dias?: number | null;
  marca?: string | null;
  modelo?: string | null;
  denominacion_oficial?: string | null;
  mantenimiento_tipo?: MantenimientoTipo | null;
  observaciones?: string | null;
}

/** Quién hace el mantenimiento del equipo según el formulario del Ministerio. */
export type MantenimientoTipo = 'INTERNO' | 'EXTERNO' | 'NO_REQUIERE';

/** MNT-11 (#37): tipo de mantenimiento. */
export type MaintenanceType = 'PREVENTIVO' | 'CORRECTIVO';

export interface UpdateEquipmentDTO extends Partial<CreateEquipmentDTO> {}

export interface Location {
  id_ubicacion: number;
  id_sucursal: number;
  nombre_sucursal?: string;
  nombre: string;
  tipo_ubicacion: TipoUbicacion;
  sector_piso: string | null;
  id_deposito_legacy?: number | null;
  nro_habitacion_legacy?: number | null;
  cama_legacy?: string | null;
  sector_legacy?: number | null;
  activo: boolean;
}

export interface Branch {
  id_sucursal: number;
  nombre: string;
  direccion: string | null;
  activo?: boolean;
  ubicaciones_count?: number;
}

export interface CreateBranchDTO {
  nombre: string;
  direccion?: string | null;
}

export interface UpdateBranchDTO {
  nombre?: string;
  direccion?: string | null;
}

export interface EquipmentType {
  codigo: string;
  nombre: string;
  activo: boolean;
  articulos_count?: number;
  creado_el?: string;
}

export interface CreateEquipmentTypeDTO {
  codigo?: string;
  nombre: string;
}

export interface UpdateEquipmentTypeDTO {
  nombre: string;
}

export interface Article {
  articulo: number;
  nombre: string;
  categoria: string;
  categoria_nombre?: string;
  stock: string;
  baja: string | null;
  activo: boolean;
  equipos_count?: number;
}

export interface CreateArticleDTO {
  nombre: string;
  categoria?: string;
}

export interface UpdateArticleDTO {
  nombre?: string;
  categoria?: string;
}

export interface CreateLocationDTO {
  id_sucursal?: number;
  nombre: string;
  tipo_ubicacion: TipoUbicacion;
  sector_piso?: string | null;
  nro_habitacion_legacy?: number | null;
  cama_legacy?: string | null;
  crear_deposito?: boolean;
}

export interface UpdateLocationDTO extends Partial<CreateLocationDTO> {}

export interface CategorySummary {
  categoria: string;
  nombre_display: string;
  total: number;
  disponibles: number;
  en_uso: number;
  /** Con la falla reportada, todavía sin entregar al taller. */
  pendiente_taller: number;
  en_mantenimiento: number;
}

export interface ServiceStockBreakdown {
  deposito_id: number;
  nombre_servicio: string;
  piso_sector?: string;
  total_equipos: number;
  disponibles: number;
  en_uso: number;
  en_mantenimiento: number;
  bombas_totales: number;
  bombas_disponibles: number;
  bombas_en_uso: number;
  bombas_taller: number;
  respiradores_totales: number;
  respiradores_disponibles: number;
  respiradores_en_uso: number;
  respiradores_taller: number;
}

export interface DashboardSummary {
  /** MNT-04: equipos con falla reportada que todavía no se entregaron al taller. */
  fallas_reportadas: number;
  /** MNT-08: órdenes activas que superan el límite de días en taller. */
  taller_en_rojo?: number;
  taller_en_ambar?: number;
  /** MNT-12: habilitación ministerial (sin bajas). */
  habilitacion?: { habilitados: number; en_tramite: number; total: number };
  categorias: CategorySummary[];
  bombas: {
    total: number;
    disponibles: number;
    en_uso: number;
    en_mantenimiento: number;
  };
  respiradores: {
    total: number;
    disponibles: number;
    en_uso: number;
    en_mantenimiento: number;
  };
  totales_globales: {
    total_equipos: number;
    disponibles: number;
    en_uso: number;
    pendiente_taller: number;
    en_mantenimiento: number;
  };
  desglose_por_servicio: ServiceStockBreakdown[];
}

export type EstadoMovimiento = 'EN_CURSO' | 'DEVUELTO' | 'RECLAMADO';

export interface Movement {
  id_movimiento: number;
  id_equipo: number;
  numero_serie?: string;
  numero_sticker?: string;
  nombre_articulo?: string;
  categoria?: string;
  ubicacion_origen_id: number;
  nombre_ubicacion_origen?: string;
  ubicacion_destino_id: number;
  nombre_ubicacion_destino?: string;
  sector_piso_destino?: string | null;
  ubicacion_retorno_id?: number | null;
  nombre_ubicacion_retorno?: string | null;
  fecha_salida: string;
  fecha_retorno_estimada?: string | null;
  fecha_retorno_real?: string | null;
  desinfeccion_realizada: boolean;
  usuario_envia_id?: number | null;
  nombre_usuario_envia?: string | null;
  usuario_recibe_id?: number | null;
  nombre_usuario_recibe?: string | null;
  estado_movimiento: EstadoMovimiento;
  observaciones?: string | null;
}

export interface CreateLoanDTO {
  id_equipo: number;
  ubicacion_destino_id: number;
  usuario_id?: number;
  observaciones?: string;
  horas_retorno_estimado?: number;
}

export type UserRole = 'ADMIN' | 'SUPERVISOR_GENERAL' | 'SUPERVISOR_AREA' | 'TECNICO';

export interface AuthUser {
  id_usuarios: number;
  login_name: string;
  nombre: string;
  email: string | null;
  rol: UserRole;
  activo: 'S' | 'N';
}

export interface CreateReturnDTO {
  id_equipo: number;
  desinfeccion_realizada: boolean;
  ubicacion_destino_id?: number;
  usuario_id?: number;
  observaciones?: string;
}

// ---------------------------------------------------------------------------
// MNT-01 (#27): órdenes de mantenimiento
// ---------------------------------------------------------------------------
export type MaintenanceStatus = 'REPORTADA' | 'ABIERTA' | 'EN_REPARACION' | 'CERRADA' | 'ANULADA';
export type MaintenanceResult = 'REPARADO' | 'IRREPARABLE';

/** Estados en los que la orden está activa (una sola por equipo). */
export const ACTIVE_MAINTENANCE_STATUSES: MaintenanceStatus[] = ['REPORTADA', 'ABIERTA', 'EN_REPARACION'];

export interface MaintenanceOrder {
  id_mantenimiento: number;
  id_equipo: number;
  estado_orden: MaintenanceStatus;
  /** MNT-11 (#37): CORRECTIVO desde una falla, PREVENTIVO para services programados. */
  tipo_mantenimiento: MaintenanceType;
  /** Observación de la falla (texto libre). */
  falla_declarada: string;
  fecha_reporte: string;
  usuario_reporta_id: number;
  ubicacion_origen_id: number | null;
  /** Ubicación donde esperó el equipo hasta entregarlo al taller. */
  ubicacion_espera_id: number | null;
  /** Nombre del taller al que se entregó (columna histórica proveedor_externo). Nulo hasta la derivación. */
  proveedor_externo: string | null;
  /** Contacto del taller (persona, teléfono o mail). */
  taller_contacto: string | null;
  /** Fecha de entrega física al taller; nula mientras está REPORTADA. */
  fecha_envio: string | null;
  usuario_entrego_id: number | null;
  motivo_demora: string | null;
  fecha_ultimo_recordatorio: string | null;
  fecha_reclamo: string | null;
  /** MNT-08 (#34): nota del último reclamo al taller o al proveedor. */
  nota_reclamo: string | null;
  fecha_devolucion: string | null;
  numero_serie_devuelto: string | null;
  /** MNT-06: hubo un intento de reingreso con otra serie (inconsistencia patrimonial). */
  inconsistencia_serie: boolean;
  serie_intento_fallido: string | null;
  fecha_inconsistencia: string | null;
  /** MNT-06: excepción ADMIN por serie ilegible o inexistente. */
  motivo_excepcion_serie: string | null;
  usuario_recibio_id: number | null;
  resultado: MaintenanceResult | null;
  fecha_cierre: string | null;
  observaciones: string | null;
}

/** Paso 1: reporte rápido de falla (bloquea el equipo). */
export interface CreateFailureReportDTO {
  /** Ubicación donde queda el equipo hasta entregarlo al taller. */
  ubicacion_espera_id?: number | null;
  id_equipo: number;
  falla_declarada: string;
  /** MNT-11: PREVENTIVO para un service programado (por defecto CORRECTIVO). */
  tipo_mantenimiento?: MaintenanceType;
  observaciones?: string | null;
}

/** Paso 2: derivación (entrega física al taller). */
export interface DeriveToWorkshopDTO {
  /** Nombre del taller (obligatorio). */
  taller_nombre: string;
  /** Contacto del taller (opcional). */
  taller_contacto?: string | null;
  /** Observación adicional de la entrega (opcional). */
  observaciones?: string | null;
}

/** Reingreso desde el taller y cierre. */
export interface CloseMaintenanceDTO {
  numero_serie_devuelto: string;
  resultado: MaintenanceResult;
  motivo_demora?: string | null;
  observaciones?: string | null;
}
