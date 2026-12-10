-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 08_regularizacion_taller.sql  (MNT-07 / #33)
-- El estado "En Taller" solo cambia por el flujo de mantenimiento: todo equipo
-- EN_MANTENIMIENTO sin orden activa recibe una orden ABIERTA de regularización.
-- Se excluyen los equipos cuya última orden cerró como IRREPARABLE (esperan la
-- baja patrimonial). Idempotente: una segunda ejecución no crea órdenes.
-- ==============================================================================

USE [selfcontrol];
GO

DECLARE @ahora [datetime] = GETDATE();
DECLARE @usuario [numeric](18, 0) = (
    SELECT TOP 1 [id_usuarios] FROM [dbo].[usuarios]
    ORDER BY CASE WHEN [rol] = 'ADMIN' THEN 0 ELSE 1 END, [id_usuarios]
);

IF @usuario IS NOT NULL
BEGIN
    INSERT INTO [dbo].[mantenimientos_equipos] (
        [id_equipo], [estado_orden], [criticidad], [falla_declarada], [fecha_reporte],
        [usuario_reporta_id], [ubicacion_origen_id], [fecha_envio], [observaciones]
    )
    SELECT
        e.[id_equipo], 'ABIERTA', 'NORMAL',
        'Regularización: equipo en taller sin orden de mantenimiento registrada',
        @ahora, @usuario, e.[ubicacion_actual_id], @ahora, 'regularización'
    FROM [dbo].[equipos_biomedicos] e
    WHERE e.[estado_operativo] = 'EN_MANTENIMIENTO'
      AND NOT EXISTS (
          SELECT 1 FROM [dbo].[mantenimientos_equipos] m
          WHERE m.[id_equipo] = e.[id_equipo]
            AND m.[estado_orden] IN ('REPORTADA', 'ABIERTA', 'EN_REPARACION'))
      AND NOT EXISTS (
          SELECT 1 FROM [dbo].[mantenimientos_equipos] u
          WHERE u.[id_equipo] = e.[id_equipo]
            AND u.[resultado] = 'IRREPARABLE'
            AND u.[id_mantenimiento] = (
                SELECT MAX(x.[id_mantenimiento]) FROM [dbo].[mantenimientos_equipos] x
                WHERE x.[id_equipo] = e.[id_equipo]));

    PRINT CONCAT('MNT-07: órdenes de regularización creadas: ', @@ROWCOUNT);
END
GO
