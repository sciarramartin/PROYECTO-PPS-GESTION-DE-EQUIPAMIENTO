-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 03_migration_mantenimiento.sql  (MNT-01 / #27)
--
-- Lleva [dbo].[mantenimientos_equipos] al modelo de órdenes de dos pasos:
--   REPORTADA (falla informada, equipo bloqueado) -> ABIERTA (entregado al taller)
--   -> EN_REPARACION -> CERRADA, más ANULADA.
-- Idempotente: se puede ejecutar sobre una base vacía, sobre una con la tabla
-- creada por 01_schema_sqlserver.sql (con datos) o sobre una ya migrada.
-- Conserva todas las filas: usuario_entrego_id -> usuario_reporta_id y
-- fecha_envio -> fecha_reporte.
-- ==============================================================================

USE [selfcontrol];
GO

-- 1. Base vacía: crear la tabla directamente con el modelo nuevo -----------------
IF OBJECT_ID(N'dbo.mantenimientos_equipos', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[mantenimientos_equipos](
        [id_mantenimiento] [int] IDENTITY(1,1) NOT NULL,
        [id_equipo] [int] NOT NULL,
        [estado_orden] [varchar](20) NOT NULL CONSTRAINT [DF_mantenimientos_estado] DEFAULT ('REPORTADA'),
        [criticidad] [varchar](10) NULL,
        [falla_codigo] [varchar](30) NULL,
        [falla_declarada] [varchar](255) NOT NULL,
        [fecha_reporte] [datetime] NOT NULL,
        [usuario_reporta_id] [numeric](18, 0) NOT NULL,
        [ubicacion_origen_id] [int] NULL,
        [tipo_taller] [varchar](20) NULL,
        [id_proveedor] [int] NULL,
        [proveedor_externo] [varchar](100) NULL,
        [numero_remito_externo] [varchar](50) NULL,
        [motivo_excepcion_remito] [varchar](255) NULL,
        [libro_servicio_id] [int] NULL,
        [numero_acta_papel] [varchar](50) NULL,
        [fecha_envio] [datetime] NULL,
        [usuario_entrego_id] [numeric](18, 0) NULL,
        [motivo_demora] [varchar](255) NULL,
        [fecha_ultimo_recordatorio] [datetime] NULL,
        [fecha_reclamo] [datetime] NULL,
        [nota_reclamo] [varchar](255) NULL,
        [fecha_devolucion] [datetime] NULL,
        [numero_serie_devuelto] [varchar](50) NULL,
        [inconsistencia_serie] [bit] NOT NULL CONSTRAINT [DF_mantenimientos_inconsistencia] DEFAULT 0,
        [serie_intento_fallido] [varchar](50) NULL,
        [fecha_inconsistencia] [datetime] NULL,
        [motivo_excepcion_serie] [varchar](255) NULL,
        [usuario_recibio_id] [numeric](18, 0) NULL,
        [resultado] [varchar](15) NULL,
        [fecha_cierre] [datetime] NULL,
        [observaciones] [varchar](500) NULL,
        CONSTRAINT [PK_mantenimientos_equipos] PRIMARY KEY CLUSTERED ([id_mantenimiento] ASC),
        CONSTRAINT [FK_mantenimientos_equipo] FOREIGN KEY ([id_equipo]) REFERENCES [dbo].[equipos_biomedicos] ([id_equipo])
    );
END
GO

-- 2. Base existente: quitar los CHECK y DEFAULT viejos ----------------------------
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_tipo' AND parent_object_id = OBJECT_ID(N'dbo.mantenimientos_equipos'))
    ALTER TABLE [dbo].[mantenimientos_equipos] DROP CONSTRAINT [CK_mantenimientos_tipo];
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_estado' AND parent_object_id = OBJECT_ID(N'dbo.mantenimientos_equipos'))
    ALTER TABLE [dbo].[mantenimientos_equipos] DROP CONSTRAINT [CK_mantenimientos_estado];
GO

-- DEFAULT sin nombre de estado_orden ('ABIERTA') y fecha_envio (GETDATE())
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql = @sql + N'ALTER TABLE [dbo].[mantenimientos_equipos] DROP CONSTRAINT ' + QUOTENAME(dc.name) + N'; '
FROM sys.default_constraints dc
INNER JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
WHERE dc.parent_object_id = OBJECT_ID(N'dbo.mantenimientos_equipos')
  AND c.name IN ('estado_orden', 'fecha_envio')
  AND dc.name <> 'DF_mantenimientos_estado';
IF @sql <> N'' EXEC sp_executesql @sql;
GO

IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = 'DF_mantenimientos_estado')
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD CONSTRAINT [DF_mantenimientos_estado] DEFAULT ('REPORTADA') FOR [estado_orden];
GO

-- 3. Nulidad: taller, entrega y fecha de envío se completan en la derivación ----
ALTER TABLE [dbo].[mantenimientos_equipos] ALTER COLUMN [tipo_taller] [varchar](20) NULL;
ALTER TABLE [dbo].[mantenimientos_equipos] ALTER COLUMN [usuario_entrego_id] [numeric](18, 0) NULL;
ALTER TABLE [dbo].[mantenimientos_equipos] ALTER COLUMN [fecha_envio] [datetime] NULL;
GO

-- 4. Columnas nuevas ---------------------------------------------------------------
IF COL_LENGTH('dbo.mantenimientos_equipos', 'criticidad') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [criticidad] [varchar](10) NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'falla_codigo') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [falla_codigo] [varchar](30) NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'fecha_reporte') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [fecha_reporte] [datetime] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'usuario_reporta_id') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [usuario_reporta_id] [numeric](18, 0) NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'ubicacion_origen_id') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [ubicacion_origen_id] [int] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'id_proveedor') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [id_proveedor] [int] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'libro_servicio_id') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [libro_servicio_id] [int] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'motivo_demora') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [motivo_demora] [varchar](255) NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'fecha_ultimo_recordatorio') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [fecha_ultimo_recordatorio] [datetime] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'fecha_reclamo') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [fecha_reclamo] [datetime] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'resultado') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [resultado] [varchar](15) NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'fecha_cierre') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [fecha_cierre] [datetime] NULL;
IF COL_LENGTH('dbo.mantenimientos_equipos', 'observaciones') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [observaciones] [varchar](500) NULL;
GO

