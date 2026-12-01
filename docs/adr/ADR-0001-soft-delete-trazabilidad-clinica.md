# ADR-0001: Baja Patrimonial Segura (Soft Delete) vs. Eliminación Física

* **Estado:** Aceptado
* **Contexto:** La Clínica Privada Vélez Sarsfield está sujeta a auditorías de la Dirección General de Regulación Sanitaria (Ministerio de Salud de Córdoba). Borrar físicamente un equipo médico o una sala que participó en movimientos clínicos destruye la trazabilidad retrospectiva.
* **Decisión:**
  1. Los equipos que poseen historial en `movimientos_equipos` o `mantenimientos_equipos` **tienen bloqueado el `DELETE` físico** (`409 Conflict`, código `HISTORY_EXISTS`) y solo pueden pasar a `estado_operativo = 'DE_BAJA'` mediante `PATCH /api/equipos/:id/baja` con `motivo_baja` obligatorio.
  2. Solo se habilita `DELETE` físico para activos recién cargados por error que no registran historial.
  3. Las ubicaciones (`ubicaciones.activo = 0`) y modelos (`articulos.baja`) siguen el mismo criterio no destructivo.
* **Consecuencia:** Integridad legal 100% preservada ante inspecciones y recuperación en 1 clic desde el *Archivo de Bajas* del Backoffice.
