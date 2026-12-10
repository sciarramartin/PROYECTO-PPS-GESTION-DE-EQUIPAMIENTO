-- ==============================================================================
-- SISTEMA DE GESTIÓN, TRAZABILIDAD Y BIOSEGURIDAD DE EQUIPAMIENTO BIOMÉDICO
-- Motor: Microsoft SQL Server (Transact-SQL)
-- Script: 14_proveedores_service.sql  (MNT-25 / #51)
-- Catálogo de proveedores de service externo, FK desde las órdenes y
-- migración del texto libre (agrupado por nombre normalizado: sin mayúsculas
-- y sin espacios repetidos). Las órdenes conservan proveedor_externo como
-- texto histórico. Idempotente.
-- ==============================================================================

USE [selfcontrol];
GO

IF OBJECT_ID('dbo.proveedores_service', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[proveedores_service](
        [id_proveedor] [int] IDENTITY(1,1) NOT NULL,
        [nombre] [varchar](100) NOT NULL,
        [cuit] [varchar](13) NULL,
        [telefono] [varchar](40) NULL,
        [email] [varchar](120) NULL,
        [contacto] [varchar](100) NULL,
        [activo] [bit] NOT NULL CONSTRAINT [DF_proveedores_activo] DEFAULT 1,
        [creado_el] [datetime] NOT NULL,
        CONSTRAINT [PK_proveedores_service] PRIMARY KEY CLUSTERED ([id_proveedor] ASC),
        CONSTRAINT [UQ_proveedores_nombre] UNIQUE ([nombre])
    );
END
GO

-- Migración del texto libre de las órdenes externas
DECLARE @ahora [datetime] = GETDATE();

;WITH textos AS (
    SELECT DISTINCT
        LTRIM(RTRIM(REPLACE(REPLACE(REPLACE([proveedor_externo], '  ', ' ' + CHAR(7)), CHAR(7) + ' ', ''), CHAR(7), ''))) AS nombre
    FROM [dbo].[mantenimientos_equipos]
    WHERE [tipo_taller] = 'EXTERNO' AND [id_proveedor] IS NULL
      AND [proveedor_externo] IS NOT NULL AND LTRIM(RTRIM([proveedor_externo])) <> ''
), unicos AS (
    SELECT MIN(nombre) AS nombre FROM textos GROUP BY LOWER(nombre)
)
INSERT INTO [dbo].[proveedores_service] ([nombre], [activo], [creado_el])
SELECT u.nombre, 1, @ahora
FROM unicos u
WHERE NOT EXISTS (
    SELECT 1 FROM [dbo].[proveedores_service] p WHERE LOWER(p.[nombre]) = LOWER(u.nombre)
);

UPDATE m
SET m.[id_proveedor] = p.[id_proveedor]
FROM [dbo].[mantenimientos_equipos] m
INNER JOIN [dbo].[proveedores_service] p
    ON LOWER(p.[nombre]) = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(m.[proveedor_externo], '  ', ' ' + CHAR(7)), CHAR(7) + ' ', ''), CHAR(7), ''))))
WHERE m.[tipo_taller] = 'EXTERNO' AND m.[id_proveedor] IS NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_mantenimientos_proveedor')
    ALTER TABLE [dbo].[mantenimientos_equipos] WITH CHECK ADD CONSTRAINT [FK_mantenimientos_proveedor]
        FOREIGN KEY ([id_proveedor]) REFERENCES [dbo].[proveedores_service] ([id_proveedor]);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_mantenimientos_proveedor' AND object_id = OBJECT_ID('dbo.mantenimientos_equipos'))
    CREATE NONCLUSTERED INDEX [IX_mantenimientos_proveedor] ON [dbo].[mantenimientos_equipos] ([id_proveedor]);
GO
