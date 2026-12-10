-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 04_configuracion_sistema.sql  (MNT-22 / MNT-27)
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
        [actualizado_el] [datetime] NULL CONSTRAINT [DF_configuracion_sistema_actualizado] DEFAULT (GETDATE()),
        CONSTRAINT [PK_configuracion_sistema] PRIMARY KEY CLUSTERED ([clave] ASC),
        CONSTRAINT [CK_configuracion_sistema_tipo] CHECK ([tipo] IN ('TEXTO', 'ENTERO'))
    );
END
GO

-- Valores por defecto (no pisa valores ya modificados)
IF NOT EXISTS (SELECT 1 FROM [dbo].[configuracion_sistema] WHERE [clave] = 'LT8_MINUTOS')
BEGIN
    INSERT INTO [dbo].[configuracion_sistema] ([clave], [valor], [tipo], [descripcion], [publico])
    VALUES ('LT8_MINUTOS', '15', 'ENTERO', 'Tiempo de contacto del producto LT8 en el reingreso de traslados (minutos).', 1);
END
GO
