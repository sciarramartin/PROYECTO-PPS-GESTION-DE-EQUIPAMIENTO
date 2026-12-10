import { invalidatePublicConfig } from '../components/common/configCache';
import {
  DashboardSummary,
  Equipment,
  Location,
  Movement,
  CreateLoanDTO,
  CreateReturnDTO,
  AuthUser,
  EquipmentMeta,
  CreateEquipmentDTO,
  UpdateEquipmentDTO,
  Branch,
  CreateBranchDTO,
  UpdateBranchDTO,
  CreateLocationDTO,
  UpdateLocationDTO,
  EquipmentType,
  CreateEquipmentTypeDTO,
  UpdateEquipmentTypeDTO,
  Article,
  CreateArticleDTO,
  UpdateArticleDTO,
  CreateUserDTO,
  UpdateUserDTO,
  AuditEntry,
  Turno,
  ShiftReport,
  ConfigItem,
  MaintenanceOrder,
  EquipmentHistoryResult,
  OperationalAlert,
  HabilitacionReport,
  PlanillaItem,
  DataQualityReport,
  ServiceProvider,
  ReportFailureDTO,
  DeriveDTO,
  ReceiveDTO,
  PatchMaintenanceDTO,
} from '../types';

export type PublicConfig = Record<string, string | number> & { LT8_MINUTOS: number };

const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || 'http://localhost:3001/api';
const TOKEN_STORAGE_KEY = 'cpvs_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/** Error de la API con el código HTTP (401 = sin sesión o vencida, 403 = rol sin permiso). */
export type ApiError = Error & { status?: number; code?: string; details?: any };

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const json = await res.json().catch(() => null);

  if (!res.ok || (json && json.success === false)) {
    const errMsg = json?.message || json?.detail || `Error HTTP ${res.status}`;
    const error = new Error(errMsg) as ApiError;
    error.status = res.status;
    error.code = json?.code;
    error.details = json?.details;
    throw error;
  }

  return json as T;
}

function planillaQuery(f: { servicio?: number; sede?: number; incluir_bajas?: boolean }, formato: 'json' | 'xlsx'): string {
  const p = new URLSearchParams({ formato });
  if (f.servicio) p.append('servicio', String(f.servicio));
  if (f.sede) p.append('sede', String(f.sede));
  if (f.incluir_bajas) p.append('incluir_bajas', '1');
  return p.toString();
}

