-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 07_reingreso_taller.sql  (MNT-06 / #32)
-- Reingreso desde taller: marca de inconsistencia patrimonial (intento con otra
-- serie) y excepción ADMIN por serie ilegible. Idempotente.
-- ==============================================================================

USE [selfcontrol];
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'inconsistencia_serie') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [inconsistencia_serie] [bit] NOT NULL
        CONSTRAINT [DF_mantenimientos_inconsistencia] DEFAULT 0;
END
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'serie_intento_fallido') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [serie_intento_fallido] [varchar](50) NULL;
END
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'fecha_inconsistencia') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [fecha_inconsistencia] [datetime] NULL;
END
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'motivo_excepcion_serie') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [motivo_excepcion_serie] [varchar](255) NULL;
END
GO
