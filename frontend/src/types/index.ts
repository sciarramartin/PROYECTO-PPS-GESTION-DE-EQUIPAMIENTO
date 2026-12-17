/** PENDIENTE_TALLER ("Esperando taller"): con falla reportada y ubicado en algún lugar, todavía sin entregar al taller. */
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
  creado_el: string;
  actualizado_el: string;
  /** MNT-04: orden de mantenimiento activa (si la hay). */
  orden_activa_id?: number | null;
  orden_activa_estado?: MaintenanceStatus | null;
  orden_activa_falla?: string | null;
  /** MNT-06: hubo un intento de reingreso con otra serie. */
  orden_activa_inconsistencia?: boolean | number | null;
  /** MNT-09: ingresos a taller en 12 meses y marca de reincidencia. */
  ingresos_taller_12m?: number;
  reincidente?: boolean;
  /** MNT-11: último y próximo service. */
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
}

/** Quién hace el mantenimiento del equipo. */
export type MantenimientoTipo = 'INTERNO' | 'EXTERNO' | 'NO_REQUIERE';

export const MANTENIMIENTO_TIPO_LABEL: Record<MantenimientoTipo, string> = {
  INTERNO: 'Interno',
  EXTERNO: 'Externo',
  NO_REQUIERE: 'No requiere',
};

export interface EquipmentMeta {
  articulos: Array<{ articulo: number; nombre: string }>;
  depositos: Array<{ id_depositos: number; nombre: string; id_ubicacion: number | null }>;
  terceros: Array<{ propietario_tercero: string; cuit_tercero: string | null }>;
}

export interface CreateEquipmentDTO {
  articulo_id: number;
  numero_serie: string;
  numero_sticker?: string | null;
  codigo_qr?: string;
  estado_operativo?: EstadoOperativo;
  deposito_propietario_id: number;
  habilitado_ministerio?: boolean;
  es_propio?: boolean;
  /** MNT-11: carga manual de fechas de service. */
  ultimo_service_fecha?: string | null;
  proximo_service_fecha?: string | null;
  tipo_ultimo_mantenimiento?: MaintenanceType | null;
  frecuencia_service_dias?: number | null;
  marca?: string | null;
  modelo?: string | null;
  denominacion_oficial?: string | null;
  mantenimiento_tipo?: MantenimientoTipo | null;
  observaciones?: string | null;
  propietario_tercero?: string | null;
  cuit_tercero?: string | null;
}

export interface UpdateEquipmentDTO extends Partial<CreateEquipmentDTO> {
  ubicacion_actual_id?: number;
}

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
}

export interface UpdateLocationDTO extends Partial<CreateLocationDTO> {}

export interface CategorySummary {
  categoria: string;
  nombre_display: string;
  total: number;
  disponibles: number;
  en_uso: number;
  pendiente_taller?: number;
  en_mantenimiento: number;
}

