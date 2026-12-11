-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 16_ubicacion_espera.sql
-- Guarda en la orden de mantenimiento la ubicación donde espera el equipo hasta que
-- se lo entrega al taller. Antes solo quedaba como ubicación actual del equipo y se
-- perdía al entregarlo; ahora figura en la pantalla Taller y en el historial.
-- Idempotente: se puede ejecutar más de una vez.
-- ==============================================================================

USE [selfcontrol];
GO

IF COL_LENGTH('dbo.mantenimientos_equipos', 'ubicacion_espera_id') IS NULL
    ALTER TABLE [dbo].[mantenimientos_equipos] ADD [ubicacion_espera_id] [int] NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_ubicacion_espera')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_ubicacion_espera]
        FOREIGN KEY ([ubicacion_espera_id]) REFERENCES [dbo].[ubicaciones] ([id_ubicacion]);
GO

-- Órdenes reportadas antes de este script y todavía sin entregar: el equipo espera donde está ahora
-- (solo si ya se movió del lugar donde estaba al reportar la falla).
UPDATE m
SET m.[ubicacion_espera_id] = e.[ubicacion_actual_id]
FROM [dbo].[mantenimientos_equipos] m
INNER JOIN [dbo].[equipos_biomedicos] e ON e.[id_equipo] = m.[id_equipo]
WHERE m.[estado_orden] = 'REPORTADA' AND m.[ubicacion_espera_id] IS NULL
  AND m.[ubicacion_origen_id] IS NOT NULL AND e.[ubicacion_actual_id] <> m.[ubicacion_origen_id];
GO
