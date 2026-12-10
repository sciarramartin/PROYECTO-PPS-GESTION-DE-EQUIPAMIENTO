-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 13_calidad_datos.sql  (MNT-14 / #40)
-- Calidad de datos: la detección (serie ficticia, sin servicio base, sin
-- habilitación, código atípico) se calcula en el servicio; esta tabla guarda
-- la observación y la marca "regularizado" de cada caso. Idempotente.
-- ==============================================================================

USE [selfcontrol];
GO

IF OBJECT_ID('dbo.calidad_datos_revisiones', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[calidad_datos_revisiones](
        [id_equipo] [int] NOT NULL,
        [tipo] [varchar](20) NOT NULL,
        [observacion] [varchar](500) NULL,
        [regularizado] [bit] NOT NULL CONSTRAINT [DF_calidad_regularizado] DEFAULT 0,
        [actualizado_por] [numeric](18, 0) NULL,
        [actualizado_el] [datetime] NOT NULL,
        CONSTRAINT [PK_calidad_datos_revisiones] PRIMARY KEY CLUSTERED ([id_equipo] ASC, [tipo] ASC),
        CONSTRAINT [FK_calidad_equipo] FOREIGN KEY ([id_equipo]) REFERENCES [dbo].[equipos_biomedicos] ([id_equipo]),
        CONSTRAINT [FK_calidad_usuario] FOREIGN KEY ([actualizado_por]) REFERENCES [dbo].[usuarios] ([id_usuarios]),
        CONSTRAINT [CK_calidad_tipo] CHECK ([tipo] IN ('SERIE_FICTICIA', 'SIN_SERVICIO_BASE', 'SIN_HABILITACION', 'CODIGO_ATIPICO'))
    );
END
GO
