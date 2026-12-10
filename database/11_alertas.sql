-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 11_alertas.sql  (MNT-10 / #36)
-- Alertas operativas calculadas (retención 48/72 h, taller cada 7 días y límite,
-- serie inconsistente) y lecturas por usuario. La clave_unica con índice único
-- evita duplicados; el servicio verifica la existencia antes de insertar.
-- Las fechas las genera el servicio y llegan como parámetro. Idempotente.
-- ==============================================================================

USE [selfcontrol];
GO

IF OBJECT_ID('dbo.alertas', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[alertas](
        [id_alerta] [int] IDENTITY(1,1) NOT NULL,
        [tipo] [varchar](30) NOT NULL,
        [id_equipo] [int] NULL,
        [id_mantenimiento] [int] NULL,
        [id_movimiento] [int] NULL,
        [severidad] [varchar](10) NOT NULL,
        [mensaje] [varchar](500) NOT NULL,
        [clave_unica] [varchar](120) NOT NULL,
        [creada_el] [datetime] NOT NULL,
        [resuelta_el] [datetime] NULL,
        CONSTRAINT [PK_alertas] PRIMARY KEY CLUSTERED ([id_alerta] ASC),
        CONSTRAINT [FK_alertas_equipo] FOREIGN KEY ([id_equipo]) REFERENCES [dbo].[equipos_biomedicos] ([id_equipo]),
        CONSTRAINT [CK_alertas_tipo] CHECK ([tipo] IN (
            'RETENIDO_48H', 'RETENIDO_72H', 'TALLER_RECORDATORIO_7D', 'TALLER_LIMITE', 'SERIE_INCONSISTENTE',
            'SERVICE_PROXIMO', 'PRESTAMO_VENCIDO', 'STOCK_BAJO', 'EQUIPO_DESACTUALIZADO')),
        CONSTRAINT [CK_alertas_severidad] CHECK ([severidad] IN ('INFO', 'AVISO', 'CRITICA'))
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_alertas_clave' AND object_id = OBJECT_ID('dbo.alertas'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX [UX_alertas_clave] ON [dbo].[alertas] ([clave_unica]);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_alertas_abiertas' AND object_id = OBJECT_ID('dbo.alertas'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_alertas_abiertas] ON [dbo].[alertas] ([resuelta_el], [tipo]);
END
GO

IF OBJECT_ID('dbo.alertas_lecturas', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[alertas_lecturas](
        [id_alerta] [int] NOT NULL,
        [id_usuario] [numeric](18, 0) NOT NULL,
        [leida_el] [datetime] NOT NULL,
        CONSTRAINT [PK_alertas_lecturas] PRIMARY KEY CLUSTERED ([id_alerta] ASC, [id_usuario] ASC),
        CONSTRAINT [FK_alertas_lecturas_alerta] FOREIGN KEY ([id_alerta]) REFERENCES [dbo].[alertas] ([id_alerta]),
        CONSTRAINT [FK_alertas_lecturas_usuario] FOREIGN KEY ([id_usuario]) REFERENCES [dbo].[usuarios] ([id_usuarios])
    );
END
GO
