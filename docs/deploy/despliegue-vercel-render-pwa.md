# Despliegue — Vercel + Render + PWA

**Proyecto:** CPVS — Gestión, Trazabilidad y Bioseguridad de Equipamiento Biomédico  
**Arquitectura elegida:** camino A — frontend en Vercel, backend en Render con disco persistente y SQLite.  
**Fecha:** 2026-12-04

---

## 1. Arquitectura

```
┌─────────────────────────────┐
│  Celular / PC (Chrome)      │
│  PWA instalable             │
└───────┬──────────────┬──────┘
        │ HTTPS        │ HTTPS + JWT
┌───────▼──────┐  ┌────▼──────────────────┐
│  Frontend    │  │  Backend Node+Express │
│  Vercel      │  │  Render               │
│  (assets)    │  │  https://<api>...     │
└──────────────┘  └───────────┬───────────┘
                              │
                    ┌─────────▼──────────┐
                    │  SQLite            │
                    │  /data/clinica...  │
                    └────────────────────┘
```

- El navegador carga los assets desde Vercel y llama a la API de Render directamente.
- La PWA y la APK futura solo hablan con la API. Si mañana se migra a SQL Server, el frontend no cambia.
- Vercel **no** hospeda el backend ni la base: solo el frontend estático.
- Render mantiene el archivo SQLite en un disco que sobrevive reinicios y redeploys.

---

## 2. Qué quedó implementado en el repo

| Área | Archivo | Estado |
|---|---|---|
| Blueprint de Render | `render.yaml` | Listo |
| Seed en Node (reemplaza Python) | `backend/scripts/seed.mjs` | Listo y probado |
| Backup consistente de SQLite | `backend/scripts/backup.mjs` | Listo y probado |
| `prestart` ejecuta el seed | `backend/package.json` | Listo |
| Variables de entorno documentadas | `backend/.env.example` | Listo |
| Carga de `.env` antes de los módulos | `backend/src/server.ts` | Corregido |
| `JWT_SECRET` obligatorio en producción | `backend/src/services/authService.ts` | Listo |
| PWA (manifest + service worker) | `frontend/vite.config.ts` | Listo |
| Íconos PWA 192/512/maskable | `frontend/public/pwa-*.png`, `maskable-*.png` | Listo |
| Botón de instalación | `frontend/src/components/pwa/PwaInstallPrompt.tsx` | Listo |
| Escáner con fallback ZXing | `frontend/src/components/scanner/MobileScannerModal.tsx` | Listo |
| Exportar/compartir etiquetas en PDF | `frontend/src/components/equipment/LabelPrintModal.tsx` | Listo |
| Headers de Vercel para SW/manifest | `frontend/vercel.json` | Listo |

> La verificación real de cámara e impresión requiere un celular Android con HTTPS. No se puede validar desde el entorno de desarrollo.

---

## 3. Requisitos

- Repositorio en GitHub con este proyecto.
- Cuenta en **Vercel** (plan Hobby sirve para probar; para uso comercial corresponde Pro).
- Cuenta en **Render** con plan **Starter o superior**. El plan Free **no tiene discos persistentes**.
- Node.js local **22.13 o superior** (para `node:sqlite` sin flag). En Render se fija `22.23.5`.
- Un celular Android con Chrome para probar PWA, cámara e impresión.

---

## 4. Backend en Render

### 4.1 Opción recomendada: Blueprint

1. Entrá a <https://dashboard.render.com/blueprints>.
2. **New Blueprint Instance** → conectá el repositorio.
3. Render detecta `render.yaml` en la raíz.
4. Revisá el servicio `cpvs-biomedico-api`:
   - Runtime: Node
   - Plan: **Starter** (obligatorio para disco)
   - Root Directory: `backend`
   - Build: `npm ci --include=dev && npm run build`
   - Start: `npm start`
   - Health Check: `/health`
   - Disco: `cpvs-data` montado en `/data`, 1 GB
5. Completá la variable `CORS_ORIGIN` cuando tengas la URL de Vercel (podés dejarla vacía y actualizarla después).
6. **Apply**. El primer deploy tarda unos minutos.

### 4.2 Opción manual (si no usás Blueprint)

Creá un **Web Service** con:

| Campo | Valor |
|---|---|
| Repository | tu repo |
| Root Directory | `backend` |
| Runtime | Node |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Plan | Starter o superior |

