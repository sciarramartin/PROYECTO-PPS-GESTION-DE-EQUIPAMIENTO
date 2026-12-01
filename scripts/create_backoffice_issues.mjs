import { execSync } from 'node:child_process';

function getGitHubToken() {
  const out = execSync('git credential fill', {
    input: 'protocol=https\nhost=github.com\n',
    encoding: 'utf-8',
  });
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('password=')) {
      return line.slice('password='.length).trim();
    }
  }
  throw new Error('GitHub token not found in git credentials');
}

const REPO = 'sciarramartin/PROYECTO-PPS-GESTION-DE-EQUIPAMIENTO';

const LABELS_TO_ENSURE = [
  { name: 'mvp-4', color: '07599b', description: 'MVP 4: Backoffice Integral, Seguridad y Calidad' },
  { name: 'security', color: 'b60205', description: 'Autenticación JWT, RBAC y auditoría' },
  { name: 'ux', color: '0e8a16', description: 'Mejoras de experiencia de usuario y UI' },
  { name: 'docs', color: '0075ca', description: 'Documentación OpenAPI, ADRs y C4' },
  { name: 'devops', color: '5319e7', description: 'Contenedores, CI/CD y tests automatizados' },
];

const NEW_ISSUES = [
  {
    id: 'US-17',
    title: 'US-17: Hardening Backend: Transacciones ACID, FK, RFC 7807 y Auditoría',
    labels: ['mvp-4', 'prioridad-alta', 'backend', 'database'],
    body: `### Estructura Ágil
* **Como:** Desarrollador y Responsable de Calidad Clínica,
* **Quiero:** Asegurar atomicidad ACID en operaciones multi-tabla, claves foráneas activas en SQLite, manejo unificado de errores estilo RFC 7807, trazabilidad con \`pino\` + \`x-correlation-id\` y una tabla \`auditoria_cambios\`,
* **Para:** Garantizar cero corrupción de datos ante fallos parciales y registrar quién, cuándo y qué modificó cada registro administrativo ante auditorías del Ministerio de Salud.

---
### Parámetros Ágiles
* **Prioridad:** Crítica (P1)
* **Estimación:** 3 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. \`database.ts\` activa \`PRAGMA foreign_keys = ON\` y expone \`db.transaction(fn)\` con \`BEGIN IMMEDIATE / COMMIT / ROLLBACK\`.
2. Las operaciones transaccionales (\`createLoan\`, \`createReturn\` y futuros CRUD) corren dentro de transacciones ACID.
3. Middleware global de errores responde formato estructurado RFC 7807 (\`code\`, \`message\`, \`retryable\`, \`correlationId\`, \`details\`) con códigos HTTP semánticos (\`400\`, \`401\`, \`403\`, \`404\`, \`409\`).
4. Logger estructurado JSON con \`pino\` e inyección de header \`x-correlation-id\` en cada petición.
5. Tabla \`auditoria_cambios\` inicializada en la BD y expuesta vía \`GET /api/auditoria\`.`,
  },
  {
    id: 'US-18',
    title: 'US-18: Autenticación Local JWT y Control de Acceso por Roles (RBAC)',
    labels: ['mvp-4', 'prioridad-alta', 'backend', 'frontend', 'security'],
    body: `### Estructura Ágil
* **Como:** Administradora (Alejandra) y Personal de Guardia,
* **Quiero:** Iniciar sesión con credenciales locales sobre la tabla institucional \`usuarios\` usando tokens JWT firmados y control de roles (\`ADMIN\`, \`SUPERVISOR_GENERAL\`, \`SUPERVISOR_AREA\`, \`TECNICO\`),
* **Para:** Proteger las operaciones administrativas (Insertar, Editar, Dar de Baja) sin depender de servicios SaaS externos (como Auth0) durante guardias 24/7 y registrar al usuario real en cada movimiento.

---
### Parámetros Ágiles
* **Prioridad:** Crítica (P1)
* **Estimación:** 5 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Endpoints \`POST /api/auth/login\` y \`GET /api/auth/me\` validando credenciales contra \`usuarios\` (soporte hash seguro \`bcryptjs\` y migración transparente de seeds).
2. Middleware \`authenticate\` y \`requireRole(['ADMIN'])\` protegiendo endpoints de Backoffice (\`POST/PUT/PATCH/DELETE\`).
3. Las consultas operativas y registro rápido en guardia continúan sin fricción una vez autenticado el terminal de guardia, asignando el \`usuario_id\` real en préstamos, retornos y auditoría.
4. Login limpio + selector de cambio rápido de operador / cierre de sesión en \`Navbar.tsx\` manteniendo los datos reales de sesión.`,
  },
  {
    id: 'US-19',
    title: 'US-19: CRUD Completo de Equipos Biomédicos y Baja Patrimonial Segura',
    labels: ['mvp-4', 'prioridad-alta', 'backend', 'frontend', 'database'],
    body: `### Estructura Ágil
* **Como:** Administradora de Equipamiento (Alejandra),
* **Quiero:** Dar de alta, editar todos los atributos (N° serie, sticker, QR, modelo, servicio propietario, habilitación ministerial, propio/comodato con CUIT) y dar de baja patrimonial o eliminar de forma segura un equipo biomédico,
* **Para:** Mantener el inventario actualizado sin tocar planillas SQL ni perder el historial legal exigido por Regulación Sanitaria.

---
### Parámetros Ágiles
* **Prioridad:** Crítica (P1)
* **Estimación:** 5 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Endpoints protegidos (\`ADMIN\`): \`POST /api/equipos\`, \`PUT /api/equipos/:id\`, \`PATCH /api/equipos/:id/baja\` (soft-delete \`DE_BAJA\` + reactivación), \`DELETE /api/equipos/:id\`.
2. Unicidad de \`numero_serie\` y \`codigo_qr\` validada con \`409 Conflict\`.
3. **Regla Anti-Destrucción:** \`DELETE\` físico bloqueado (\`409 Conflict\`) si el equipo tiene historial en \`movimientos_equipos\` o \`mantenimientos_equipos\`; solo permite Baja Patrimonial \`DE_BAJA\`.
4. Drawer lateral contextual en \`EquipmentTable.tsx\` con autogeneración sugerida de código QR, campos condicionales de Comodato/CUIT y acción de Baja/Reactivación.`,
  },
  {
    id: 'US-20',
    title: 'US-20: ABM de Ubicaciones, Servicios Clínicos y Camas Unificadas',
    labels: ['mvp-4', 'prioridad-media', 'backend', 'frontend', 'database'],
    body: `### Estructura Ágil
* **Como:** Administradora de Equipamiento,
* **Quiero:** Insertar, editar y activar/desactivar sectores, servicios clínicos, depósitos y habitaciones/camas en \`ubicaciones\` (y su tabla maestra \`depositos\` cuando aplique),
* **Para:** Acompañar ampliaciones o reordenamientos de pisos en la clínica sin romper la integridad referencial de movimientos históricos.

---
### Parámetros Ágiles
* **Prioridad:** Alta (P2)
* **Estimación:** 3 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Endpoints protegidos (\`ADMIN\`): \`POST /api/ubicaciones\`, \`PUT /api/ubicaciones/:id\`, \`PATCH /api/ubicaciones/:id/estado\`, \`DELETE /api/ubicaciones/:id\` (solo sin uso histórico).
2. Bloqueo con \`409 Conflict\` si se intenta desactivar o borrar una ubicación que actualmente contiene equipos asignados o préstamos \`EN_CURSO\`.
3. Gestión integrada tanto en \`LocationList.tsx\` como en el Hub de Backoffice.`,
  },
  {
    id: 'US-21',
    title: 'US-21: Catálogo Maestro de Artículos / Modelos Electromédicos',
    labels: ['mvp-4', 'prioridad-media', 'backend', 'frontend', 'database'],
    body: `### Estructura Ágil
* **Como:** Administradora de Equipamiento,
* **Quiero:** Administrar el catálogo de artículos/modelos biomédicos (\`articulos\`: Bombas, Respiradores, Monitores, Desfibriladores, etc.) con su categoría explícita y estado activo/baja,
* **Para:** Incorporar nuevas tecnologías médicas al parque hospitalario sin depender de filtros hardcodeados por nombre en el código fuente.

---
### Parámetros Ágiles
* **Prioridad:** Alta (P2)
* **Estimación:** 3 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Columna \`categoria\` estructurada en \`articulos\` (retrocompatible con seed SQLite) eliminando heurísticas frágiles.
2. Endpoints \`GET /api/articulos\`, \`POST /api/articulos\`, \`PUT /api/articulos/:id\`, \`PATCH /api/articulos/:id/estado\`, \`DELETE /api/articulos/:id\` (si sin equipos asociados).
3. Selectores dinámicos en formularios de alta/edición de equipos y tablero de resumen.`,
  },
  {
    id: 'US-22',
    title: 'US-22: Gestión de Usuarios, Roles y Bloqueo de Cuentas',
    labels: ['mvp-4', 'prioridad-media', 'backend', 'frontend', 'security'],
    body: `### Estructura Ágil
* **Como:** Administradora (Alejandra),
* **Quiero:** Crear, editar, cambiar rol, resetear contraseña y activar/inactivar usuarios de guardia, área y mantenimiento desde el Backoffice,
* **Para:** Mantener al día los permisos del personal de la clínica de forma autónoma y segura.

---
### Parámetros Ágiles
* **Prioridad:** Alta (P2)
* **Estimación:** 3 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Endpoints \`GET /api/usuarios\`, \`POST /api/usuarios\`, \`PUT /api/usuarios/:id\`, \`PATCH /api/usuarios/:id/estado\` (sin exponer nunca \`clave\`/hashes).
2. Regla de seguridad: impide desactivar o quitar el rol \`ADMIN\` al último administrador activo del sistema.
3. Validación de \`login_name\` único (\`409 Conflict\`).`,
  },
  {
    id: 'US-23',
    title: 'US-23: Hub de Backoffice Unificado, Papelera Lógica y Auditoría Visual',
    labels: ['mvp-4', 'prioridad-media', 'frontend', 'ux'],
    body: `### Estructura Ágil
* **Como:** Administradora de Equipamiento,
* **Quiero:** Contar con una sección unificada de **Administración (Backoffice)** con sub-solapas para *Equipos y Archivo de Bajas*, *Catálogo de Modelos*, *Sectores y Camas*, *Usuarios* y *Auditoría*, sin entorpecer las pantallas operativas de guardia,
* **Para:** Tener control total ABM con excelente experiencia de usuario tanto en PC como en dispositivos móviles.

---
### Parámetros Ágiles
* **Prioridad:** Alta (P2)
* **Estimación:** 5 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Nueva pestaña \`Administración\` visible exclusivamente para rol \`ADMIN\`, manteniendo intacto el flujo de 3 clics en \`Tablero\`, \`Inventario\`, \`Traslados\` y \`Sectores\`.
2. Modales de confirmación segura para bajas y eliminaciones, con explicación clara cuando corresponde Baja Patrimonial vs. Borrado definitivo.
3. Pestaña de Auditoría consultando \`auditoria_cambios\` con filtros por entidad, acción y operador.`,
  },
  {
    id: 'US-24',
    title: 'US-24: Contrato OpenAPI (/docs), Tests de Integración y Deploy Ligero',
    labels: ['mvp-4', 'prioridad-media', 'backend', 'docs', 'devops'],
    body: `### Estructura Ágil
* **Como:** Desarrollador y Auditor Técnico de la Clínica,
* **Quiero:** Exponer la especificación OpenAPI 3.1 en \`/docs\` (Swagger UI), contar con tests automatizados de integración de API para las reglas críticas y disponer de un \`docker-compose.yml\` liviano (2 contenedores),
* **Para:** Facilitar el mantenimiento futuro, verificar regresiones tras cada cambio y simplificar el despliegue en el servidor interno de la clínica sin complejidad innecesaria.

---
### Parámetros Ágiles
* **Prioridad:** Media (P3)
* **Estimación:** 3 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Endpoint \`GET /docs\` sirviendo Swagger UI con OpenAPI 3.1 documentando Auth, Equipos, Ubicaciones, Artículos, Usuarios, Movimientos y Auditoría (incluyendo respuestas RFC 7807).
2. Suite automatizada de tests de integración en \`backend\` ejecutándose sobre base SQLite temporal/aislada.
3. \`Dockerfile\` (backend/frontend) + \`docker-compose.yml\` ligero de 2 servicios + documentación de decisiones arquitectónicas (\`docs/adr/\`).`,
  },
];

