-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 17_estado_pendiente_taller.sql
-- Nuevo estado operativo PENDIENTE_TALLER ("Esperando taller"): el equipo tiene la falla
-- reportada, está bloqueado y ubicado en algún lugar, y todavía no se entregó al taller.
-- Antes figuraba como EN_MANTENIMIENTO ("En Taller"), que ahora significa solo "ya está en el taller".
-- Idempotente: se puede ejecutar más de una vez.
-- ==============================================================================

USE [selfcontrol];
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_equipos_estado')
    ALTER TABLE [dbo].[equipos_biomedicos] DROP CONSTRAINT [CK_equipos_estado];
GO

ALTER TABLE [dbo].[equipos_biomedicos] WITH CHECK ADD CONSTRAINT [CK_equipos_estado]
    CHECK ([estado_operativo] IN ('DISPONIBLE', 'EN_USO', 'PENDIENTE_TALLER', 'EN_MANTENIMIENTO', 'DE_BAJA'));
GO

-- Equipos con una orden reportada (todavía sin entregar al taller): pasan a "Esperando taller"
UPDATE e
SET e.[estado_operativo] = 'PENDIENTE_TALLER'
FROM [dbo].[equipos_biomedicos] e
WHERE e.[estado_operativo] = 'EN_MANTENIMIENTO'
  AND EXISTS (SELECT 1 FROM [dbo].[mantenimientos_equipos] m
              WHERE m.[id_equipo] = e.[id_equipo] AND m.[estado_orden] = 'REPORTADA');
GO
