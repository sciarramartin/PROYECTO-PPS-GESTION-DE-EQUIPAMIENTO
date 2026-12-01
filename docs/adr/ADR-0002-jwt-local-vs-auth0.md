# ADR-0002: Autenticación JWT Local con RBAC vs. Auth0 SaaS Externo

* **Estado:** Aceptado
* **Contexto:** La aplicación opera en un entorno hospitalario con guardia 24/7 y una base reducida de operadores internos (~5 a 20 usuarios: `ADMIN`, `SUPERVISOR_GENERAL`, `SUPERVISOR_AREA`, `TECNICO`).
* **Decisión:** Implementar autenticación **JWT HS256 local** con contraseñas hasheadas con `bcryptjs` sobre la tabla institucional `usuarios`, en lugar de delegar identidad a un proveedor SaaS en la nube como Auth0.
* **Consecuencia:** Disponibilidad operativa continua sin depender de servicios externos ni cuotas SaaS durante guardias nocturnas, con control estricto `requireRole(['ADMIN'])` en rutas administrativas de Backoffice.
