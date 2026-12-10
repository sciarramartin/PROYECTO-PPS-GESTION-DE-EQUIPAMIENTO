-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 04_configuracion_sistema.sql  (MNT-22 / MNT-27, #48 y #53)
-- Parámetros editables del sistema. Idempotente: se puede ejecutar varias veces.
-- ==============================================================================

USE [selfcontrol];
GO

IF OBJECT_ID(N'dbo.configuracion_sistema', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[configuracion_sistema](
        [clave] [varchar](50) NOT NULL,
        [valor] [varchar](200) NOT NULL,
        [tipo] [varchar](10) NOT NULL CONSTRAINT [DF_configuracion_sistema_tipo] DEFAULT ('TEXTO'),
        [descripcion] [varchar](300) NULL,
        [publico] [bit] NOT NULL CONSTRAINT [DF_configuracion_sistema_publico] DEFAULT (0),
        [actualizado_por] [numeric](18, 0) NULL,
        [actualizado_el] [datetime] NULL CONSTRAINT [DF_configuracion_sistema_actualizado] DEFAULT (GETDATE()),
        CONSTRAINT [PK_configuracion_sistema] PRIMARY KEY CLUSTERED ([clave] ASC),
        CONSTRAINT [CK_configuracion_sistema_tipo] CHECK ([tipo] IN ('TEXTO', 'ENTERO'))
    );
END
GO

IF COL_LENGTH('dbo.configuracion_sistema', 'actualizado_por') IS NULL
    ALTER TABLE [dbo].[configuracion_sistema] ADD [actualizado_por] [numeric](18, 0) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_configuracion_sistema_usuario')
    ALTER TABLE [dbo].[configuracion_sistema] WITH CHECK ADD CONSTRAINT [FK_configuracion_sistema_usuario]
        FOREIGN KEY ([actualizado_por]) REFERENCES [dbo].[usuarios] ([id_usuarios]);
GO

-- Valores por defecto (no pisa valores ya modificados)
MERGE [dbo].[configuracion_sistema] AS destino
USING (VALUES
    ('LT8_MINUTOS', '15', 'ENTERO', 'Tiempo de contacto del producto LT8 en el reingreso de traslados (minutos).'),
    ('TALLER_RECORDATORIO_DIAS', '7', 'ENTERO', 'Cada cuántos días se recuerda reclamar un equipo que sigue en el taller.'),
    ('TALLER_LIMITE_DIAS', '15', 'ENTERO', 'Días en taller a partir de los cuales la orden se marca como demorada.'),
    ('RETENCION_AVISO_HORAS', '48', 'ENTERO', 'Horas de un equipo en sala a partir de las cuales se avisa la retención.'),
    ('RETENCION_CRITICA_HORAS', '72', 'ENTERO', 'Horas de un equipo en sala a partir de las cuales la retención es crítica.'),
    ('SERVICE_AVISO_DIAS', '30', 'ENTERO', 'Días de anticipación para avisar el próximo service programado.'),
    ('TURNO_DIURNO_DESDE', '07:00', 'TEXTO', 'Hora de inicio del turno diurno (lunes a viernes, formato HH:MM).'),
    ('TURNO_DIURNO_HASTA', '19:00', 'TEXTO', 'Hora de fin del turno diurno, sin incluir (formato HH:MM).')
) AS origen ([clave], [valor], [tipo], [descripcion])
ON destino.[clave] = origen.[clave]
WHEN NOT MATCHED THEN
    INSERT ([clave], [valor], [tipo], [descripcion], [publico])
    VALUES (origen.[clave], origen.[valor], origen.[tipo], origen.[descripcion], 1);
GO
