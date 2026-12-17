-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 18_ficha_tecnica_equipo.sql
-- Datos de la ficha del equipo que pide el formulario de equipamiento del Ministerio:
-- marca, modelo, denominación oficial, mantenimiento (interno, externo o no requiere) y
-- observaciones. Todos opcionales. Idempotente: se puede ejecutar más de una vez.
-- ==============================================================================

USE [selfcontrol];
GO

IF COL_LENGTH('dbo.equipos_biomedicos', 'marca') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [marca] [nvarchar](80) NULL;
GO

IF COL_LENGTH('dbo.equipos_biomedicos', 'modelo') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [modelo] [nvarchar](80) NULL;
GO

IF COL_LENGTH('dbo.equipos_biomedicos', 'denominacion_oficial') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [denominacion_oficial] [nvarchar](200) NULL;
GO

IF COL_LENGTH('dbo.equipos_biomedicos', 'observaciones') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [observaciones] [nvarchar](1000) NULL;
GO

IF COL_LENGTH('dbo.equipos_biomedicos', 'mantenimiento_tipo') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [mantenimiento_tipo] [nvarchar](20) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_equipos_mantenimiento_tipo')
    ALTER TABLE [dbo].[equipos_biomedicos] WITH CHECK ADD CONSTRAINT [ck_equipos_mantenimiento_tipo]
        CHECK ([mantenimiento_tipo] IS NULL OR [mantenimiento_tipo] IN ('INTERNO', 'EXTERNO', 'NO_REQUIERE'));
GO
