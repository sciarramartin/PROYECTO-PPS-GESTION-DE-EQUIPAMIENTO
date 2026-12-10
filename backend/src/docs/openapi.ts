export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'CPVS - API Gestión y Trazabilidad Biomédica',
    version: '2.0.0',
    description:
      'API REST para la Clínica Privada Vélez Sarsfield. Incluye operación de guardia (préstamos/retornos LT8), Backoffice completo (Equipos, Modelos, Ubicaciones, Usuarios) con autenticación JWT local, errores RFC 7807 y auditoría inmutable.',
  },
  servers: [
    { url: 'http://localhost:3001', description: 'Servidor Local' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      Rfc7807Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          type: { type: 'string', example: 'https://cpvs.local/errors/CONFLICT' },
          title: { type: 'string', example: 'Conflicto de integridad' },
          status: { type: 'integer', example: 409 },
          detail: { type: 'string' },
          instance: { type: 'string' },
          code: { type: 'string', example: 'CONFLICT' },
          message: { type: 'string' },
          retryable: { type: 'boolean', example: false },
          correlationId: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Health check de API y SQLite',
        responses: { '200': { description: 'Servicio operativo' } },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión local con JWT HS256',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['login_name', 'password'],
                properties: {
                  login_name: { type: 'string', example: 'alejandra' },
                  password: { type: 'string', example: '1234' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Token JWT y perfil del operador' },
          '401': { description: 'Credenciales inválidas (RFC 7807)' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Autenticación'],
        summary: 'Obtener operador autenticado actual',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Perfil actual' }, '401': { description: 'No autenticado' } },
      },
    },
    '/api/dashboard/resumen': {
      get: {
        tags: ['Tablero'],
        summary: 'Resumen de stock por familia y servicio clínico',
        responses: { '200': { description: 'Métricas globales y desglose por servicio' } },
      },
    },
    '/api/equipos': {
      get: {
        tags: ['Equipos'],
        summary: 'Listar equipos biomédicos (filtros estado, categoria, deposito_id, habilitado=1|0; opcional incluir_baja=true)',
        parameters: [
          { name: 'habilitado', in: 'query', schema: { type: 'string', enum: ['1', '0'] }, description: 'MNT-12: 1 habilitados, 0 en trámite' },
        ],
        responses: { '200': { description: 'Lista de equipos' }, '400': { description: 'Parámetro habilitado inválido' } },
      },
      post: {
        tags: ['Equipos (Backoffice)'],
        summary: 'Registrar nuevo equipo biomédico (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: {
          '201': { description: 'Equipo creado' },
          '403': { description: 'Requiere rol ADMIN' },
          '409': { description: 'Número de serie o QR duplicado' },
        },
      },
    },
    '/api/equipos/{id}': {
      get: {
        tags: ['Equipos'],
        summary: 'Obtener ficha de equipo por ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '200': { description: 'Equipo encontrado' }, '404': { description: 'No encontrado' } },
      },
      put: {
        tags: ['Equipos (Backoffice)'],
        summary: 'Editar equipo biomédico (solo ADMIN)',
        description:
          'MNT-07: no cambia el estado operativo. En Paciente y En Taller solo cambian por traslados y órdenes de mantenimiento; la baja y la reactivación tienen sus propias rutas.',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          '200': { description: 'Equipo actualizado' },
          '409': { description: 'Serie o QR duplicado, o cambio de estado que corresponde a otro flujo (STATUS_MANAGED_BY_FLOW)' },
        },
      },
      delete: {
        tags: ['Equipos (Backoffice)'],
        summary: 'Eliminar físicamente un equipo SIN historial (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          '200': { description: 'Eliminado definitivamente' },
          '409': { description: 'Bloqueado por trazabilidad histórica (usar Baja Patrimonial)' },
        },
      },
    },
    '/api/equipos/{id}/baja': {
      patch: {
        tags: ['Equipos (Backoffice)'],
        summary: 'Registrar Baja Patrimonial segura (DE_BAJA)',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '200': { description: 'Baja registrada' }, '409': { description: 'Equipo EN_USO' } },
      },
    },
    '/api/equipos/{id}/reactivar': {
      patch: {
        tags: ['Equipos (Backoffice)'],
        summary: 'Reactivar equipo dado de baja',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '200': { description: 'Equipo reactivado' } },
      },
    },
    '/api/ubicaciones': {
      get: { tags: ['Ubicaciones'], summary: 'Listar sectores, depósitos y camas', responses: { '200': { description: 'OK' } } },
      post: {
        tags: ['Ubicaciones (Backoffice)'],
        summary: 'Crear sector, depósito o cama (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Ubicación creada' } },
      },
    },
    '/api/articulos': {
      get: { tags: ['Artículos'], summary: 'Listar modelos electromédicos', responses: { '200': { description: 'OK' } } },
      post: {
        tags: ['Artículos (Backoffice)'],
        summary: 'Crear modelo electromédico con categoría explícita (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Artículo creado' } },
      },
    },
    '/api/usuarios': {
      get: {
        tags: ['Usuarios (Backoffice)'],
        summary: 'Listar operadores (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Lista sin contraseñas' } },
      },
      post: {
        tags: ['Usuarios (Backoffice)'],
        summary: 'Crear usuario con clave hasheada bcrypt (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Usuario creado' } },
      },
    },
    '/api/movimientos/prestamo': {
      post: {
        tags: ['Operación Guardia'],
        summary: 'Registrar préstamo rápido a sala/cama (transacción ACID)',
        responses: { '201': { description: 'Préstamo registrado' }, '401': { description: 'Sin sesión' }, '403': { description: 'Rol sin permiso' }, '409': { description: 'Equipo no disponible' } },
      },
    },
    '/api/movimientos/retorno': {
      post: {
        tags: ['Operación Guardia'],
        summary: 'Registrar reingreso con certificación obligatoria LT8',
        responses: { '200': { description: 'Reingreso confirmado' }, '400': { description: 'Falta tilde LT8' } },
      },
    },
    '/api/movimientos': {
      get: {
        tags: ['Operación Guardia'],
        summary: 'Reporte de movimientos por turno (DIURNO, NOCTURNO, FIN_DE_SEMANA), agrupado por usuario',
        parameters: [
          { name: 'turno', in: 'query', schema: { type: 'string', enum: ['DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA'] } },
          { name: 'desde', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'hasta', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'usuario_id', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'Eventos y totales por usuario' }, '401': { description: 'Sin sesión' }, '403': { description: 'Rol sin permiso' } },
      },
    },
    '/api/mantenimientos': {
        get: { tags: ['Mantenimiento'], summary: 'Listar órdenes (filtros estado —acepta "activas"—, tipo_taller, id_equipo, servicio, semaforo, antiguedad_min, remito, folio, serie; orden=antiguedad, más antiguas primero)', responses: { '200': { description: 'Órdenes con dias_en_taller, semaforo, recordatorios_generados y turno_reporte' } } },
    },
    '/api/mantenimientos/falla': {
        post: { tags: ['Mantenimiento'], summary: 'Reportar falla: crea la orden REPORTADA, bloquea el equipo y cierra el traslado activo', responses: { '201': { description: 'Orden creada' }, '404': { description: 'Equipo inexistente' }, '409': { description: 'Orden activa o equipo de baja' } } },
    },
    '/api/mantenimientos/{id}': {
        get: { tags: ['Mantenimiento'], summary: 'Detalle de una orden', responses: { '200': { description: 'Orden' }, '404': { description: 'No existe' } } },
        patch: { tags: ['Mantenimiento'], summary: 'Datos complementarios (motivo de demora, remito, proveedor, reclamo, EN_REPARACION)', responses: { '200': { description: 'Orden actualizada' }, '409': { description: 'Orden cerrada o transición inválida' } } },
    },
    '/api/mantenimientos/{id}/derivar': {
        post: { tags: ['Mantenimiento'], summary: 'Entrega al taller (REPORTADA -> ABIERTA) con folio del libro de actas; si es EXTERNO exige proveedor y remito 0000-00000000 (o motivo_excepcion_remito)', responses: { '200': { description: 'Orden ABIERTA' }, '400': { description: 'Datos faltantes o remito fuera de formato' }, '409': { description: 'Transición inválida' } } },
    },
    '/api/mantenimientos/{id}/recibir': {
        post: { tags: ['Mantenimiento'], summary: 'Reingreso con verificación estricta de número de serie y resultado (-> CERRADA); serie_ilegible + motivo_excepcion_serie solo ADMIN', responses: { '200': { description: 'Orden CERRADA' }, '403': { description: 'Excepción de serie sin rol ADMIN' }, '409': { description: 'Serie distinta (SERIAL_MISMATCH: el intento se audita y la orden queda marcada con inconsistencia) o transición inválida' } } },
    },
    '/api/mantenimientos/{id}/anular': {
        post: { tags: ['Mantenimiento'], summary: 'Anular por error de carga (desde REPORTADA o ABIERTA)', responses: { '200': { description: 'Orden ANULADA' }, '409': { description: 'Transición inválida' } } },
    },
    '/api/mantenimientos/{id}/reclamar': {
        post: {
          tags: ['Mantenimiento'],
          summary: 'MNT-08: registrar un reclamo al taller o al proveedor (fecha y nota)',
          responses: { '200': { description: 'Reclamo registrado' }, '400': { description: 'Falta la nota' }, '409': { description: 'La orden no está en taller' } },
        },
    },
    '/api/proveedores': {
        get: { tags: ['Proveedores'], summary: 'MNT-25: catálogo de proveedores de service externo (activos; incluir_inactivos=1 para ADMIN)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Proveedores con cantidad de órdenes' } } },
        post: { tags: ['Proveedores'], summary: 'Alta de proveedor (ADMIN). Nombre único sin distinguir mayúsculas ni espacios', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Creado' }, '409': { description: 'Nombre duplicado' } } },
    },
    '/api/proveedores/{id}': {
        put: { tags: ['Proveedores'], summary: 'Edición de proveedor (ADMIN)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Actualizado' } } },
        delete: { tags: ['Proveedores'], summary: 'Eliminar un proveedor sin órdenes (ADMIN); con órdenes solo baja lógica', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Eliminado' }, '409': { description: 'Tiene órdenes: usar baja lógica' } } },
    },
    '/api/proveedores/{id}/estado': {
        patch: { tags: ['Proveedores'], summary: 'Baja lógica o reactivación { activo }', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Estado cambiado' } } },
    },
    '/api/reportes/planilla-ministerial': {
        get: {
          tags: ['Reportes'],
          summary: 'MNT-13: planilla para Regulación Sanitaria (servicio, equipo, marca, modelo, serie, tipo de mantenimiento, último service, condición, CUIT, observaciones con remito)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'formato', in: 'query', schema: { type: 'string', enum: ['json', 'xlsx'] } },
            { name: 'servicio', in: 'query', schema: { type: 'integer' } },
            { name: 'sede', in: 'query', schema: { type: 'integer' } },
            { name: 'incluir_bajas', in: 'query', schema: { type: 'string', enum: ['1'] } },
          ],
          responses: { '200': { description: 'Filas en JSON o archivo .xlsx' }, '400': { description: 'Formato inválido' } },
        },
    },
    '/api/reportes/calidad-datos': {
        get: {
          tags: ['Reportes'],
          summary: 'MNT-14: equipos con datos dudosos por grupo (serie ficticia, sin servicio base, sin habilitación, código atípico). formato=xlsx para exportar. Solo ADMIN.',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Grupos con cantidad, pendientes y equipos' } },
        },
    },
    '/api/reportes/calidad-datos/{id_equipo}/{tipo}': {
        put: {
          tags: ['Reportes'],
          summary: 'MNT-14: observación y marca "regularizado" de un caso (la marca exige observación). Solo ADMIN.',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Guardado' }, '400': { description: 'Falta la justificación o tipo inválido' }, '404': { description: 'El equipo no tiene esa inconsistencia' } },
        },
    },
    '/api/reportes/habilitacion': {
        get: {
          tags: ['Reportes'],
          summary: 'MNT-12: habilitación ministerial por servicio y por familia (total, habilitados, en trámite, diferencia)',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Totales, servicios y familias' }, '403': { description: 'Solo ADMIN y Supervisor General' } },
        },
    },
    '/api/alertas': {
        get: {
          tags: ['Alertas'],
          summary: 'MNT-10: alertas operativas del rol (retención 48/72 h, taller cada 7 días y límite, serie inconsistente). Evalúa antes de listar.',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'solo_no_leidas', in: 'query', schema: { type: 'string', enum: ['1'] } },
            { name: 'incluir_resueltas', in: 'query', schema: { type: 'string', enum: ['1'] } },
          ],
          responses: { '200': { description: 'Alertas con severidad, mensaje, leida y acción sugerida; no_leidas' } },
        },
    },
    '/api/alertas/{id}/leer': {
        post: { tags: ['Alertas'], summary: 'Marcar una alerta como leída por el usuario', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Leída' }, '404': { description: 'No existe o no corresponde al rol' } } },
    },
    '/api/alertas/leer-todas': {
        post: { tags: ['Alertas'], summary: 'Marcar como leídas todas las alertas abiertas del usuario', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Cantidad marcada' } } },
    },
    '/api/equipos/{id}/historial': {
        get: {
          tags: ['Equipos'],
          summary: 'MNT-09: línea de tiempo del equipo (traslados, services, cambios de ficha, baja y reactivación). Solo lectura.',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'categoria', in: 'query', schema: { type: 'string', enum: ['TRASLADO', 'MANTENIMIENTO', 'FICHA'] } },
            { name: 'orden', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
            { name: 'offset', in: 'query', schema: { type: 'integer' } },
          ],
          responses: { '200': { description: 'Eventos con tipo, fecha, usuario, turno, origen, destino y detalle; total y reincidencia' } },
        },
    },
    '/api/equipos/{id}/mantenimientos': {
        get: { tags: ['Mantenimiento'], summary: 'Órdenes de mantenimiento de un equipo', responses: { '200': { description: 'Historial de órdenes' } } },
    },
    '/api/configuracion/publica': {
      get: {
        tags: ['Configuración'],
        summary: 'Parámetros públicos del sistema (p. ej. LT8_MINUTOS)',
        responses: { '200': { description: 'Mapa clave/valor de la configuración pública' } },
      },
    },
    '/api/auditoria': {
      get: {
        tags: ['Auditoría (Backoffice)'],
        summary: 'Consultar log inmutable de auditoría administrativa (solo ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Eventos de auditoría' } },
      },
    },
  },
};
