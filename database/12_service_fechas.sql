-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 12_service_fechas.sql  (MNT-11 / #37)
-- Tipo de mantenimiento (PREVENTIVO / CORRECTIVO) en las órdenes y fechas de
-- último y próximo service por equipo, con frecuencia opcional. El próximo
-- service se calcula en el servicio al cerrar la orden. Idempotente.
-- ==============================================================================

USE [selfcontrol];
GO

-- Órdenes: tipo de mantenimiento (CORRECTIVO desde una falla)
IF COL_LENGTH('dbo.mantenimientos_equipos', 'tipo_mantenimiento') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [tipo_mantenimiento] [varchar](12) NOT NULL
        CONSTRAINT [DF_mantenimientos_tipo_mant] DEFAULT ('CORRECTIVO');
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_mantenimientos_tipo_mant')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [CK_mantenimientos_tipo_mant]
        CHECK ([tipo_mantenimiento] IN ('PREVENTIVO', 'CORRECTIVO'));
GO

-- Equipos: último y próximo service
IF COL_LENGTH('dbo.equipos_biomedicos', 'ultimo_service_fecha') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [ultimo_service_fecha] [date] NULL;
GO
IF COL_LENGTH('dbo.equipos_biomedicos', 'proximo_service_fecha') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [proximo_service_fecha] [date] NULL;
GO
IF COL_LENGTH('dbo.equipos_biomedicos', 'tipo_ultimo_mantenimiento') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [tipo_ultimo_mantenimiento] [varchar](12) NULL;
GO
IF COL_LENGTH('dbo.equipos_biomedicos', 'frecuencia_service_dias') IS NULL
    ALTER TABLE [dbo].[equipos_biomedicos] ADD [frecuencia_service_dias] [int] NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_equipos_tipo_ultimo_mant')
    ALTER TABLE [dbo].[equipos_biomedicos] WITH CHECK ADD CONSTRAINT [CK_equipos_tipo_ultimo_mant]
        CHECK ([tipo_ultimo_mantenimiento] IS NULL OR [tipo_ultimo_mantenimiento] IN ('PREVENTIVO', 'CORRECTIVO'));
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_equipos_frecuencia_service')
    ALTER TABLE [dbo].[equipos_biomedicos] WITH CHECK ADD CONSTRAINT [CK_equipos_frecuencia_service]
        CHECK ([frecuencia_service_dias] IS NULL OR [frecuencia_service_dias] > 0);
GO

-- Avisos de service próximo
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_equipos_proximo_service' AND object_id = OBJECT_ID('dbo.equipos_biomedicos'))
    CREATE NONCLUSTERED INDEX [IX_equipos_proximo_service] ON [dbo].[equipos_biomedicos] ([proximo_service_fecha]);
GO