export const api = {
  async login(login_name: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const json = await apiRequest<{ success: boolean; data: { token: string; user: AuthUser } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login_name, password }),
    });
    setStoredToken(json.data.token);
    return json.data;
  },

  async getMe(): Promise<AuthUser> {
    const json = await apiRequest<{ success: boolean; data: AuthUser }>('/auth/me');
    return json.data;
  },

  logout(): void {
    setStoredToken(null);
  },

  async getDashboardSummary(): Promise<DashboardSummary> {
    const json = await apiRequest<{ data: DashboardSummary }>('/dashboard/resumen');
    return json.data;
  },

  async getAllEquipment(filters?: { estado?: string; categoria?: string; deposito_id?: number; incluir_baja?: boolean }): Promise<Equipment[]> {
    const params = new URLSearchParams();
    if (filters?.estado) params.append('estado', filters.estado);
    if (filters?.categoria) params.append('categoria', filters.categoria);
    if (filters?.deposito_id) params.append('deposito_id', filters.deposito_id.toString());
    if (filters?.incluir_baja) params.append('incluir_baja', 'true');

    const json = await apiRequest<{ data: Equipment[] }>(`/equipos?${params.toString()}`);
    return json.data;
  },

  async searchEquipment(query: string): Promise<Equipment[]> {
    const json = await apiRequest<{ data: Equipment[] }>(`/equipos/buscar?q=${encodeURIComponent(query)}`);
    return json.data;
  },

  async getEquipmentMeta(): Promise<EquipmentMeta> {
    const json = await apiRequest<{ data: EquipmentMeta }>('/equipos/meta');
    return json.data;
  },

  async createEquipment(dto: CreateEquipmentDTO): Promise<{ success: boolean; message: string; data: Equipment }> {
    return apiRequest('/equipos', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async updateEquipment(id: number, dto: UpdateEquipmentDTO): Promise<{ success: boolean; message: string; data: Equipment }> {
    return apiRequest(`/equipos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  },

  async softDeleteEquipment(id: number, motivo: string): Promise<{ success: boolean; message: string; data: Equipment }> {
    return apiRequest(`/equipos/${id}/baja`, {
      method: 'PATCH',
      body: JSON.stringify({ motivo }),
    });
  },

  async restoreEquipment(id: number): Promise<{ success: boolean; message: string; data: Equipment }> {
    return apiRequest(`/equipos/${id}/reactivar`, {
      method: 'PATCH',
    });
  },

  async hardDeleteEquipment(id: number): Promise<{ success: boolean; message: string }> {
    return apiRequest(`/equipos/${id}`, {
      method: 'DELETE',
    });
  },

  async getAllLocations(filters?: { tipo?: string; incluir_inactivos?: boolean }): Promise<Location[]> {
    const params = new URLSearchParams();
    if (filters?.tipo) params.append('tipo', filters.tipo);
    if (filters?.incluir_inactivos) params.append('incluir_inactivos', 'true');

    const json = await apiRequest<{ data: Location[] }>(`/ubicaciones?${params.toString()}`);
    return json.data;
  },

  async getBranches(incluirInactivas = false): Promise<Branch[]> {
    const q = incluirInactivas ? '?incluir_inactivas=true' : '';
    const json = await apiRequest<{ data: Branch[] }>(`/ubicaciones/sucursales${q}`);
    return json.data;
  },

  async createBranch(dto: CreateBranchDTO): Promise<{ success: boolean; message: string; data: Branch }> {
    return apiRequest('/ubicaciones/sucursales', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async updateBranch(id: number, dto: UpdateBranchDTO): Promise<{ success: boolean; message: string; data: Branch }> {
    return apiRequest(`/ubicaciones/sucursales/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  },

  async toggleBranchStatus(id: number, activo: boolean): Promise<{ success: boolean; message: string; data: Branch }> {
    return apiRequest(`/ubicaciones/sucursales/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  async hardDeleteBranch(id: number): Promise<{ success: boolean; message: string }> {
    return apiRequest(`/ubicaciones/sucursales/${id}`, {
      method: 'DELETE',
    });
  },

  async getEquipmentTypes(incluirInactivos = false): Promise<EquipmentType[]> {
    const q = incluirInactivos ? '?incluir_inactivos=true' : '';
    const json = await apiRequest<{ data: EquipmentType[] }>(`/tipos-equipo${q}`);
    return json.data;
  },

  async createEquipmentType(dto: CreateEquipmentTypeDTO): Promise<{ success: boolean; message: string; data: EquipmentType }> {
    return apiRequest('/tipos-equipo', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async updateEquipmentType(codigo: string, dto: UpdateEquipmentTypeDTO): Promise<{ success: boolean; message: string; data: EquipmentType }> {
    return apiRequest(`/tipos-equipo/${encodeURIComponent(codigo)}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  },

  async toggleEquipmentTypeStatus(codigo: string, activo: boolean): Promise<{ success: boolean; message: string; data: EquipmentType }> {
    return apiRequest(`/tipos-equipo/${encodeURIComponent(codigo)}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  async hardDeleteEquipmentType(codigo: string): Promise<{ success: boolean; message: string }> {
    return apiRequest(`/tipos-equipo/${encodeURIComponent(codigo)}`, {
      method: 'DELETE',
    });
  },

  async createLocation(dto: CreateLocationDTO): Promise<{ success: boolean; message: string; data: Location }> {
    return apiRequest('/ubicaciones', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async updateLocation(id: number, dto: UpdateLocationDTO): Promise<{ success: boolean; message: string; data: Location }> {
    return apiRequest(`/ubicaciones/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  },

  async toggleLocationStatus(id: number, activo: boolean): Promise<{ success: boolean; message: string; data: Location }> {
    return apiRequest(`/ubicaciones/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  async hardDeleteLocation(id: number): Promise<{ success: boolean; message: string }> {
    return apiRequest(`/ubicaciones/${id}`, {
      method: 'DELETE',
    });
  },

  async getArticles(incluirInactivos = false): Promise<Article[]> {
    const q = incluirInactivos ? '?incluir_inactivos=true' : '';
    const json = await apiRequest<{ data: Article[] }>(`/articulos${q}`);
    return json.data;
  },

  async createArticle(dto: CreateArticleDTO): Promise<{ success: boolean; message: string; data: Article }> {
    return apiRequest('/articulos', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async updateArticle(id: number, dto: UpdateArticleDTO): Promise<{ success: boolean; message: string; data: Article }> {
    return apiRequest(`/articulos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  },

  async toggleArticleStatus(id: number, activo: boolean): Promise<{ success: boolean; message: string; data: Article }> {
    return apiRequest(`/articulos/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  async hardDeleteArticle(id: number): Promise<{ success: boolean; message: string }> {
    return apiRequest(`/articulos/${id}`, {
      method: 'DELETE',
    });
  },

  async getUsers(): Promise<AuthUser[]> {
    const json = await apiRequest<{ data: AuthUser[] }>('/usuarios');
    return json.data;
  },

  async createUser(dto: CreateUserDTO): Promise<{ success: boolean; message: string; data: AuthUser }> {
    return apiRequest('/usuarios', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async updateUser(id: number, dto: UpdateUserDTO): Promise<{ success: boolean; message: string; data: AuthUser }> {
    return apiRequest(`/usuarios/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  },

  async toggleUserStatus(id: number, activo: boolean): Promise<{ success: boolean; message: string; data: AuthUser }> {
    return apiRequest(`/usuarios/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  async getAuditLogs(filters?: { entidad?: string; accion?: string; limit?: number }): Promise<AuditEntry[]> {
    const params = new URLSearchParams();
    if (filters?.entidad) params.append('entidad', filters.entidad);
    if (filters?.accion) params.append('accion', filters.accion);
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const json = await apiRequest<{ data: AuditEntry[] }>(`/auditoria?${params.toString()}`);
    return json.data;
  },

  async createLoan(dto: CreateLoanDTO): Promise<{ success: boolean; message: string; data: Movement }> {
    return apiRequest<{ success: boolean; message: string; data: Movement }>('/movimientos/prestamo', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async createReturn(dto: CreateReturnDTO): Promise<{ success: boolean; message: string; data: Movement }> {
    return apiRequest<{ success: boolean; message: string; data: Movement }>('/movimientos/retorno', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async getActiveMovements(): Promise<Movement[]> {
    const json = await apiRequest<{ data: Movement[] }>('/movimientos/activos');
    return json.data;
  },

  async getMovementHistory(id_equipo?: number): Promise<Movement[]> {
    const url = id_equipo ? `/movimientos/historial?id_equipo=${id_equipo}` : '/movimientos/historial';
    const json = await apiRequest<{ data: Movement[] }>(url);
    return json.data;
  },

  async getShiftReport(filters: { turno?: Turno; desde?: string; hasta?: string; usuario_id?: number }): Promise<ShiftReport> {
    const params = new URLSearchParams();
    if (filters.turno) params.append('turno', filters.turno);
    if (filters.desde) params.append('desde', filters.desde);
    if (filters.hasta) params.append('hasta', filters.hasta);
    if (filters.usuario_id) params.append('usuario_id', String(filters.usuario_id));
    const json = await apiRequest<{ data: ShiftReport }>(`/movimientos?${params.toString()}`);
    return json.data;
  },

  // --- MNT-02 (#28): órdenes de mantenimiento ---
  async getMaintenanceOrders(filters?: {
    estado?: string;
    tipo_taller?: string;
    id_equipo?: number;
    antiguedad_min?: number;
    /** MNT-08: VERDE, AMBAR, ROJO. */
    semaforo?: string;
    /** MNT-08: servicio dueño del equipo. */
    servicio?: number;
    orden?: 'antiguedad';
    remito?: string;
    folio?: string;
    serie?: string;
  }): Promise<MaintenanceOrder[]> {
    const params = new URLSearchParams();
    if (filters?.remito) params.append('remito', filters.remito);
    if (filters?.folio) params.append('folio', filters.folio);
    if (filters?.serie) params.append('serie', filters.serie);
    if (filters?.estado) params.append('estado', filters.estado);
    if (filters?.tipo_taller) params.append('tipo_taller', filters.tipo_taller);
    if (filters?.id_equipo) params.append('id_equipo', String(filters.id_equipo));
    if (filters?.antiguedad_min !== undefined) params.append('antiguedad_min', String(filters.antiguedad_min));
    if (filters?.semaforo) params.append('semaforo', filters.semaforo);
    if (filters?.servicio) params.append('servicio', String(filters.servicio));
    if (filters?.orden) params.append('orden', filters.orden);
    const json = await apiRequest<{ data: MaintenanceOrder[] }>(`/mantenimientos?${params.toString()}`);
    return json.data;
  },

  async getMaintenanceOrder(id: number): Promise<MaintenanceOrder> {
    const json = await apiRequest<{ data: MaintenanceOrder }>(`/mantenimientos/${id}`);
    return json.data;
  },

  async getEquipmentMaintenance(idEquipo: number): Promise<MaintenanceOrder[]> {
    const json = await apiRequest<{ data: MaintenanceOrder[] }>(`/equipos/${idEquipo}/mantenimientos`);
    return json.data;
  },

  async reportFailure(dto: ReportFailureDTO): Promise<{ success: boolean; message: string; data: MaintenanceOrder }> {
    return apiRequest('/mantenimientos/falla', { method: 'POST', body: JSON.stringify(dto) });
  },

  async deriveMaintenance(id: number, dto: DeriveDTO): Promise<{ success: boolean; message: string; data: MaintenanceOrder }> {
    return apiRequest(`/mantenimientos/${id}/derivar`, { method: 'POST', body: JSON.stringify(dto) });
  },

  async receiveMaintenance(id: number, dto: ReceiveDTO): Promise<{ success: boolean; message: string; data: MaintenanceOrder }> {
    return apiRequest(`/mantenimientos/${id}/recibir`, { method: 'POST', body: JSON.stringify(dto) });
  },

  async patchMaintenance(id: number, dto: PatchMaintenanceDTO): Promise<{ success: boolean; message: string; data: MaintenanceOrder }> {
    return apiRequest(`/mantenimientos/${id}`, { method: 'PATCH', body: JSON.stringify(dto) });
  },

  // --- MNT-12 (#38): reporte de habilitación ministerial ---
  async getHabilitacionReport(): Promise<HabilitacionReport> {
    const json = await apiRequest<{ data: HabilitacionReport }>('/reportes/habilitacion');
    return json.data;
  },

  // --- MNT-13 (#39): planilla ministerial ---
  async getPlanillaMinisterial(f: { servicio?: number; sede?: number; incluir_bajas?: boolean }): Promise<PlanillaItem[]> {
    const json = await apiRequest<{ data: PlanillaItem[] }>(`/reportes/planilla-ministerial?${planillaQuery(f, 'json')}`);
    return json.data;
  },

  /** Descarga el Excel generado en el servidor (con la sesión del usuario). */
  async downloadPlanillaXlsx(f: { servicio?: number; sede?: number; incluir_bajas?: boolean }): Promise<Blob> {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/reportes/planilla-ministerial?${planillaQuery(f, 'xlsx')}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      const error = new Error(json?.message || json?.detail || `Error HTTP ${res.status}`) as ApiError;
      error.status = res.status;
      throw error;
    }
    return res.blob();
  },

  // --- MNT-25 (#51): proveedores de service externo ---
  async getProviders(incluirInactivos = false): Promise<ServiceProvider[]> {
    const json = await apiRequest<{ data: ServiceProvider[] }>(`/proveedores${incluirInactivos ? '?incluir_inactivos=1' : ''}`);
    return json.data;
  },

  async createProvider(dto: Partial<ServiceProvider>): Promise<{ message: string; data: ServiceProvider }> {
    return apiRequest('/proveedores', { method: 'POST', body: JSON.stringify(dto) });
  },

  async updateProvider(id: number, dto: Partial<ServiceProvider>): Promise<{ message: string; data: ServiceProvider }> {
    return apiRequest(`/proveedores/${id}`, { method: 'PUT', body: JSON.stringify(dto) });
  },

  async setProviderActive(id: number, activo: boolean): Promise<{ message: string; data: ServiceProvider }> {
    return apiRequest(`/proveedores/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) });
  },

  async deleteProvider(id: number): Promise<{ message: string }> {
    return apiRequest(`/proveedores/${id}`, { method: 'DELETE' });
  },

  // --- MNT-14 (#40): calidad de datos ---
  async getDataQuality(): Promise<DataQualityReport> {
    const json = await apiRequest<{ data: DataQualityReport }>('/reportes/calidad-datos');
    return json.data;
  },

  async saveDataQualityReview(idEquipo: number, tipo: string, dto: { observacion: string; regularizado: boolean }): Promise<void> {
    await apiRequest(`/reportes/calidad-datos/${idEquipo}/${tipo}`, { method: 'PUT', body: JSON.stringify(dto) });
  },

  async downloadDataQualityXlsx(): Promise<Blob> {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/reportes/calidad-datos?formato=xlsx`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const error = new Error(`Error HTTP ${res.status}`) as ApiError;
      error.status = res.status;
      throw error;
    }
    return res.blob();
  },

  // --- MNT-10 (#36): alertas operativas ---
  async getAlerts(): Promise<{ data: OperationalAlert[]; no_leidas: number }> {
    const json = await apiRequest<{ data: OperationalAlert[]; no_leidas: number }>('/alertas');
    return { data: json.data, no_leidas: json.no_leidas };
  },

  async readAlert(id: number): Promise<void> {
    await apiRequest(`/alertas/${id}/leer`, { method: 'POST' });
  },

  async readAllAlerts(): Promise<void> {
    await apiRequest('/alertas/leer-todas', { method: 'POST' });
  },

  /** MNT-09 (#35): línea de tiempo del equipo (solo lectura). */
  async getEquipmentHistory(
    idEquipo: number,
    opts: { categoria?: string; orden?: 'asc' | 'desc'; limit?: number; offset?: number } = {}
  ): Promise<EquipmentHistoryResult> {
    const params = new URLSearchParams();
    if (opts.categoria) params.append('categoria', opts.categoria);
    if (opts.orden) params.append('orden', opts.orden);
    if (opts.limit !== undefined) params.append('limit', String(opts.limit));
    if (opts.offset !== undefined) params.append('offset', String(opts.offset));
    const json = await apiRequest<EquipmentHistoryResult & { success: boolean }>(
      `/equipos/${idEquipo}/historial?${params.toString()}`
    );
    return { data: json.data, total: json.total, limit: json.limit, offset: json.offset, orden: json.orden, reincidencia: json.reincidencia };
  },

  /** MNT-08 (#34): reclamo al taller o al proveedor con nota. */
  async claimMaintenance(id: number, nota: string): Promise<{ success: boolean; message: string; data: MaintenanceOrder }> {
    return apiRequest(`/mantenimientos/${id}/reclamar`, { method: 'POST', body: JSON.stringify({ nota }) });
  },

  async cancelMaintenance(id: number, motivo: string): Promise<{ success: boolean; message: string; data: MaintenanceOrder }> {
    return apiRequest(`/mantenimientos/${id}/anular`, { method: 'POST', body: JSON.stringify({ motivo }) });
  },

  async getConfig(): Promise<ConfigItem[]> {
    const json = await apiRequest<{ data: ConfigItem[] }>('/configuracion');
    return json.data;
  },

  async updateConfig(clave: string, valor: string | number): Promise<{ success: boolean; message: string; data: ConfigItem }> {
    const res = await apiRequest<{ success: boolean; message: string; data: ConfigItem }>(
      `/configuracion/${encodeURIComponent(clave)}`,
      { method: 'PUT', body: JSON.stringify({ valor }) }
    );
    invalidatePublicConfig();
    return res;
  },

  async getPublicConfig(): Promise<PublicConfig> {
    const json = await apiRequest<{ data: PublicConfig }>('/configuracion/publica');
    return json.data;
  },

  async getActiveMovementByEquipment(id_equipo: number): Promise<Movement | null> {
    const json = await apiRequest<{ data: Movement | null }>(`/movimientos/equipo/${id_equipo}`);
    return json.data;
  },
};