Agregá un **Persistent Disk**:

| Campo | Valor |
|---|---|
| Name | `cpvs-data` |
| Mount Path | `/data` |
| Size | 1 GB |

Variables de entorno:

| Variable | Valor |
|---|---|
| `NODE_VERSION` | `22.23.5` |
| `NODE_ENV` | `production` |
| `PORT` | `10000` |
| `DB_PATH` | `/data/clinica_biomedico.sqlite` |
| `JWT_SECRET` | generar uno seguro (`openssl rand -hex 32`) |
| `CORS_ORIGIN` | `https://<tu-app>.vercel.app` |
| `LOG_LEVEL` | `info` |

> No commitees `JWT_SECRET` ni el archivo `.env`.

### 4.3 Qué hace el seed

`npm start` ejecuta automáticamente `prestart` → `node scripts/seed.mjs`.

- Si la base **no existe** o está vacía: crea el esquema y carga 42 bombas, 22 respiradores, 17 ubicaciones, usuarios demo, movimientos y mantenimientos.
- Si la base **ya tiene datos**: no hace nada.
- Para forzar un reset: `npm run seed:force` (borra la base y la recrea).

> El seed es idempotente por diseño. No pises `/data` en cada deploy.

### 4.4 Verificación del backend

Reemplazá `<api>` por el dominio de Render:

```bash
curl https://<api>.onrender.com/health
```

Respuesta esperada:

```json
{
  "status": "OK",
  "database": "connected",
  "service": "CPVS - API Gestión de Equipamiento Biomédico"
}
```

También podés abrir:

- `https://<api>.onrender.com/docs` → Swagger UI.
- `https://<api>.onrender.com/docs.json` → contrato OpenAPI.

Probar login:

```bash
curl -X POST https://<api>.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"login_name\":\"alejandra\",\"password\":\"1234\"}"
```

---

## 5. Frontend en Vercel

1. Entrá a <https://vercel.com/new> e importá el repositorio.
2. Configurá el proyecto:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`
3. Variables de entorno:
   - `VITE_API_URL = https://<api>.onrender.com/api`
4. **Deploy**.
5. Copiá la URL final, por ejemplo `https://cpvs-biomedico.vercel.app`.

`frontend/vercel.json` ya incluye:

- Rewrites de SPA para que las rutas internas no den 404.
- Headers de seguridad.
- `Cache-Control` correcto para `sw.js`.
- `Content-Type` para `manifest.webmanifest`.

> Si cambiás `VITE_API_URL`, hay que redeployar el frontend: Vite la inyecta en build time.

---

## 6. CORS: conectar frontend y backend

En Render → servicio → **Environment**:

```text
CORS_ORIGIN=https://<tu-app>.vercel.app
```

Si usás dominios de preview de Vercel o un dominio propio, separalos con coma:

```text
CORS_ORIGIN=https://cpvs-biomedico.vercel.app,https://cpvs-biomedico-git-develop.vercel.app,https://biomedico.cpvs.com.ar
```

Guardá y esperá el redeploy del backend.

Verificación: abrí la consola del navegador en Vercel y confirmá que no hay errores de CORS al llamar a `/api/...`.

---

## 7. PWA instalable en Android

### 7.1 Instalar

1. Abrí `https://<tu-app>.vercel.app` en **Chrome Android**.
2. Esperá unos segundos. Aparece el aviso **“Instalar CPVS Biomédico”**.
3. Tocá **Instalar app**.
4. También podés usar el menú de Chrome → **Instalar aplicación** / **Agregar a pantalla principal**.

En iOS Safari no existe `beforeinstallprompt`. Se instala manualmente desde **Compartir → Agregar a pantalla de inicio**.

### 7.2 Verificar que la PWA está activa

En Chrome de escritorio:

1. DevTools → **Application** → **Manifest**: debe mostrar nombre, íconos y `display: standalone`.
2. **Application** → **Service Workers**: debe figurar `sw.js` activo.
3. **Application** → **Cache Storage**: debe existir `workbox-precache`.

En el celular, al abrir la app instalada no debe verse la barra de direcciones.

### 7.3 Actualizaciones

`registerType: 'autoUpdate'` + `skipWaiting` hacen que la PWA tome la nueva versión al recargar. Si un usuario queda con una versión vieja, cerrar y abrir la app fuerza la actualización.

---

