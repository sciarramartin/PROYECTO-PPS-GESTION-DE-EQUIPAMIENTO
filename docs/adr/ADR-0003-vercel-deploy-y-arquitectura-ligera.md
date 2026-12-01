# ADR-0003: Despliegue Ligero orientado a Vercel + Backend Monolito Modular (sin RabbitMQ / Grafana / Docker Compose)

* **Estado:** Aceptado
* **Contexto:** Para validar rápidamente con usuarios reales (Alejandra y supervisión) se prioriza iterar velozmente desplegando el frontend React/Vite en **Vercel** conectado al backend Node/Express + SQLite (con interfaz `IDatabase` preparada para SQL Server institucional), bajo un volumen de tráfico bajo.
* **Decisión:**
  1. Descartar infraestructura distribuida pesada (RabbitMQ, MongoDB `rs0`, Prometheus/Grafana y orquestación Docker Compose multi-contenedor) que solo agrega fricción operativa para baja concurrencia.
  2. Conservar únicamente las prácticas de alto retorno: transacciones SQL ACID (`BEGIN IMMEDIATE/COMMIT/ROLLBACK`), errores RFC 7807, logging JSON `pino` con `x-correlation-id`, OpenAPI `/docs` y configuración Vercel (`frontend/vercel.json`, `CORS_ORIGIN`, `VITE_API_URL`).
* **Consecuencia:** Despliegue e iteración continua ágil manteniendo estándares sólidos de ingeniería en el backend.