export interface ServiceStockBreakdown {
  deposito_id: number;
  nombre_servicio: string;
  piso_sector?: string;
  total_equipos: number;
  disponibles: number;
  en_uso: number;
  pendiente_taller?: number;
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
  categorias?: CategorySummary[];
  /** MNT-04: equipos con falla reportada que todavía no se entregaron al taller. */
  fallas_reportadas?: number;
  /** MNT-08: órdenes activas que superan el límite de días en taller. */
  taller_en_rojo?: number;
  taller_en_ambar?: number;
  /** MNT-12: habilitación ministerial (sin bajas). */
  habilitacion?: { habilitados: number; en_tramite: number; total: number };
  bombas: {
    total: number;
    disponibles: number;
    en_uso: number;
    pendiente_taller?: number;
    en_mantenimiento: number;
  };
  respiradores: {
    total: number;
    disponibles: number;
    en_uso: number;
    pendiente_taller?: number;
    en_mantenimiento: number;
  };
  totales_globales: {
    total_equipos: number;
    disponibles: number;
    en_uso: number;
    pendiente_taller?: number;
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

export interface CreateReturnDTO {
  id_equipo: number;
  desinfeccion_realizada: boolean;
  ubicacion_destino_id?: number;
  usuario_id?: number;
  observaciones?: string;
}

export type NotificationType = 'WARNING' | 'ALERT' | 'INFO' | 'SUCCESS';
export type NotificationActionType = 'NAVIGATE_TAB' | 'OPEN_RETURN' | 'OPEN_LOAN' | 'VIEW_EQUIPMENT';

export type UserRole = 'ADMIN' | 'SUPERVISOR_GENERAL' | 'SUPERVISOR_AREA' | 'TECNICO';

export interface AuthUser {
  id_usuarios: number;
  login_name: string;
  nombre: string;
  email: string | null;
  rol: UserRole;
  activo: 'S' | 'N';
}

/** Qué puede hacer un rol (lo calcula el servidor desde la matriz de permisos). */
export interface RoleInfo {
  rol: UserRole;
  nombre: string;
  descripcion: string;
  permisos: string[];
}

export interface CreateUserDTO {
  login_name: string;
  password: string;
  nombre: string;
  email?: string | null;
  rol: UserRole;
}

export interface UpdateUserDTO {
  nombre?: string;
  email?: string | null;
  rol?: UserRole;
  password?: string;
}

export interface AuditEntry {
  id_auditoria: number;
  entidad: string;
  entidad_id: number | null;
  accion: string;
  usuario_id: number | null;
  usuario_nombre: string | null;
  datos_anteriores: any;
  datos_nuevos: any;
  motivo: string | null;
  correlation_id: string | null;
  creado_el: string;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  actionType: NotificationActionType;
  /** MNT-10: alerta operativa del backend que originó la notificación. */
  alertId?: number;
  actionPayload?: {
    tab?: 'dashboard' | 'equipos' | 'traslados' | 'taller' | 'ubicaciones' | 'admin';
    equipmentId?: number;
    equipmentCode?: string;
    locationName?: string;
  };
}

// MNT-03 (#29): permisos por rol

/** Roles que pueden registrar préstamos y retornos (misma matriz que el backend). */
export const ROLES_MOVIMIENTOS = ['ADMIN', 'SUPERVISOR_GENERAL', 'SUPERVISOR_AREA'] as const;

export interface ShiftReportEvent {
  tipo: 'SALIDA' | 'RETORNO';
  fecha: string;
  usuario_id: number | null;
  nombre_usuario: string | null;
  movimiento: Movement;
}

export interface ShiftReport {
  eventos: ShiftReportEvent[];
  por_usuario: Array<{ usuario_id: number | null; nombre_usuario: string; salidas: number; retornos: number; total: number }>;
}

// MNT-27 (#53): parámetros editables del sistema
export interface ConfigItem {
  clave: string;
  /** Nulo = sin configurar (solo parámetros opcionales). */
  valor: number | null;
  opcional?: boolean;
  tipo: 'ENTERO';
  grupo: string;
  etiqueta: string;
  unidad?: string;
  min?: number;
  max?: number;
  descripcion: string | null;
  actualizado_por: number | null;
  nombre_actualizado_por: string | null;
  actualizado_el: string | null;
}

// MNT-01 / MNT-02 (#27, #28): órdenes de mantenimiento
export type MaintenanceStatus = 'REPORTADA' | 'ABIERTA' | 'EN_REPARACION' | 'CERRADA' | 'ANULADA';
export type MaintenanceResult = 'REPARADO' | 'IRREPARABLE';
/** MNT-11 (#37): tipo de mantenimiento. */
export type MaintenanceType = 'PREVENTIVO' | 'CORRECTIVO';
/** MNT-12 (#38): reporte de habilitación ministerial. */
export interface HabilitacionItem {
  total: number;
  habilitados: number;
  en_tramite: number;
  diferencia: number;
  porcentaje_habilitado: number;
}
export interface HabilitacionReport {
  totales: HabilitacionItem;
  servicios: Array<HabilitacionItem & { deposito_id: number; nombre_servicio: string }>;
  familias: Array<HabilitacionItem & { categoria: string; nombre: string }>;
}

/** MNT-13 (#39): fila de la planilla para Regulación Sanitaria. */
export interface PlanillaItem {
  servicio: string;
  sede: string;
  equipo: string;
  marca: string;
  modelo: string;
  numero_serie: string;
  sticker: string;
  tipo_mantenimiento: string;
  fecha_ultimo_service: string;
  condicion: string;
  propietario: string;
  cuit_propietario: string;
  habilitado: string;
  /** Interno / Externo / No requiere. */
  mantenimiento: string;
  /** Persona física o jurídica titular (equipos no propios). */
  persona: string;
  observaciones: string;
  /** Uso interno: taller, falla o baja. No sale en la planilla oficial. */
  estado_actual: string;
}

/** Datos de la cabecera y del pie firmado de la planilla. */
export interface CabeceraPlanilla {
  expediente: string;
  localidad: string;
  director: string;
  matricula: string;
  cargo: string;
}

/** MNT-14 (#40): calidad de datos. */
export interface DataQualityCase {
  id_equipo: number;
  numero_serie: string;
  numero_sticker: string | null;
  articulo: string;
  servicio: string;
  estado_operativo: string;
  motivo: string;
  observacion: string | null;
  regularizado: boolean;
  revisado_por: string | null;
  revisado_el: string | null;
}
export interface DataQualityReport {
  total_casos: number;
  pendientes: number;
  grupos: Array<{ tipo: string; etiqueta: string; cantidad: number; pendientes: number; equipos: DataQualityCase[] }>;
}

/** MNT-10 (#36): alerta operativa calculada en el backend. */
export interface OperationalAlert {
  id_alerta: number;
  tipo: string;
  titulo: string;
  severidad: 'INFO' | 'AVISO' | 'CRITICA';
  mensaje: string;
  id_equipo: number | null;
  id_mantenimiento: number | null;
  id_movimiento: number | null;
  numero_serie: string | null;
  numero_sticker: string | null;
  nombre_articulo: string | null;
  creada_el: string;
  resuelta_el: string | null;
  leida: boolean;
  accion: 'REINGRESO' | 'TALLER' | 'INVENTARIO';
}

/** MNT-09 (#35): línea de tiempo por equipo. */
export type HistoryCategory = 'TRASLADO' | 'MANTENIMIENTO' | 'FICHA';
export interface EquipmentHistoryEvent {
  tipo:
    | 'PRESTAMO'
    | 'DEVOLUCION'
    | 'FALLA'
    | 'DERIVACION'
    | 'RECLAMO'
    | 'RECEPCION'
    | 'ANULACION'
    | 'ALTA'
    | 'CAMBIO_FICHA'
    | 'BAJA'
    | 'REACTIVACION';
  categoria: HistoryCategory;
  fecha: string;
  usuario: string | null;
  origen: string | null;
  destino: string | null;
  detalle: string;
  lt8?: 'CUMPLIDO' | 'NO_CUMPLIDO' | 'NO_APLICA';
  id_movimiento?: number;
  id_mantenimiento?: number;
}
export interface EquipmentHistoryResult {
  data: EquipmentHistoryEvent[];
  total: number;
  limit: number;
  offset: number;
  orden: 'asc' | 'desc';
  reincidencia: { ingresos_12m: number; umbral: number; reincidente: boolean };
}

/** MNT-08 (#34): verde menos de 7 días, ámbar hasta el límite, rojo desde el límite. */
export type WorkshopSemaphore = 'VERDE' | 'AMBAR' | 'ROJO';

export interface MaintenanceOrder {
  id_mantenimiento: number;
  id_equipo: number;
  numero_serie: string;
  numero_sticker: string | null;
  nombre_articulo: string;
  estado_operativo: string;
  estado_orden: MaintenanceStatus;
  tipo_mantenimiento?: MaintenanceType;
  /** Observación de la falla (texto libre). */
  falla_declarada: string;
  fecha_reporte: string;
  usuario_reporta_id: number;
  nombre_usuario_reporta: string | null;
  ubicacion_origen_id: number | null;
  nombre_ubicacion_origen: string | null;
  /** Dónde esperó el equipo hasta entregarlo al taller. */
  nombre_ubicacion_espera?: string | null;
  /** Dónde está el equipo ahora. */
  nombre_ubicacion_actual?: string | null;
  /** Nombre del taller al que se entregó el equipo. */
  proveedor_externo: string | null;
  taller_contacto: string | null;
  fecha_envio: string | null;
  usuario_entrego_id: number | null;
  nombre_usuario_entrego: string | null;
  motivo_demora: string | null;
  fecha_ultimo_recordatorio: string | null;
  fecha_reclamo: string | null;
  /** MNT-08: nota del último reclamo. */
  nota_reclamo?: string | null;
  fecha_devolucion: string | null;
  numero_serie_devuelto: string | null;
  inconsistencia_serie: boolean;
  serie_intento_fallido: string | null;
  fecha_inconsistencia: string | null;
  motivo_excepcion_serie: string | null;
  usuario_recibio_id: number | null;
  nombre_usuario_recibio: string | null;
  resultado: MaintenanceResult | null;
  fecha_cierre: string | null;
  observaciones: string | null;
  dias_en_taller: number;
  /** MNT-08: semáforo de permanencia (solo órdenes activas). */
  semaforo?: WorkshopSemaphore | null;
  recordatorios_generados?: number;
  proximo_recordatorio_en_dias?: number | null;
  deposito_propietario_id?: number;
  nombre_servicio_propietario?: string | null;
  /** MNT-09: reincidencia del equipo (listado y detalle). */
  ingresos_taller_12m?: number;
  reincidente?: boolean;
  /** MNT-05: services anteriores del mismo equipo (solo en el detalle). */
  services_anteriores?: MaintenanceOrder[];
}

export interface ReportFailureDTO {
  /** Ubicación donde queda el equipo hasta entregarlo al taller. */
  ubicacion_espera_id?: number | null;
  id_equipo: number;
  falla_declarada: string;
  observaciones?: string | null;
}

export interface DeriveDTO {
  taller_nombre: string;
  taller_contacto?: string | null;
  observaciones?: string | null;
}

export interface ReceiveDTO {
  /** Código leído de la etiqueta QR del equipo: alcanza para verificar que es el mismo equipo. */
  codigo_etiqueta?: string;
  /** Deja al equipo reparado en el taller, para llevarlo enseguida con un traslado. */
  mantener_ubicacion?: boolean;
  /** Ubicación donde queda el equipo reparado (por defecto, su servicio base). */
  ubicacion_destino_id?: number | null;
  numero_serie_verificado?: string;
  resultado: MaintenanceResult;
  /** MNT-11: tipo de mantenimiento realizado y fecha del service (AAAA-MM-DD). */
  tipo_mantenimiento?: MaintenanceType;
  fecha_service?: string;
  /** MNT-06: excepción ADMIN por serie ilegible o inexistente. */
  serie_ilegible?: boolean;
  motivo_excepcion_serie?: string | null;
  motivo_demora?: string | null;
  observaciones?: string | null;
}

export interface PatchMaintenanceDTO {
  estado_orden?: 'EN_REPARACION';
  motivo_demora?: string | null;
  taller_nombre?: string | null;
  taller_contacto?: string | null;
  reclamo?: boolean;
  recordatorio?: boolean;
  observaciones?: string | null;
}