## 8. Escáner de cámara

### 8.1 Cómo funciona

- Pide cámara trasera con `facingMode: environment`.
- Si el navegador soporta `BarcodeDetector` (Chrome Android moderno), lo usa.
- Si no (iOS Safari, Firefox, algunos Android), carga **ZXing** como fallback.
- Siempre queda el ingreso manual de sticker/serie/QR.

### 8.2 Requisitos

- La app debe abrirse por **HTTPS**. Vercel ya lo garantiza.
- El usuario debe aceptar el permiso de cámara la primera vez.
- Si otro proceso usa la cámara, la app muestra un mensaje y permite el ingreso manual.

### 8.3 Probar

1. Instalá la PWA o abrila en Chrome Android.
2. Tocá el botón de escáner.
3. Aceptá el permiso de cámara.
4. Apuntá a un QR de etiqueta CPVS.
5. Verificá que abre la ficha del equipo y reproduce el sonido/vibración.
6. Probá también un código **Code 128** y un **Code 39** si la clínica los usa.

### 8.4 Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| “La cámara requiere HTTPS” | Abriste por HTTP o IP local | Usá la URL de Vercel |
| “Permiso denegado” | Bloqueaste la cámara | Ajustes del sitio → Cámara → Permitir |
| “Cámara en uso” | Otra app la ocupa | Cerrá la otra app y reintentá |
| No detecta el QR | Poca luz o QR pequeño | Usá linterna, acercate o ingresá el código manual |
| No detecta en iPhone | `BarcodeDetector` no existe | ZXing debería activarse; si falla, usá ingreso manual |

---

## 9. Impresión de etiquetas

### 9.1 Desde PC

El botón **Imprimir** usa `window.print()` y los estilos `@media print`. Funciona en Chrome/Edge de escritorio.

- Tamaños disponibles: **50×50 mm** y **40×40 mm**.
- Se imprimen en A4, con 3 o 4 columnas según el tamaño.
- Podés alternar guía de corte o marco sólido.

### 9.2 Desde Android / PWA

`window.print()` puede no abrir el diálogo en algunos WebView. Por eso se agregaron dos botones:

- **PDF**: genera un PDF A4 con las etiquetas y lo descarga.
- **Compartir** (ícono): usa `navigator.share` para enviar el PDF a otra app (impresora, WhatsApp, Drive, etc.).

Flujo recomendado en Android:

1. Abrí **Etiquetas**.
2. Elegí categoría, equipo individual o selección manual.
3. Tocá **PDF**.
4. Abrí el PDF y usá **Imprimir** del visor, o **Compartir** hacia la app de la impresora.

### 9.3 Impresora térmica

Si la clínica usa impresora térmica:

1. Generá el PDF.
2. Compartilo con la app del fabricante (Zebra, Brother, Xprinter, etc.).
3. Configurá el tamaño de etiqueta en esa app.
4. Verificá que el QR siga siendo legible.

> Para integración directa Bluetooth/USB haría falta un plugin nativo (ver issue `AND-04` del backlog).

### 9.4 Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| “Imprimir” no hace nada en Android | WebView sin diálogo de impresión | Usá **PDF** o **Compartir** |
| El PDF sale en blanco | Bloqueo de imágenes/QR | Reintentá; verificá que el QR se vea en la vista previa |
| Etiqueta cortada | Tamaño de papel distinto | Ajustá escala en el visor o usá 50×50 mm |
| QR ilegible | Impresión muy chica | Usá 50×50 mm y calidad alta |

---

## 10. Backups

El disco de Render sobrevive reinicios, pero **no es un backup**. Para copias consistentes:

```bash
# En Render Shell, dentro de backend/
npm run backup
```

El script usa `sqlite.backup()` de Node y crea:

```text
/data/backups/clinica_biomedico-<fecha>.sqlite
```

Conserva los últimos 14 backups. Para recuperar:

1. Detené el servicio.
2. Reemplazá `/data/clinica_biomedico.sqlite` por el backup elegido.
3. Iniciá el servicio.
4. Verificá `/health` y el dashboard.

> Los backups en el mismo disco no protegen contra pérdida del disco. Copiá periódicamente el archivo a un storage externo (S3, Backblaze, Google Drive, etc.) o configurá un Cron Job de Render.

---

## 11. Checklist post-deploy

Marcá cada punto después de desplegar:

