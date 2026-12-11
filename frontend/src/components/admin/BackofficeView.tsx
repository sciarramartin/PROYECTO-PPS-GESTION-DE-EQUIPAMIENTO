import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  Monitor,
  Boxes,
  Building2,
  Users,
  History,
  Plus,
  Pencil,
  RotateCcw,
  Archive,
  Trash2,
  Power,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  X,
  Save,
  Layers,
  MapPin,
  SlidersHorizontal,
} from 'lucide-react';
import { ConfigPanel } from './ConfigPanel';
import { api } from '../../services/api';
import { Article, AuditEntry, AuthUser, RoleInfo, Branch, Equipment, EquipmentType, Location, UserRole } from '../../types';
import { formatEquipmentCode } from '../equipment/EquipmentTable';
import { useEscapeKey } from '../common/useEscapeKey';
import { InfoTip } from '../common/InfoTip';

// Vocabulario único de estados (el mismo que ve el operador en Inventario y Tablero)
const STATUS_LABELS: Record<string, string> = {
  DISPONIBLE: 'Disponible',
  EN_USO: 'En Paciente',
  PENDIENTE_TALLER: 'Esperando taller',
  EN_MANTENIMIENTO: 'En Taller',
  DE_BAJA: 'De Baja',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Inicio de sesión',
  INSERT: 'Alta',
  UPDATE: 'Modificación',
  SOFT_DELETE: 'Baja',
  RESTORE: 'Reactivación',
  STATUS_CHANGE: 'Cambio de estado',
  DELETE: 'Eliminación',
};

const AUDIT_ENTITY_LABELS: Record<string, string> = {
  equipos_biomedicos: 'Equipo',
  ubicaciones: 'Sector / Cama',
  articulos: 'Modelo',
  usuarios: 'Usuario',
  tipos_equipo: 'Tipo de equipo',
  sucursales: 'Sede',
  movimientos_equipos: 'Movimiento',
};

