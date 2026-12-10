-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 06_derivacion_taller.sql  (MNT-05 / #31)
-- Derivación a taller: motivo de excepción del remito e índices de búsqueda
-- por remito y folio del libro de actas. Idempotente.
-- El formato oficial del remito (0000-00000000) se valida en el servicio.
-- ==============================================================================

USE [selfcontrol];
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'motivo_excepcion_remito') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [motivo_excepcion_remito] [varchar](255) NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_remito' AND object_id = OBJECT_ID('dbo.mantenimientos_equipos'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_mantenimientos_remito] ON [dbo].[mantenimientos_equipos] ([numero_remito_externo]);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_acta' AND object_id = OBJECT_ID('dbo.mantenimientos_equipos'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_mantenimientos_acta] ON [dbo].[mantenimientos_equipos] ([numero_acta_papel]);
END
GO
