-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 10_historial_reincidencia.sql  (MNT-09 / #35)
-- Historial por equipo: el servicio une traslados, órdenes y auditoría con
-- consultas simples. Este script agrega el umbral de reincidencia (ingresos a
-- taller en los últimos 12 meses) y los índices de lectura por equipo.
-- Idempotente: no pisa un valor ya modificado desde el Backoffice.
-- ==============================================================================

USE [selfcontrol];
GO

MERGE [dbo].[configuracion_sistema] AS destino
USING (VALUES
    ('TALLER_REINCIDENCIA_INGRESOS', '3', 'ENTERO', 'Ingresos a taller en los últimos 12 meses a partir de los cuales el equipo se marca reincidente.')
) AS origen ([clave], [valor], [tipo], [descripcion])
ON destino.[clave] = origen.[clave]
WHEN NOT MATCHED THEN
    INSERT ([clave], [valor], [tipo], [descripcion], [publico])
    VALUES (origen.[clave], origen.[valor], origen.[tipo], origen.[descripcion], 1);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_movimientos_equipo' AND object_id = OBJECT_ID('dbo.movimientos_equipos'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_movimientos_equipo] ON [dbo].[movimientos_equipos] ([id_equipo], [id_movimiento]);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_equipo_reporte' AND object_id = OBJECT_ID('dbo.mantenimientos_equipos'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_mantenimientos_equipo_reporte] ON [dbo].[mantenimientos_equipos] ([id_equipo], [fecha_reporte]);
END
GO
