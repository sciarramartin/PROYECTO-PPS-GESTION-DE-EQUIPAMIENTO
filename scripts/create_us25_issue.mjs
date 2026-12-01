import { execSync } from 'node:child_process';

function getGitHubToken() {
  const out = execSync('git credential fill', {
    input: 'protocol=https\nhost=github.com\n',
    encoding: 'utf-8',
  });
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('password=')) return line.slice('password='.length).trim();
  }
  throw new Error('GitHub token not found');
}

const REPO = 'sciarramartin/PROYECTO-PPS-GESTION-DE-EQUIPAMIENTO';

async function main() {
  const token = getGitHubToken();
  const body = `### Estructura Ágil
* **Como:** Administradora (Alejandra) y Operadores de Guardia en Móvil / Android APK (Capacitor),
* **Quiero:** Gestionar dinámicamente (Alta, Edición y Baja) los **Tipos/Categorías de Equipos** y las **Sedes institucionales** desde el Backoffice, y que **toda la aplicación web y futura APK Android** cuente con ergonomía táctil optimizada en móvil (botones esenciales >=44px, alta visibilidad y cero scroll horizontal),
* **Para:** Incorporar nuevas familias biomédicas (ej. Electrocardiógrafos, Ecógrafos) o sedes de forma autónoma y operar ágilmente con el pulgar en emergencias médicas.

---
### Parámetros Ágiles
* **Prioridad:** Alta (P2)
* **Estimación:** 5 Story Points
* **MVP Objetivo:** MVP 4 (Backoffice Integral, Seguridad y Calidad)

---
### Criterios de Aceptación
1. Tabla \`tipos_equipo\` en SQLite con CRUD completo en \`/api/tipos-equipo\` (bloqueo \`409\` si hay modelos asociados).
2. ABM completo de Sedes (\`sucursales\`) en \`/api/ubicaciones/sucursales\`.
3. Tablero, Inventario y Modelos leen dinámicamente los Tipos desde BD (cero valores hardcodeados).
4. **Ergonomía Táctil Global (Mobile / Android APK):**
   - \`viewport-fit=cover\` + \`env(safe-area-inset-*)\` para barra de navegación Android/gestos.
   - Botones esenciales en Tablero, Inventario, Traslados, Historial, Sectores, Modales y Backoffice con área táctil >= 44px en móvil.
   - Tarjetas móviles sin scroll horizontal también en *Historial de Devoluciones* (\`MovementsView\`).`;

  const res = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'Antigravity-Agent',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'US-25: ABM Dinámico de Tipos de Equipos y Sedes + Ergonomía Táctil Global (Mobile / APK)',
      body,
      labels: ['mvp-4', 'prioridad-alta', 'backend', 'frontend', 'ux', 'mobile'],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data));
  console.log(`Created #${data.number}: ${data.html_url}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