### Backend
- [ ] `GET https://<api>.onrender.com/health` responde `status: OK` y `database: connected`.
- [ ] `GET https://<api>.onrender.com/docs` abre Swagger.
- [ ] El servicio tiene disco persistente montado en `/data`.
- [ ] `DB_PATH=/data/clinica_biomedico.sqlite`.
- [ ] `JWT_SECRET` está definido y no es el valor de desarrollo.
- [ ] `CORS_ORIGIN` incluye el dominio de Vercel.
- [ ] El seed corrió y hay 42 bombas + 22 respiradores.

### Frontend
- [ ] La SPA carga en `https://<app>.vercel.app`.
- [ ] Navegar entre pestañas no da 404.
- [ ] `VITE_API_URL` apunta al backend de Render.
- [ ] No hay errores de CORS en la consola.
- [ ] El login con `alejandra / 1234` funciona.

### Funcionalidad
- [ ] Dashboard muestra conteos correctos.
- [ ] Listado de equipos carga los 64 equipos.
- [ ] Alta de equipo funciona.
- [ ] Préstamo de equipo funciona.
- [ ] Devolución LT8 funciona.
- [ ] Baja y reactivación funcionan.
- [ ] Auditoría registra los cambios.

### PWA
- [ ] Chrome Android muestra el aviso de instalación.
- [ ] La app instalada abre en modo standalone.
- [ ] El manifest y el service worker están activos.
- [ ] La app abre sin conexión (shell) y la API falla con mensaje claro.

### Cámara
- [ ] El escáner pide permiso de cámara.
- [ ] Detecta un QR real de etiqueta CPVS.
- [ ] Detecta Code 128 / Code 39 si aplica.
- [ ] El ingreso manual funciona como fallback.

### Impresión
- [ ] En PC, **Imprimir** abre el diálogo y respeta 50×50 / 40×40 mm.
- [ ] En Android, **PDF** descarga un archivo legible.
- [ ] **Compartir** envía el PDF a otra app.
- [ ] El QR impreso se escanea con el celular.

### Persistencia
- [ ] Crear un equipo de prueba.
- [ ] Hacer un redeploy del backend en Render.
- [ ] Verificar que el equipo de prueba sigue existiendo.
- [ ] Ejecutar `npm run backup` y verificar que se creó el archivo.

---

## 12. Costos estimados

| Servicio | Plan | Costo aproximado |
|---|---|---|
| Vercel | Hobby | USD 0 (uso no comercial) |
| Vercel | Pro | USD 20/mes por usuario |
| Render | Starter + disco 1 GB | USD 7/mes + disco |
| Render | Free | USD 0, **sin disco persistente** |
| Dominio propio | opcional | según registrador |

> Para un piloto interno, Render Starter es el mínimo viable. El plan Free pierde la base en cada reinicio.

---

## 13. Rollback

### Backend
1. Render → servicio → **Events** / **Deploys**.
2. Elegí el deploy anterior → **Rollback**.
3. Verificá `/health`.

### Base de datos
1. Detené el servicio.
2. Restaurá el backup en `/data/clinica_biomedico.sqlite`.
3. Iniciá el servicio.

### Frontend
1. Vercel → proyecto → **Deployments**.
2. Elegí el deploy anterior → **Promote to Production**.

---

## 14. Limitaciones conocidas

- **Una sola instancia de backend.** SQLite no escala horizontalmente. No actives autoscaling ni múltiples réplicas.
- **Vercel no puede acceder a SQL Server on-premise** sin VPN o endpoint público. Para producción institucional, ver camino C del backlog.
- **La PWA no es una app nativa.** Para cámara avanzada, impresión térmica directa o notificaciones push hace falta la APK (épica C).
- **Los datos clínicos no se cachean.** La API usa `NetworkOnly`; si no hay red, la app muestra error, no datos viejos.
- **El seed es de demo.** Antes de producción real, reemplazar usuarios y contraseñas demo.

---

## 15. Próximos pasos sugeridos

1. Completar el checklist post-deploy en un Android real.
2. Configurar backup externo (S3/Backblaze) o Cron Job de Render.
3. Definir dominio propio y actualizar `CORS_ORIGIN`.
4. Evaluar PWA vs APK según necesidad de impresión térmica.
5. Cuando la clínica habilite SQL Server, ejecutar los issues `SQL-01` a `SQL-09` del backlog.
