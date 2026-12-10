-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 05_roles_turnos.sql  (MNT-03 / #29)
-- Turno habitual de cada operador. Idempotente.
-- El turno de cada movimiento NO se guarda: se calcula en el servidor a partir
-- de la fecha (DIURNO L-V 07:00-18:59, NOCTURNO, FIN_DE_SEMANA).
-- ==============================================================================

USE [selfcontrol];
GO

IF COL_LENGTH('dbo.usuarios', 'turno_asignado') IS NULL
BEGIN
    ALTER TABLE [dbo].[usuarios] ADD [turno_asignado] [varchar](15) NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_usuarios_turno_asignado')
BEGIN
    ALTER TABLE [dbo].[usuarios] WITH CHECK ADD CONSTRAINT [CK_usuarios_turno_asignado]
        CHECK ([turno_asignado] IS NULL OR [turno_asignado] IN ('DIURNO', 'NOCTURNO', 'FIN_DE_SEMANA', 'ROTATIVO'));
END
GO
