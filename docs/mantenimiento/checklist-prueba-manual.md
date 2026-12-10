# Checklist de prueba manual — Circuito de taller (MNT-15 / #41)

Prueba en un celular Android con la aplicación instalada como PWA, sobre el ambiente de prueba (nunca sobre datos reales de pacientes). La suite automática cubre el mismo circuito en `backend/tests/circuitoTaller.integration.test.ts`; este checklist verifica lo que solo se ve en el dispositivo: cámara, tamaño de botones, avisos y textos.

**Estado:** pendiente de ejecución. Completar las columnas "Resultado" y "Observaciones", y firmar al final.

| Dato | Valor |
| :--- | :--- |
| Fecha | |
| Dispositivo y versión de Android | |
| Navegador (Chrome) y versión | |
| Versión de la aplicación (commit) | |
| Usuarios usados | Supervisor General · Técnico · Administración |
| Ejecutó | |

## 1. Preparación

| # | Paso | Resultado esperado | Resultado (OK / Falla) | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 1.1 | Abrir la PWA instalada desde el ícono | Abre a pantalla completa, sin barra del navegador | | |
| 1.2 | Iniciar sesión como Supervisor General | Se ve el nombre y el rol arriba | | |
| 1.3 | Revisar la barra inferior | Aparecen Tablero, Inventario, Traslados, Taller y Sectores; ningún texto cortado | | |

## 2. Reporte de falla

| # | Paso | Resultado esperado | Resultado | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 2.1 | Escanear el QR de un equipo en uso con la cámara | Muestra el equipo y el botón "Falla" | | |
| 2.2 | Elegir "No alarma de presión" y confirmar | Toast "Equipo bloqueado por falla"; el equipo pasa a En Taller | | |
| 2.3 | Volver al Tablero | El contador "con falla crítica" aumentó en 1 | | |
| 2.4 | Intentar prestar el mismo equipo | No aparece "Asignar" o el sistema lo rechaza | | |

## 3. Derivación al taller

| # | Paso | Resultado esperado | Resultado | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 3.1 | Tocar "Derivar" en el equipo | Se abre la derivación con historial de services anteriores | | |
| 3.2 | Elegir externo, cargar proveedor, folio y un remito mal escrito (ej. 12-34) | Pide corregirlo o indicar el motivo de excepción | | |
| 3.3 | Corregir el remito (0001-00000001) y confirmar | Orden ABIERTA; el equipo aparece en la pantalla Taller en verde | | |

## 4. Pantalla Taller y reclamos

| # | Paso | Resultado esperado | Resultado | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 4.1 | Abrir la pestaña Taller | Tarjetas legibles, ordenadas por antigüedad, con semáforo y días | | |
| 4.2 | Filtrar por "Service externo" y por color | La lista se ajusta y los contadores cambian | | |
| 4.3 | Tocar "Reclamar", escribir una nota y guardar | Toast "Reclamo registrado"; la tarjeta muestra la fecha y la nota | | |

## 5. Recepción desde el taller

| # | Paso | Resultado esperado | Resultado | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 5.1 | Iniciar sesión como Técnico y tocar "Recibir" | El campo de serie está vacío (no se autocompleta) | | |
| 5.2 | Ingresar una serie distinta | Alerta roja a pantalla completa con serie esperada e ingresada; no se cierra la orden | | |
| 5.3 | Abrir la campana como Administración | Aparece la alerta "Serie inconsistente en reingreso" | | |
| 5.4 | Ingresar la serie correcta, Reparado | El equipo vuelve Disponible a su servicio, sin pedir LT8 | | |
| 5.5 | Abrir el historial del equipo desde el Inventario | Se ve préstamo, devolución por falla, falla, entrega, reclamo y recepción en orden | | |

## 6. Irreparable y baja

| # | Paso | Resultado esperado | Resultado | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 6.1 | Repetir 2 y 3 con otro equipo (taller interno) y recibirlo como Irreparable | Queda fuera de servicio (En Taller) | | |
| 6.2 | Como Administración, dar la baja patrimonial con motivo | Pasa a De Baja y deja de contar en el stock | | |

## 7. Textos y ayuda

| # | Paso | Resultado esperado | Resultado | Observaciones |
| :-: | :--- | :--- | :-: | :--- |
| 7.1 | Abrir el Manual (?) y buscar "taller" | Aparecen las preguntas de la categoría Taller | | |
| 7.2 | Revisar los textos del reingreso | El LT8 figura con el tiempo configurado (15 minutos por defecto) | | |
| 7.3 | Recorrer el tour guiado | Menciona el módulo Taller y las alertas reales | | |

## Firma

| Rol | Nombre | Firma | Fecha |
| :--- | :--- | :--- | :--- |
| Responsable de equipamiento | | | |
| Supervisor de guardia | | | |