async function ghRequest(token, path, method = 'GET', body = null) {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method,
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'Antigravity-Agent',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`GitHub ${method} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  const token = getGitHubToken();

  // 1. Ensure labels exist
  const existingLabels = await ghRequest(token, '/labels?per_page=100');
  const existingNames = new Set(existingLabels.map((l) => l.name));

  for (const lbl of LABELS_TO_ENSURE) {
    if (!existingNames.has(lbl.name)) {
      await ghRequest(token, '/labels', 'POST', lbl);
      console.log(`Created label: ${lbl.name}`);
    }
  }

  // 2. Check existing issues to stay idempotent
  const existingIssues = await ghRequest(token, '/issues?state=all&per_page=100');
  const byPrefix = new Map();
  for (const iss of existingIssues) {
    const m = iss.title.match(/^(US-\d+):/);
    if (m) byPrefix.set(m[1], iss);
  }

  const createdSummary = [];
  for (const item of NEW_ISSUES) {
    if (byPrefix.has(item.id)) {
      const existing = byPrefix.get(item.id);
      console.log(`Already exists: #${existing.number} (${item.id})`);
      createdSummary.push({ id: item.id, number: existing.number, url: existing.html_url });
      continue;
    }
    const created = await ghRequest(token, '/issues', 'POST', {
      title: item.title,
      body: item.body,
      labels: item.labels,
    });
    console.log(`Created #${created.number}: ${created.title}`);
    createdSummary.push({ id: item.id, number: created.number, url: created.html_url });
  }

  console.log('\nSUMMARY:', JSON.stringify(createdSummary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
