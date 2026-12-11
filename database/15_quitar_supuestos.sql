-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 15_quitar_supuestos.sql
-- Se quitan del sistema los supuestos que todavía no validó la clínica:
--   * Turnos de guardia (diurno / nocturno / fin de semana): se elimina la columna
--     usuarios.turno_asignado y la configuración TURNO_DIURNO_*.
--   * Aviso de próximo service: ya no tiene valor por defecto. Vacío = sin aviso.
--   * Catálogo de proveedores de service: se elimina la tabla proveedores_service
--     y la FK id_proveedor de las órdenes.
--   * Entrega al taller: solo nombre (proveedor_externo, ya existente) y contacto
--     (columna nueva taller_contacto). Los campos históricos de remito, folio,
--     tipo de taller, criticidad y código de falla quedan en la tabla sin uso,
--     para no perder datos ya cargados.
-- Idempotente: se puede ejecutar más de una vez.
-- ==============================================================================

USE [selfcontrol];
GO

-- 1) Turnos ------------------------------------------------------------------
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_usuarios_turno_asignado')
    ALTER TABLE [dbo].[usuarios] DROP CONSTRAINT [CK_usuarios_turno_asignado];
GO

IF COL_LENGTH('dbo.usuarios', 'turno_asignado') IS NOT NULL
    ALTER TABLE [dbo].[usuarios] DROP COLUMN [turno_asignado];
GO

DELETE FROM [dbo].[configuracion_sistema] WHERE [clave] IN ('TURNO_DIURNO_DESDE', 'TURNO_DIURNO_HASTA');
GO

-- 2) Aviso de service sin valor por defecto (solo si nadie lo cambió a mano) -----
UPDATE [dbo].[configuracion_sistema]
SET [valor] = ''
WHERE [clave] = 'SERVICE_AVISO_DIAS' AND [valor] = '30' AND [actualizado_por] IS NULL;
GO

-- 3) Catálogo de proveedores ---------------------------------------------------
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_proveedor' AND object_id = OBJECT_ID('dbo.mantenimientos_equipos'))
    DROP INDEX [IX_mantenimientos_proveedor] ON [dbo].[mantenimientos_equipos];
GO

IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_proveedor')
    ALTER TABLE [dbo].[mantenimientos_equipos] DROP CONSTRAINT [FK_mantenimientos_proveedor];
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'id_proveedor') IS NOT NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] DROP COLUMN [id_proveedor];
GO

IF OBJECT_ID('dbo.proveedores_service', 'U') IS NOT NULL
    DROP TABLE [dbo].[proveedores_service];
GO

-- 4) Entrega al taller: nombre (proveedor_externo) y contacto -------------------
IF COL_LENGTH('dbo.mantenimientos_equipos', 'taller_contacto') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [taller_contacto] [varchar](150) NULL;
GO