-- 5. Conservar las órdenes existentes (en lote aparte: las columnas ya existen) --
UPDATE [dbo].[mantenimientos_equipos]
SET [usuario_reporta_id] = [usuario_entrego_id]
WHERE [usuario_reporta_id] IS NULL;

UPDATE [dbo].[mantenimientos_equipos]
SET [fecha_reporte] = COALESCE([fecha_envio], GETDATE())
WHERE [fecha_reporte] IS NULL;
GO

ALTER TABLE [dbo].[mantenimientos_equipos] ALTER COLUMN [usuario_reporta_id] [numeric](18, 0) NOT NULL;
ALTER TABLE [dbo].[mantenimientos_equipos] ALTER COLUMN [fecha_reporte] [datetime] NOT NULL;
GO

-- 6. Restricciones con nombre (modificables en ambos motores) ------------------
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_estado_v2')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [CK_mantenimientos_estado_v2]
        CHECK ([estado_orden] IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION', 'CERRADA', 'ANULADA'));
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_tipo_v2')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [CK_mantenimientos_tipo_v2]
        CHECK ([tipo_taller] IS NULL OR [tipo_taller] IN ('INTERNO', 'EXTERNO'));
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_criticidad')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [CK_mantenimientos_criticidad]
        CHECK ([criticidad] IS NULL OR [criticidad] IN ('CRITICA', 'NORMAL'));
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_resultado')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [CK_mantenimientos_resultado]
        CHECK ([resultado] IS NULL OR [resultado] IN ('REPARADO', 'IRREPARABLE'));
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_usuario_reporta')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_usuario_reporta]
        FOREIGN KEY ([usuario_reporta_id]) REFERENCES [dbo].[usuarios] ([id_usuarios]);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_usuario_entrego')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_usuario_entrego]
        FOREIGN KEY ([usuario_entrego_id]) REFERENCES [dbo].[usuarios] ([id_usuarios]);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_usuario_recibio')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_usuario_recibio]
        FOREIGN KEY ([usuario_recibio_id]) REFERENCES [dbo].[usuarios] ([id_usuarios]);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_ubicacion_origen')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_ubicacion_origen]
        FOREIGN KEY ([ubicacion_origen_id]) REFERENCES [dbo].[ubicaciones] ([id_ubicacion]);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_libro_servicio')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_libro_servicio]
        FOREIGN KEY ([libro_servicio_id]) REFERENCES [dbo].[ubicaciones] ([id_ubicacion]);
-- FK de id_proveedor: se agrega con el catálogo de proveedores (MNT-25 / #51).
GO

-- 7. Índices --------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_equipo_estado' AND object_id = OBJECT_ID(N'dbo.mantenimientos_equipos'))
    CREATE INDEX [IX_mantenimientos_equipo_estado] ON [dbo].[mantenimientos_equipos] ([id_equipo], [estado_orden]);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_estado_envio' AND object_id = OBJECT_ID(N'dbo.mantenimientos_equipos'))
    CREATE INDEX [IX_mantenimientos_estado_envio] ON [dbo].[mantenimientos_equipos] ([estado_orden], [fecha_envio]);
GO

-- Una sola orden activa por equipo (índice único filtrado)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_mantenimientos_orden_activa' AND object_id = OBJECT_ID(N'dbo.mantenimientos_equipos'))
    CREATE UNIQUE INDEX [UX_mantenimientos_orden_activa] ON [dbo].[mantenimientos_equipos] ([id_equipo])
        WHERE [estado_orden] IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION');
GO