/** SQLite guarda CURRENT_TIMESTAMP en UTC ("YYYY-MM-DD HH:MM:SS"); lo mostramos en hora local. */
const formatAuditDate = (value: string): string => {
  const iso = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(iso.endsWith('Z') ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const AUDIT_PAGE_SIZE = 25;

interface BackofficeViewProps {
  /** Id del operador con sesión: evita que se bloquee a sí mismo. */
  currentUserId?: number;
  refreshKey?: number;
  onOpenCreateEquipment: () => void;
  onOpenEditEquipment: (eq: Equipment) => void;
  /** MNT-13: exportar la planilla ministerial. */
  onOpenPlanilla?: () => void;
  onOpenCreateLocation: () => void;
  onOpenEditLocation: (loc: Location) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
  onGlobalDataChanged: () => void;
}

type SubTab = 'equipos' | 'articulos' | 'tipos' | 'ubicaciones' | 'sedes' | 'usuarios' | 'configuracion' | 'auditoria';

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'ADMIN (Control Total)',
  SUPERVISOR_GENERAL: 'SUPERVISOR_GENERAL (24/7)',
  SUPERVISOR_AREA: 'SUPERVISOR_AREA',
  TECNICO: 'TECNICO (Taller)',
};

export const BackofficeView: React.FC<BackofficeViewProps> = ({
  currentUserId,
  refreshKey = 0,
  onOpenCreateEquipment,
  onOpenEditEquipment,
  onOpenPlanilla,
  onOpenCreateLocation,
  onOpenEditLocation,
  onNotify,
  onGlobalDataChanged,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('equipos');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  // Datos Backoffice
  const [allEquipment, setAllEquipment] = useState<Equipment[]>([]);
  const [eqFilter, setEqFilter] = useState<'ALL' | 'ACTIVOS' | 'DE_BAJA'>('ALL');
  const [articles, setArticles] = useState<Article[]>([]);
  const [equipmentTypes, setEquipmentTypes] = useState<EquipmentType[]>([]);
  const [allLocations, setAllLocations] = useState<Location[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [auditEntityFilter, setAuditEntityFilter] = useState<string>('ALL');
  // Por defecto se ocultan los inicios de sesión para que se vean los cambios reales
  const [auditActionFilter, setAuditActionFilter] = useState<'CAMBIOS' | 'ALL' | 'LOGIN'>('CAMBIOS');
  const [auditVisible, setAuditVisible] = useState<number>(AUDIT_PAGE_SIZE);

  // Modal Artículo
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [artNombre, setArtNombre] = useState('');
  const [artCategoria, setArtCategoria] = useState('BOMBA_INFUSION');

  // Modal Tipo de Equipo
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<EquipmentType | null>(null);
  const [typeNombre, setTypeNombre] = useState('');
  const [typeCodigo, setTypeCodigo] = useState('');

  // Modal Sede
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchNombre, setBranchNombre] = useState('');
  const [branchDireccion, setBranchDireccion] = useState('');

  // Modal Usuario
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [uLogin, setULogin] = useState('');
  const [uNombre, setUNombre] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRol, setURol] = useState<UserRole>('SUPERVISOR_AREA');
  const [uPassword, setUPassword] = useState('');
  const [roles, setRoles] = useState<RoleInfo[]>([]);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Escape cierra cualquiera de los modales del Backoffice
  useEscapeKey(articleModalOpen, () => setArticleModalOpen(false));
  useEscapeKey(typeModalOpen, () => setTypeModalOpen(false));
  useEscapeKey(branchModalOpen, () => setBranchModalOpen(false));
  useEscapeKey(userModalOpen, () => setUserModalOpen(false));

  // onNotify cambia en cada render del padre: si fuera dependencia, cada error volvería a pedir los datos sin parar.
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const loadSectionData = useCallback(async () => {
    setLoading(true);
    try {
      if (subTab === 'equipos') {
        const list = await api.getAllEquipment({ incluir_baja: true });
        setAllEquipment(list);
      } else if (subTab === 'articulos') {
        const [artList, typeList] = await Promise.all([api.getArticles(true), api.getEquipmentTypes(true)]);
        setArticles(artList);
        setEquipmentTypes(typeList);
      } else if (subTab === 'tipos') {
        const typeList = await api.getEquipmentTypes(true);
        setEquipmentTypes(typeList);
      } else if (subTab === 'ubicaciones') {
        const list = await api.getAllLocations({ incluir_inactivos: true });
        setAllLocations(list);
      } else if (subTab === 'sedes') {
        const list = await api.getBranches(true);
        setBranches(list);
      } else if (subTab === 'usuarios') {
        const [list, rolesInfo] = await Promise.all([api.getUsers(), api.getRoles().catch(() => [] as RoleInfo[])]);
        setUsers(list);
        setRoles(rolesInfo);
      } else if (subTab === 'auditoria') {
        const list = await api.getAuditLogs({
          entidad: auditEntityFilter === 'ALL' ? undefined : auditEntityFilter,
          limit: 500,
        });
        setAuditLogs(list);
        setAuditVisible(AUDIT_PAGE_SIZE);
      }
    } catch (err: any) {
      onNotifyRef.current('error', 'Error en Backoffice', err.message || 'No se pudo cargar la sección.');
    } finally {
      setLoading(false);
    }
  }, [subTab, auditEntityFilter]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData, refreshKey]);

  const handleRestoreEquipment = async (eq: Equipment) => {
    try {
      const res = await api.restoreEquipment(eq.id_equipo);
      onNotify('success', 'Equipo Reactivado', res.message);
      await loadSectionData();
      onGlobalDataChanged();
    } catch (err: any) {
      onNotify('error', 'Error al Reactivar', err.message);
    }
  };

  // --- Handlers Artículos ---
  const openCreateArticle = () => {
    setEditingArticle(null);
    setArtNombre('');
    setArtCategoria('BOMBA_INFUSION');
    setFormError(null);
    setArticleModalOpen(true);
  };

  const openEditArticle = (art: Article) => {
    setEditingArticle(art);
    setArtNombre(art.nombre);
    setArtCategoria(art.categoria || 'OTRO');
    setFormError(null);
    setArticleModalOpen(true);
  };

  const submitArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const res = editingArticle
        ? await api.updateArticle(editingArticle.articulo, { nombre: artNombre, categoria: artCategoria })
        : await api.createArticle({ nombre: artNombre, categoria: artCategoria });
      onNotify('success', 'Catálogo Actualizado', res.message);
      setArticleModalOpen(false);
      await loadSectionData();
      onGlobalDataChanged();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleArticle = async (art: Article) => {
    try {
      const res = await api.toggleArticleStatus(art.articulo, !art.activo);
      onNotify('success', 'Estado Actualizado', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'Operación Bloqueada', err.message);
    }
  };

  const deleteArticle = async (art: Article) => {
    try {
      const res = await api.hardDeleteArticle(art.articulo);
      onNotify('success', 'Modelo Eliminado', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'No se pudo eliminar', err.message);
    }
  };

  // --- Handlers Tipos de Equipo ---
  const openCreateType = () => {
    setEditingType(null);
    setTypeNombre('');
    setTypeCodigo('');
    setFormError(null);
    setTypeModalOpen(true);
  };

  const openEditType = (t: EquipmentType) => {
    setEditingType(t);
    setTypeNombre(t.nombre);
    setTypeCodigo(t.codigo);
    setFormError(null);
    setTypeModalOpen(true);
  };

  const submitType = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const res = editingType
        ? await api.updateEquipmentType(editingType.codigo, { nombre: typeNombre })
        : await api.createEquipmentType({ nombre: typeNombre, codigo: typeCodigo.trim() || undefined });
      onNotify('success', 'Tipos de Equipo', res.message);
      setTypeModalOpen(false);
      await loadSectionData();
      onGlobalDataChanged();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleType = async (t: EquipmentType) => {
    try {
      const res = await api.toggleEquipmentTypeStatus(t.codigo, !t.activo);
      onNotify('success', 'Tipo Actualizado', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'Operación Bloqueada', err.message);
    }
  };

  const deleteType = async (t: EquipmentType) => {
    try {
      const res = await api.hardDeleteEquipmentType(t.codigo);
      onNotify('success', 'Tipo Eliminado', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'No se pudo eliminar', err.message);
    }
  };

  // --- Handlers Sedes ---
  const openCreateBranch = () => {
    setEditingBranch(null);
    setBranchNombre('');
    setBranchDireccion('');
    setFormError(null);
    setBranchModalOpen(true);
  };

  const openEditBranch = (b: Branch) => {
    setEditingBranch(b);
    setBranchNombre(b.nombre);
    setBranchDireccion(b.direccion || '');
    setFormError(null);
    setBranchModalOpen(true);
  };

  const submitBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const res = editingBranch
        ? await api.updateBranch(editingBranch.id_sucursal, { nombre: branchNombre, direccion: branchDireccion || null })
        : await api.createBranch({ nombre: branchNombre, direccion: branchDireccion || null });
      onNotify('success', 'Sedes Actualizadas', res.message);
      setBranchModalOpen(false);
      await loadSectionData();
      onGlobalDataChanged();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleBranch = async (b: Branch) => {
    try {
      const res = await api.toggleBranchStatus(b.id_sucursal, !b.activo);
      onNotify('success', 'Sede Actualizada', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'Operación Bloqueada', err.message);
    }
  };

  const deleteBranch = async (b: Branch) => {
    try {
      const res = await api.hardDeleteBranch(b.id_sucursal);
      onNotify('success', 'Sede Eliminada', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'No se pudo eliminar', err.message);
    }
  };

  // --- Handlers Usuarios ---
  const openCreateUser = () => {
    setEditingUser(null);
    setULogin('');
    setUNombre('');
    setUEmail('');
    setURol('SUPERVISOR_AREA');
    setUPassword('');
    setFormError(null);
    setUserModalOpen(true);
  };

  const openEditUser = (u: AuthUser) => {
    setEditingUser(u);
    setULogin(u.login_name);
    setUNombre(u.nombre);
    setUEmail(u.email || '');
    setURol(u.rol);
    setUPassword('');
    setFormError(null);
    setUserModalOpen(true);
  };

  const submitUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const res = editingUser
        ? await api.updateUser(editingUser.id_usuarios, {
            nombre: uNombre,
            email: uEmail || null,
            rol: uRol,
            ...(uPassword.trim() ? { password: uPassword } : {}),
          })
        : await api.createUser({
            login_name: uLogin,
            password: uPassword,
            nombre: uNombre,
            email: uEmail || null,
            rol: uRol,
          });
      onNotify('success', 'Operadores Actualizados', res.message);
      setUserModalOpen(false);
      await loadSectionData();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const rolNombre = (rol: UserRole): string => roles.find((r) => r.rol === rol)?.nombre ?? ROLE_LABELS[rol];

  // Cambio de rol directo desde la lista (queda en Auditoría con el valor anterior y el nuevo)
  const changeRole = async (u: AuthUser, rol: UserRole) => {
    if (rol === u.rol) return;
    try {
      const res = await api.updateUser(u.id_usuarios, { rol });
      onNotify('success', 'Rol actualizado', `${u.login_name} ahora es ${rolNombre(rol)}.`);
      setUsers((list) => list.map((x) => (x.id_usuarios === u.id_usuarios ? res.data : x)));
    } catch (err: any) {
      onNotify('error', 'No se pudo cambiar el rol', err.message);
      await loadSectionData();
    }
  };

  const toggleUser = async (u: AuthUser) => {
    if (u.id_usuarios === currentUserId && u.activo === 'S') {
      onNotify('error', 'Operación no permitida', 'No podés bloquear tu propia cuenta: perderías el acceso al sistema.');
      return;
    }
    try {
      const res = await api.toggleUserStatus(u.id_usuarios, u.activo !== 'S');
      onNotify('success', 'Cuenta Actualizada', res.message);
      await loadSectionData();
    } catch (err: any) {
      onNotify('error', 'Operación Protegida', err.message);
    }
  };

  const q = search.trim().toLowerCase();

  const filteredEquipment = allEquipment.filter((e) => {
    if (eqFilter === 'ACTIVOS' && e.estado_operativo === 'DE_BAJA') return false;
    if (eqFilter === 'DE_BAJA' && e.estado_operativo !== 'DE_BAJA') return false;
    if (!q) return true;
    return (
      e.numero_serie.toLowerCase().includes(q) ||
      (e.numero_sticker && e.numero_sticker.toLowerCase().includes(q)) ||
      e.nombre_articulo.toLowerCase().includes(q) ||
      e.nombre_servicio_propietario.toLowerCase().includes(q)
    );
  });

  const filteredArticles = articles.filter(
    (a) => !q || a.nombre.toLowerCase().includes(q) || a.categoria.toLowerCase().includes(q)
  );

  const filteredLocations = allLocations.filter(
    (l) => !q || l.nombre.toLowerCase().includes(q) || (l.sector_piso && l.sector_piso.toLowerCase().includes(q))
  );

  const filteredTypes = equipmentTypes.filter(
    (t) => !q || t.nombre.toLowerCase().includes(q) || t.codigo.toLowerCase().includes(q)
  );

  const filteredBranches = branches.filter(
    (b) => !q || b.nombre.toLowerCase().includes(q) || (b.direccion && b.direccion.toLowerCase().includes(q))
  );

  const filteredUsers = users.filter(
    (u) =>
      !q ||
      u.login_name.toLowerCase().includes(q) ||
      u.nombre.toLowerCase().includes(q)
  );

  const bajasCount = allEquipment.filter((e) => e.estado_operativo === 'DE_BAJA').length;

  const filteredAudit = auditLogs.filter((log) => {
    if (auditActionFilter === 'CAMBIOS') return log.accion !== 'LOGIN';
    if (auditActionFilter === 'LOGIN') return log.accion === 'LOGIN';
    return true;
  });
  const visibleAudit = filteredAudit.slice(0, auditVisible);

  const auditEntityText = (log: AuditEntry) =>
    `${AUDIT_ENTITY_LABELS[log.entidad] ?? log.entidad}${log.entidad_id ? ` #${log.entidad_id}` : ''}`;

  return (
    <div className="space-y-5">
      {/* Encabezado Hub Backoffice */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200/80 text-cpvs-blue shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Panel de Administración y Backoffice CPVS
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Gestión integral (Alta, Edición, Baja Patrimonial Segura) de inventario, catálogos, sectores, usuarios y auditoría.
            </p>
          </div>
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <input
            type="text"
            placeholder="Filtrar en esta vista..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>
      </div>

      {/* Sub-Tabs de Navegación (Táctiles 42px+) */}
      <div
        role="tablist"
        aria-label="Secciones del Backoffice"
        className="flex items-center gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl border border-slate-200 overflow-x-auto"
      >
        {[
          { id: 'equipos', label: 'Equipos y Bajas', icon: Monitor },
          { id: 'articulos', label: 'Modelos', icon: Boxes },
          { id: 'tipos', label: 'Tipos de Equipo', icon: Layers },
          { id: 'ubicaciones', label: 'Sectores y Camas', icon: Building2 },
          { id: 'sedes', label: 'Sedes', icon: MapPin },
          { id: 'usuarios', label: 'Usuarios', icon: Users },
          { id: 'configuracion', label: 'Configuración', icon: SlidersHorizontal },
          { id: 'auditoria', label: 'Auditoría', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(tab.id as SubTab);
                setSearch('');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                active
                  ? 'bg-cpvs-blue text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Contenido por Sub-Tab */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-slate-400">Cargando registros administrativos...</div>
        ) : (
          <>
            {/* 1. EQUIPOS Y ARCHIVO DE BAJAS */}
            {subTab === 'equipos' && (
              <div>
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
                    {[
                      { id: 'ALL', label: `Todos (${allEquipment.length})` },
                      { id: 'ACTIVOS', label: `Operativos (${allEquipment.length - bajasCount})` },
                      { id: 'DE_BAJA', label: `Bajas (${bajasCount})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEqFilter(f.id as any)}
                        className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                          eqFilter === f.id ? 'bg-white text-cpvs-blue shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {onOpenPlanilla && (
                    <button
                      type="button"
                      onClick={onOpenPlanilla}
                      className="relative inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 cursor-pointer shrink-0"
                    >
                      <span>Exportar planilla</span>
                    <InfoTip texto="Descarga en PDF o Excel la planilla de equipos para Regulación Sanitaria (Ministerio de Salud)." /></button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenCreateEquipment}
                    className="relative inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuevo Equipo</span>
                  <InfoTip texto="Da de alta un equipo en el inventario con su serie, modelo y servicio. Se le genera su etiqueta con código QR." /></button>
                </div>

                {/* Vista Mobile / Tablet (< lg) Tarjetas */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredEquipment.map((eq) => (
                    <div key={eq.id_equipo} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-900 text-white">
                              {eq.numero_sticker ? formatEquipmentCode(eq.numero_sticker) : 'S/N'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                eq.estado_operativo === 'DE_BAJA'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : eq.estado_operativo === 'DISPONIBLE'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : eq.estado_operativo === 'EN_USO'
                                      ? 'bg-blue-50 text-cpvs-blue border border-blue-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {STATUS_LABELS[eq.estado_operativo] ?? eq.estado_operativo}
                            </span>
                            {!eq.es_propio && (
                              <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                Tercero
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-slate-900 mt-1 truncate">{eq.nombre_articulo}</p>
                          <p className="text-[11px] text-slate-500 font-mono">SN: {eq.numero_serie}</p>
                          <p className="text-[11px] text-slate-500 truncate">{eq.nombre_servicio_propietario}</p>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenEditEquipment(eq)}
                            className="relative inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-cpvs-blue bg-blue-50 border border-blue-200 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Gestionar</span>
                          <InfoTip texto="Abre la ficha completa: editar datos, dar de baja patrimonial o reactivar el equipo." /></button>
                          {eq.estado_operativo === 'DE_BAJA' && (
                            <button
                              type="button"
                              onClick={() => handleRestoreEquipment(eq)}
                              className="relative inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reactivar</span>
                            <InfoTip texto="Vuelve a poner en el inventario un equipo que estaba dado de baja." /></button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[16%]">Sticker / Serie</th>
                        <th className="py-3 px-3 w-[23%]">Modelo</th>
                        <th className="py-3 px-3 w-[18%]">Servicio Base</th>
                        <th className="py-3 px-3 w-[22%]">Estado / Propiedad</th>
                        <th className="py-3 px-3 w-[21%] text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredEquipment.map((eq) => (
                        <tr key={eq.id_equipo} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono">
                            <span className="font-bold text-slate-900">
                              {eq.numero_sticker ? formatEquipmentCode(eq.numero_sticker) : 'S/N'}
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate">{eq.numero_serie}</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-slate-800 block truncate" title={eq.nombre_articulo}>
                              {eq.nombre_articulo}
                            </span>
                            <span className="text-[11px] text-slate-400 block truncate">
                              {eq.estado_operativo === 'DE_BAJA'
                                ? eq.motivo_baja || 'Baja patrimonial'
                                : eq.habilitado_ministerio
                                  ? 'Habilitado Ministerio'
                                  : 'No declarado'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 truncate" title={eq.nombre_servicio_propietario}>
                            {eq.nombre_servicio_propietario}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                  eq.estado_operativo === 'DE_BAJA'
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : eq.estado_operativo === 'DISPONIBLE'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : eq.estado_operativo === 'EN_USO'
                                        ? 'bg-blue-50 text-cpvs-blue border border-blue-200'
                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {STATUS_LABELS[eq.estado_operativo] ?? eq.estado_operativo}
                              </span>
                              <span className="text-[11px] text-slate-500 truncate">
                                {eq.es_propio ? 'Propio' : `Tercero${eq.propietario_tercero ? ` (${eq.propietario_tercero})` : ''}`}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
            <div className="grid grid-cols-[100px_108px] justify-end gap-1">
              {eq.estado_operativo === 'DE_BAJA' ? (
                <button
                type="button"
                onClick={() => handleRestoreEquipment(eq)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-emerald-200"
              >
                <RotateCcw className="w-3 h-3" /> Reactivar
                <InfoTip texto={'Vuelve a poner este equipo en el inventario: estaba dado de baja.'} />
              </button>
              ) : (
                <span aria-hidden="true" />
              )}
              <button
                type="button"
                onClick={() => onOpenEditEquipment(eq)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-cpvs-blue bg-blue-50 hover:bg-cpvs-blue hover:text-white border border-blue-200"
              >
                <Pencil className="w-3 h-3" /> Gestionar
                <InfoTip texto={'Abre la ficha completa del equipo: editar sus datos, darlo de baja patrimonial o reactivarlo.'} />
              </button>
            </div>
          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 2. MODELOS / ARTÍCULOS */}
            {subTab === 'articulos' && (
              <div>
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold text-slate-600">
                    {filteredArticles.length} modelos electromédicos en catálogo
                  </span>
                  <button
                    type="button"
                    onClick={openCreateArticle}
                    className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuevo Modelo</span>
                  <InfoTip texto="Agrega un modelo al catálogo (por ejemplo, una bomba o un respirador nuevo) para poder cargar equipos de ese modelo." /></button>
                </div>

                {/* Vista Mobile / Tablet (< lg) Artículos */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredArticles.map((art) => (
                    <div key={art.articulo} className="p-3.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">{art.nombre}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-700">
                            {art.categoria}
                          </span>
                          <span className="text-cpvs-blue font-bold">{art.equipos_count ?? 0} equipos</span>
                          <span className={art.activo ? 'text-emerald-700 font-bold' : 'text-slate-400 font-bold'}>
                            {art.activo ? '● Activo' : '● Inactivo'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditArticle(art)}
                          className="p-1.5 rounded-lg text-cpvs-blue bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleArticle(art)}
                          className="p-1.5 rounded-lg text-amber-800 bg-amber-50 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        {(art.equipos_count || 0) === 0 ? (
                          <button
                            type="button"
                            onClick={() => deleteArticle(art)}
                            className="p-1.5 rounded-lg text-rose-700 bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button" tabIndex={-1} aria-hidden="true" disabled
                            
                            className="invisible p-1.5 rounded-lg text-rose-700 bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[8%]">ID</th>
                        <th className="py-3 px-3 w-[30%]">Nombre del Modelo / Marca</th>
                        <th className="py-3 px-3 w-[18%]">Categoría</th>
                        <th className="py-3 px-3 w-[10%] text-center">Equipos</th>
                        <th className="py-3 px-3 w-[10%] text-center">Estado</th>
                        <th className="py-3 px-3 w-[24%] text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredArticles.map((art) => (
                        <tr key={art.articulo} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-slate-500">#{art.articulo}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 truncate" title={art.nombre}>{art.nombre}</td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold truncate inline-block max-w-full">
                              {art.categoria}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-cpvs-blue">
                            {art.equipos_count ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {art.activo ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Activo
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400 font-bold text-[11px]">
                                <XCircle className="w-3.5 h-3.5" /> Inactivo
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
            <div className="grid grid-cols-[76px_96px_34px] justify-end gap-1">
              <button
                type="button"
                onClick={() => openEditArticle(art)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-cpvs-blue bg-blue-50 hover:bg-cpvs-blue hover:text-white"
              >
                <Pencil className="w-3 h-3" /> Editar
                <InfoTip texto={'Cambia el nombre y la categoría del modelo.'} />
              </button>
              <button
                type="button"
                onClick={() => toggleArticle(art)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-amber-800 bg-amber-50 hover:bg-amber-100"
              >
                <Power className="w-3 h-3" /> {art.activo ? 'Desactivar' : 'Activar'}
                <InfoTip texto={art.activo ? 'Desactivar oculta el modelo al cargar equipos nuevos. Los equipos que ya existen no se modifican. Se puede volver a activar.' : 'Activar vuelve a mostrar el modelo para cargar equipos nuevos.'} />
              </button>
              {(art.equipos_count || 0) === 0 ? (
                <button
                type="button"
                onClick={() => deleteArticle(art)}
                aria-label="Eliminar"
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white"
              >
                <Trash2 className="w-3.5 h-3.5" /> 
                <InfoTip texto={'Elimina el modelo de forma definitiva. Solo se puede si no tiene equipos asociados.'} />
              </button>
              ) : (
                <span aria-hidden="true" />
              )}
            </div>
          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 2B. TIPOS DE EQUIPO */}
            {subTab === 'tipos' && (
              <div>
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold text-slate-600">
                    {filteredTypes.length} tipos / familias biomédicas configuradas
                  </span>
                  <button
                    type="button"
                    onClick={openCreateType}
                    className="relative inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuevo Tipo de Equipo</span>
                  <InfoTip texto="Crea una familia de equipos (Bombas, Respiradores…) que aparece en el tablero." /></button>
                </div>

                {/* Vista Mobile/Tablet Tipos */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredTypes.map((t) => (
                    <div key={t.codigo} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{t.nombre}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-700">
                            {t.codigo}
                          </span>
                          <span className="text-cpvs-blue font-bold">{t.articulos_count ?? 0} modelos</span>
                          <span className={t.activo ? 'text-emerald-700 font-bold' : 'text-slate-400 font-bold'}>
                            {t.activo ? '● Activo' : '● Inactivo'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditType(t)}
                          className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-cpvs-blue bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleType(t)}
                          className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-amber-800 bg-amber-50 cursor-pointer"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        {(t.articulos_count || 0) === 0 ? (
                          <button
                            type="button"
                            onClick={() => deleteType(t)}
                            className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-rose-700 bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button" tabIndex={-1} aria-hidden="true" disabled
                            
                            className="invisible p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-rose-700 bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[24%]">Código</th>
                        <th className="py-3 px-3 w-[30%]">Nombre Visible (Tablero y Filtros)</th>
                        <th className="py-3 px-3 w-[12%] text-center">Modelos</th>
                        <th className="py-3 px-3 w-[10%] text-center">Estado</th>
                        <th className="py-3 px-3 w-[24%] text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTypes.map((t) => (
                        <tr key={t.codigo} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-700 truncate">{t.codigo}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 truncate">{t.nombre}</td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-cpvs-blue">
                            {t.articulos_count ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {t.activo ? (
                              <span className="text-emerald-700 font-bold text-[11px]">Activo</span>
                            ) : (
                              <span className="text-slate-400 font-bold text-[11px]">Inactivo</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
            <div className="grid grid-cols-[76px_84px_34px] justify-end gap-1">
              <button
                type="button"
                onClick={() => openEditType(t)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-cpvs-blue bg-blue-50 hover:bg-cpvs-blue hover:text-white"
              >
                <Pencil className="w-3 h-3" /> Editar
                <InfoTip texto={'Cambia el nombre visible del tipo (tablero y filtros). El código no se modifica.'} />
              </button>
              <button
                type="button"
                onClick={() => toggleType(t)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-amber-800 bg-amber-50 hover:bg-amber-100"
              >
                <Power className="w-3 h-3" /> {t.activo ? 'Baja' : 'Activar'}
                <InfoTip texto={t.activo ? 'Dar de baja oculta el tipo del tablero y de los filtros, sin borrar sus equipos. Se puede reactivar.' : 'Reactiva el tipo: vuelve a aparecer en el tablero y en los filtros.'} />
              </button>
              {(t.articulos_count || 0) === 0 ? (
                <button
                type="button"
                onClick={() => deleteType(t)}
                aria-label="Eliminar"
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white"
              >
                <Trash2 className="w-3.5 h-3.5" /> 
                <InfoTip texto={'Elimina el tipo de forma definitiva. Solo se puede si no tiene modelos asociados.'} />
              </button>
              ) : (
                <span aria-hidden="true" />
              )}
            </div>
          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. SECTORES Y CAMAS */}
            {subTab === 'ubicaciones' && (
              <div>
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold text-slate-600">
                    {filteredLocations.length} ubicaciones totales (incluyendo inactivas)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenCreateLocation}
                    className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuevo Sector / Cama</span>
                  <InfoTip texto="Agrega un servicio, habitación o cama a donde se pueden asignar equipos." /></button>
                </div>

                {/* Vista Mobile / Tablet (< lg) Ubicaciones */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredLocations.map((loc) => (
                    <div key={loc.id_ubicacion} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{loc.nombre}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                          <span className="font-mono font-semibold text-cpvs-blue">{loc.tipo_ubicacion}</span>
                          <span>•</span>
                          <span>{loc.sector_piso || 'Sede Central'}</span>
                          <span className={loc.activo ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                            ({loc.activo ? 'Activa' : 'Inactiva'})
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenEditLocation(loc)}
                        className="relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-cpvs-blue bg-blue-50 shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Gestionar
                      <InfoTip texto="Abre la ficha del sector, habitación o cama: nombre, tipo, sede, piso y número. Desde ahí también se puede dar de baja o eliminar si no se usa." /></button>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[8%]">ID</th>
                        <th className="py-3 px-3 w-[28%]">Nombre</th>
                        <th className="py-3 px-3 w-[14%]">Tipo</th>
                        <th className="py-3 px-3 w-[18%]">Piso / Sector</th>
                        <th className="py-3 px-3 w-[12%]">Sede</th>
                        <th className="py-3 px-3 w-[8%] text-center">Estado</th>
                        <th className="py-3 px-3 w-[12%] text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLocations.map((loc) => (
                        <tr key={loc.id_ubicacion} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-slate-500">#{loc.id_ubicacion}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 truncate" title={loc.nombre}>{loc.nombre}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px] truncate">{loc.tipo_ubicacion}</td>
                          <td className="py-2.5 px-3 text-slate-600 truncate">{loc.sector_piso || '—'}</td>
                          <td className="py-2.5 px-3 text-slate-600 truncate">{loc.nombre_sucursal || 'Sede Central'}</td>
                          <td className="py-2.5 px-3 text-center">
                            {loc.activo ? (
                              <span className="text-emerald-700 font-bold text-[11px]">Activa</span>
                            ) : (
                              <span className="text-rose-600 font-bold text-[11px]">Inactiva</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenEditLocation(loc)}
                              className="relative inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-cpvs-blue bg-blue-50 hover:bg-cpvs-blue hover:text-white cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" /> Gestionar
                            <InfoTip texto="Abre la ficha del sector, habitación o cama: nombre, tipo, sede, piso y número. Desde ahí también se puede dar de baja o eliminar si no se usa." /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3B. SEDES INSTITUCIONALES */}
            {subTab === 'sedes' && (
              <div>
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold text-slate-600">
                    {filteredBranches.length} sedes / sucursales institucionales
                  </span>
                  <button
                    type="button"
                    onClick={openCreateBranch}
                    className="relative inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nueva Sede</span>
                  <InfoTip texto="Agrega una sede de la clínica." /></button>
                </div>

                {/* Vista Mobile/Tablet Sedes */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredBranches.map((b) => (
                    <div key={b.id_sucursal} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{b.nombre}</p>
                        <p className="text-[11px] text-slate-500 truncate">{b.direccion || 'Sin dirección'}</p>
                        <div className="flex items-center gap-2 mt-1 text-[11px]">
                          <span className="text-cpvs-blue font-bold">{b.ubicaciones_count ?? 0} ubicaciones</span>
                          <span className={b.activo !== false ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                            {b.activo !== false ? '● Activa' : '● Inactiva'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditBranch(b)}
                          className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-cpvs-blue bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBranch(b)}
                          className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-amber-800 bg-amber-50 cursor-pointer"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        {(b.ubicaciones_count || 0) === 0 ? (
                          <button
                            type="button"
                            onClick={() => deleteBranch(b)}
                            className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-rose-700 bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button" tabIndex={-1} aria-hidden="true" disabled
                            
                            className="invisible p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-rose-700 bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[8%]">ID</th>
                        <th className="py-3 px-3 w-[24%]">Nombre de Sede</th>
                        <th className="py-3 px-3 w-[26%]">Dirección</th>
                        <th className="py-3 px-3 w-[12%] text-center">Ubicaciones</th>
                        <th className="py-3 px-3 w-[8%] text-center">Estado</th>
                        <th className="py-3 px-3 w-[22%] text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBranches.map((b) => (
                        <tr key={b.id_sucursal} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-slate-500">#{b.id_sucursal}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 truncate">{b.nombre}</td>
                          <td className="py-2.5 px-3 text-slate-600 truncate">{b.direccion || '—'}</td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-cpvs-blue">
                            {b.ubicaciones_count ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {b.activo !== false ? (
                              <span className="text-emerald-700 font-bold text-[11px]">Activa</span>
                            ) : (
                              <span className="text-rose-600 font-bold text-[11px]">Inactiva</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
            <div className="grid grid-cols-[76px_84px_34px] justify-end gap-1">
              <button
                type="button"
                onClick={() => openEditBranch(b)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-cpvs-blue bg-blue-50 hover:bg-cpvs-blue hover:text-white"
              >
                <Pencil className="w-3 h-3" /> Editar
                <InfoTip texto={'Cambia el nombre y la dirección de la sede.'} />
              </button>
              <button
                type="button"
                onClick={() => toggleBranch(b)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-amber-800 bg-amber-50 hover:bg-amber-100"
              >
                <Power className="w-3 h-3" /> {b.activo !== false ? 'Baja' : 'Activar'}
                <InfoTip texto={b.activo !== false ? 'Dar de baja oculta la sede al crear ubicaciones nuevas. Se puede reactivar.' : 'Reactiva la sede.'} />
              </button>
              {(b.ubicaciones_count || 0) === 0 ? (
                <button
                type="button"
                onClick={() => deleteBranch(b)}
                aria-label="Eliminar"
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white"
              >
                <Trash2 className="w-3.5 h-3.5" /> 
                <InfoTip texto={'Elimina la sede de forma definitiva. Solo se puede si no tiene ubicaciones.'} />
              </button>
              ) : (
                <span aria-hidden="true" />
              )}
            </div>
          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 4. USUARIOS Y ROLES */}
            {subTab === 'usuarios' && (
              <div>
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-bold text-slate-600">{filteredUsers.length} operadores registrados</span>
                  <button
                    type="button"
                    onClick={openCreateUser}
                    className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuevo Operador</span>
                  <InfoTip texto="Crea un usuario y elegí su rol: define qué puede hacer en el sistema." /></button>
                </div>

                <details className="border-b border-slate-100 group">
                  <summary className="px-4 py-3 text-xs font-bold text-cpvs-blue cursor-pointer select-none hover:bg-slate-50">
                    ¿Qué puede hacer cada rol?
                  </summary>
                  <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {roles.length === 0 && <p className="text-xs text-slate-500">No se pudo cargar el detalle de los roles.</p>}
                    {roles.map((r) => (
                      <div key={r.rol} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                        <p className="text-xs font-black text-slate-800">{r.nombre}</p>
                        <p className="text-[11px] text-slate-500 mb-2">{r.descripcion}</p>
                        <ul className="space-y-1">
                          {r.permisos.map((p) => (
                            <li key={p} className="text-[11px] text-slate-700 flex items-start gap-1.5">
                              <ShieldCheck className="w-3 h-3 text-emerald-600 mt-0.5 shrink-0" />
                              <span>{p}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </details>

                {/* Vista Mobile / Tablet (< lg) Usuarios */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <div key={u.id_usuarios} className="p-3.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-xs text-slate-900">{u.login_name}</span>
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5 truncate">{u.nombre}</p>
                        <select
                          aria-label={`Rol de ${u.login_name}`}
                          value={u.rol}
                          onChange={(e) => changeRole(u, e.target.value as UserRole)}
                          disabled={u.id_usuarios === currentUserId}
                          title={u.id_usuarios === currentUserId ? 'No podés cambiar tu propio rol' : 'Cambiar el rol'}
                          className="mt-1 max-w-full px-2 py-1.5 min-h-[36px] text-[11px] font-bold bg-white border border-slate-200 rounded-lg disabled:opacity-60 cursor-pointer"
                        >
                          {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                            <option key={r} value={r}>
                              {rolNombre(r)}
                            </option>
                          ))}
                        </select>
                        <p className={`text-[11px] font-bold mt-1 ${u.activo === 'S' ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {u.activo === 'S' ? 'Cuenta habilitada' : 'Cuenta dada de baja'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          aria-label={`Editar a ${u.login_name}`}
                          className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-cpvs-blue bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleUser(u)}
                          disabled={u.id_usuarios === currentUserId}
                          title={u.id_usuarios === currentUserId ? 'No podés darte de baja a vos mismo' : u.activo === 'S' ? 'Dar de baja' : 'Reactivar'}
                          aria-label={u.activo === 'S' ? `Dar de baja a ${u.login_name}` : `Reactivar a ${u.login_name}`}
                          className={`p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            u.activo === 'S' ? 'text-rose-700 bg-rose-50' : 'text-emerald-700 bg-emerald-50'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[13%]">Usuario</th>
                        <th className="py-3 px-3 w-[23%]">Nombre</th>
                        <th className="py-3 px-3 w-[19%]">Email</th>
                        <th className="py-3 px-3 w-[16%]">Rol</th>
                        <th className="py-3 px-3 w-[10%] text-center">Cuenta</th>
                        <th className="py-3 px-3 w-[19%] text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => (
                        <tr key={u.id_usuarios} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 truncate">{u.login_name}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 truncate" title={u.nombre}>{u.nombre}</td>
                          <td className="py-2.5 px-3 text-slate-500 truncate" title={u.email || ''}>{u.email || '—'}</td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Rol de ${u.login_name}`}
                              value={u.rol}
                              onChange={(e) => changeRole(u, e.target.value as UserRole)}
                              disabled={u.id_usuarios === currentUserId}
                              title={u.id_usuarios === currentUserId ? 'No podés cambiar tu propio rol' : 'Cambiar el rol'}
                              className="w-full px-2 py-1.5 min-h-[34px] text-[11px] font-bold bg-white border border-slate-200 rounded-lg disabled:opacity-60 cursor-pointer"
                            >
                              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                                <option key={r} value={r}>
                                  {rolNombre(r)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {u.activo === 'S' ? (
                              <span className="text-emerald-700 font-bold text-[11px]">Habilitada</span>
                            ) : (
                              <span className="text-rose-600 font-bold text-[11px]">De baja</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
            <div className="grid grid-cols-[76px_108px] justify-end gap-1">
              <button
                type="button"
                onClick={() => openEditUser(u)}
                className="relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer text-cpvs-blue bg-blue-50 hover:bg-cpvs-blue hover:text-white"
              >
                <Pencil className="w-3 h-3" /> Editar
                <InfoTip texto={'Cambia el nombre, el mail, el rol o la contraseña de este usuario.'} />
              </button>
              <button
                type="button"
                onClick={() => toggleUser(u)}
                disabled={u.id_usuarios === currentUserId}
                title={u.id_usuarios === currentUserId ? 'No podés darte de baja a vos mismo' : undefined}
                className={`relative w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${u.activo === 'S' ? 'text-rose-700 bg-rose-50 hover:bg-rose-100' : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'}`}
              >
                <Power className="w-3 h-3" /> {u.activo === 'S' ? 'Dar de baja' : 'Reactivar'}
                <InfoTip texto={u.activo === 'S' ? 'Dar de baja bloquea el acceso del usuario sin borrarlo. Se puede reactivar y queda registrado en Auditoría.' : 'Reactivar le devuelve el acceso al usuario. Queda registrado en Auditoría.'} />
              </button>
            </div>
          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 5. LOG DE AUDITORÍA */}
            {subTab === 'configuracion' && <ConfigPanel onNotify={onNotify} />}


            {subTab === 'auditoria' && (
              <div>
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-600">
                    Registro inmutable de cambios administrativos ({filteredAudit.length} eventos)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filtrar por tipo de acción"
                      value={auditActionFilter}
                      onChange={(e) => {
                        setAuditActionFilter(e.target.value as 'CAMBIOS' | 'ALL' | 'LOGIN');
                        setAuditVisible(AUDIT_PAGE_SIZE);
                      }}
                      className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="CAMBIOS">Solo cambios (sin inicios de sesión)</option>
                      <option value="LOGIN">Solo inicios de sesión</option>
                      <option value="ALL">Todo</option>
                    </select>
                    <select
                      aria-label="Filtrar por entidad"
                      value={auditEntityFilter}
                      onChange={(e) => setAuditEntityFilter(e.target.value)}
                      className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="ALL">Todas las Entidades</option>
                      <option value="equipos_biomedicos">Equipos Biomédicos</option>
                      <option value="ubicaciones">Ubicaciones</option>
                      <option value="articulos">Modelos / Artículos</option>
                      <option value="usuarios">Usuarios y Sesiones</option>
                      <option value="configuracion_sistema">Configuración del Sistema</option>
                    </select>
                  </div>
                </div>

                {/* Vista Mobile / Tablet (< lg) Auditoría */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {visibleAudit.map((log) => (
                    <div key={log.id_auditoria} className="p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700">
                          {AUDIT_ACTION_LABELS[log.accion] ?? log.accion}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">{formatAuditDate(log.creado_el)}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-800">
                        {log.usuario_nombre || 'Sistema'} · <span className="text-cpvs-blue">{auditEntityText(log)}</span>
                      </p>
                      <p className="text-[11px] text-slate-600">{log.motivo || '—'}</p>
                    </div>
                  ))}
                  {filteredAudit.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Aún no hay eventos registrados para este filtro.
                    </div>
                  )}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full text-left border-collapse text-xs table-fixed">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase text-[11px]">
                        <th className="py-3 px-3 w-[17%]">Fecha / Hora</th>
                        <th className="py-3 px-3 w-[20%]">Operador</th>
                        <th className="py-3 px-3 w-[13%]">Acción</th>
                        <th className="py-3 px-3 w-[18%]">Entidad</th>
                        <th className="py-3 px-3 w-[32%]">Detalle / Motivo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleAudit.map((log) => (
                        <tr key={log.id_auditoria} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 truncate">
                            {formatAuditDate(log.creado_el)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 truncate" title={log.usuario_nombre || 'Sistema'}>
                            {log.usuario_nombre || 'Sistema'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                              {AUDIT_ACTION_LABELS[log.accion] ?? log.accion}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-cpvs-blue font-semibold truncate">
                            {auditEntityText(log)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 truncate" title={log.motivo || ''}>{log.motivo || '—'}</td>
                        </tr>
                      ))}
                      {filteredAudit.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-400">
                            Aún no hay eventos registrados para este filtro.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {filteredAudit.length > visibleAudit.length && (
                  <div className="p-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-xs text-slate-500">
                      Mostrando {visibleAudit.length} de {filteredAudit.length} eventos
                    </span>
                    <button
                      type="button"
                      onClick={() => setAuditVisible((n) => n + AUDIT_PAGE_SIZE)}
                      className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-cpvs-blue bg-blue-50 border border-blue-200 hover:bg-blue-100 cursor-pointer"
                    >
                      Ver {Math.min(AUDIT_PAGE_SIZE, filteredAudit.length - visibleAudit.length)} más
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* MODAL ARTÍCULO */}
      {articleModalOpen && (
        <div role="dialog" aria-modal="true" aria-label={editingArticle ? 'Editar modelo' : 'Nuevo modelo'} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-cpvs-blue px-5 py-3.5 text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold">{editingArticle ? 'Editar Modelo' : 'Nuevo Modelo Electromédico'}</h3>
              <button type="button" onClick={() => setArticleModalOpen(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitArticle} className="p-5 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Monitor Multiparamétrico Mindray uMEC12"
                  value={artNombre}
                  onChange={(e) => setArtNombre(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Equipamiento</label>
                <select
                  value={artCategoria}
                  onChange={(e) => setArtCategoria(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                >
                  {equipmentTypes.map((t) => (
                    <option key={t.codigo} value={t.codigo}>
                      {t.nombre} ({t.codigo})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setArticleModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Guardando...' : 'Guardar Modelo'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL USUARIO */}
      {userModalOpen && (
        <div role="dialog" aria-modal="true" aria-label={editingUser ? 'Editar operador' : 'Nuevo operador'} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-cpvs-blue px-5 py-3.5 text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold">{editingUser ? `Editar Operador (${editingUser.login_name})` : 'Nuevo Operador'}</h3>
              <button type="button" onClick={() => setUserModalOpen(false)} className="p-1 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitUser} className="p-5 space-y-3.5 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              {!editingUser && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Usuario (login) *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. sup_neo"
                    value={uLogin}
                    onChange={(e) => setULogin(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  value={uNombre}
                  onChange={(e) => setUNombre(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email institucional (opcional)</label>
                <input
                  type="email"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1">Rol de acceso (define qué puede hacer)</span>
                <div className="space-y-1.5" role="radiogroup" aria-label="Rol de acceso">
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => {
                    const info = roles.find((x) => x.rol === r);
                    return (
                      <button
                        key={r}
                        type="button"
                        role="radio"
                        aria-checked={uRol === r}
                        onClick={() => setURol(r)}
                        className={`w-full text-left p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          uRol === r ? 'border-cpvs-blue bg-blue-50 ring-2 ring-cpvs-blue/20' : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="block text-xs font-bold text-slate-800">{rolNombre(r)}</span>
                        {info && (
                          <span className="block text-[11px] text-slate-500 leading-snug">
                            {info.descripcion} Puede: {info.permisos.join('; ').toLowerCase()}.
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {editingUser ? 'Nueva Contraseña (dejar vacía para mantener actual)' : 'Contraseña *'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  placeholder="Mínimo 4 caracteres"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-slate-600 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Guardando...' : 'Guardar Operador'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TIPO DE EQUIPO */}
      {typeModalOpen && (
        <div role="dialog" aria-modal="true" aria-label={editingType ? 'Editar tipo de equipo' : 'Nuevo tipo de equipo'} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-cpvs-blue px-5 py-3.5 text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold">{editingType ? `Editar Tipo (${editingType.codigo})` : 'Nuevo Tipo de Equipo'}</h3>
              <button type="button" onClick={() => setTypeModalOpen(false)} className="p-1.5 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitType} className="p-5 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Tipo / Familia *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Electrocardiógrafos, Ecógrafos..."
                  value={typeNombre}
                  onChange={(e) => setTypeNombre(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                />
              </div>
              {!editingType && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Código interno <span className="text-slate-400 font-normal">(opcional, se autogenera)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. ELECTROCARDIOGRAFO"
                    value={typeCodigo}
                    onChange={(e) => setTypeCodigo(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTypeModalOpen(false)}
                  className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-slate-600 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Guardando...' : 'Guardar Tipo'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SEDE */}
      {branchModalOpen && (
        <div role="dialog" aria-modal="true" aria-label={editingBranch ? 'Editar sede' : 'Nueva sede'} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-cpvs-blue px-5 py-3.5 text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold">{editingBranch ? `Editar Sede (${editingBranch.nombre})` : 'Nueva Sede Institucional'}</h3>
              <button type="button" onClick={() => setBranchModalOpen(false)} className="p-1.5 hover:bg-white/15 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitBranch} className="p-5 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre de Sede *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Sede Centro / Anexo Consultorios"
                  value={branchNombre}
                  onChange={(e) => setBranchNombre(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dirección (opcional)</label>
                <input
                  type="text"
                  placeholder="Ej. Av. Vélez Sarsfield 1400, Córdoba"
                  value={branchDireccion}
                  onChange={(e) => setBranchDireccion(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBranchModalOpen(false)}
                  className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-slate-600 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Guardando...' : 'Guardar Sede'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
