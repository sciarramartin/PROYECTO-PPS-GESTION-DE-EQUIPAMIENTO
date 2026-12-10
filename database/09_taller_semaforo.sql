-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 09_taller_semaforo.sql  (MNT-08 / #34)
-- Pantalla Taller: nota del reclamo al taller o al proveedor. Los días en taller,
-- el semáforo y los recordatorios cada 7 días se calculan en el servicio con los
-- umbrales TALLER_RECORDATORIO_DIAS y TALLER_LIMITE_DIAS de
-- configuracion_sistema (script 04). Idempotente.
-- ==============================================================================

USE [selfcontrol];
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'nota_reclamo') IS NULL
BEGIN
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [nota_reclamo] [varchar](255) NULL;
END
GO

-- Filtro por servicio dueño del equipo en la pantalla Taller.
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_equipos_deposito_propietario' AND object_id = OBJECT_ID('dbo.equipos_biomedicos'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_equipos_deposito_propietario] ON [dbo].[equipos_biomedicos] ([deposito_propietario_id]);
END
GO
