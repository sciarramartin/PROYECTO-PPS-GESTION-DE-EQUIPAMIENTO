# Preguntas para Alejandra (entrega y feedback)

Lista de lo que hay que confirmar con la usuaria antes de dar por cerrado el módulo de mantenimiento.
Cada pregunta indica qué hace hoy el sistema, para que pueda responder sobre algo concreto.

## 1. Planilla para Regulación Sanitaria (Ministerio de Salud)

**Qué hace hoy:** el botón "Exportar planilla" descarga un PDF o Excel con estas columnas: Servicio, Equipo, Marca, Modelo, N° de serie, Tipo de mantenimiento, Último service, Condición (propio o de tercero), CUIT del propietario, Habilitado y Observaciones. Si el equipo está en el taller, las observaciones dicen en qué taller está y su contacto. Las columnas salen del backlog del proyecto (US-15); no tenemos una copia del formulario oficial vigente para compararlas.

1. ¿Nos puede pasar una copia del formulario o la planilla oficial que le piden hoy (y, si existe, el instructivo)? Es la única forma de confirmar que las columnas son las correctas.
2. Cuando hay un relevamiento o una inspección, ¿qué datos de cada equipo les piden exactamente? ¿Hay datos que hoy el sistema no guarda (por ejemplo número de habilitación, fecha de habilitación, vencimiento o responsable)?
3. ¿Les piden todos los equipos de la clínica o solo los de ciertos servicios (por ejemplo los de cuidados críticos)? ¿Y por sede?
4. ¿Qué pasa con los equipos que están en el taller el día de la inspección: van en la planilla, con qué observación y con qué comprobante? Antes se pedía el número de remito; hoy ese dato no se carga.
5. ¿Los equipos de terceros (comodato) van en la misma planilla? ¿Hace falta el CUIT del dueño en todos?
6. ¿Con qué frecuencia la presentan (por inspección, por año, por pedido)? ¿La necesita en PDF, en Excel o en los dos?
7. ¿Hay que firmarla o sellarla? ¿Va algún encabezado o pie con datos de la clínica?

## 2. Habilitación ministerial en el tablero

**Qué hacía:** una tarjeta del tablero contaba los equipos "habilitados por el Ministerio" y los "en trámite o fuera de planilla", con un botón para ver el detalle por servicio. Se retiró del tablero hasta que ella decida. El dato sigue en la ficha de cada equipo y en el filtro "Habilitación" del inventario.

1. ¿Quiere ver ese resumen en el tablero? ¿Para qué lo usaría (controlar qué falta habilitar, preparar una inspección, otro)?
2. ¿Qué significa "en trámite" para ellos? ¿Quién actualiza ese estado y cuándo se pasa a "habilitado"?
3. ¿Prefiere verlo en el tablero o dentro de la exportación de la planilla?

## 3. Pantalla "Calidad de datos" (¿se incluye en el sistema?)

**Qué hacía:** era una pestaña de Administración que revisaba el inventario y marcaba los equipos con datos dudosos, para corregirlos antes de usar el sistema en serio: series que no identifican al equipo (por ejemplo "S/N", "ilegible" o "0000"), equipos sin servicio base clínico, equipos fuera de la planilla ministerial y códigos de etiqueta de prueba. Cada caso se podía marcar como "regularizado" con una observación. **Se retiró de la pantalla** hasta que ella decida; el cálculo sigue disponible en el servidor y se puede volver a mostrar.

1. ¿Quiere que el sistema incluya una pantalla así? ¿Le sirve para revisar el inventario o prefiere hacerlo por otro medio (por ejemplo, la planilla del Ministerio)?
2. Si se incluye, ¿quién la usaría y con qué frecuencia (una vez al cargar los datos, o de forma permanente)?
3. ¿Qué controles le interesan? Por ejemplo: series repetidas o ilegibles, equipos sin servicio, equipos fuera de la planilla, equipos sin fecha de último service. ¿Hay otros?
4. Para un equipo sin número de serie legible, ¿cómo lo identifican hoy? ¿Aceptan un código interno?
5. ¿Los equipos "en trámite" de habilitación deben aparecer como pendientes o es una situación normal?

## 4. Taller y mantenimiento

1. **Observación de la falla:** ¿les alcanza con una observación libre o necesitan más datos (urgencia, tipo de falla)?
2. **Tipo de mantenimiento (preventivo o correctivo):** ¿hace falta distinguirlo? ¿Qué más necesitan registrar de un service?
3. **Service preventivo:** ¿cada cuántos días quieren el aviso del próximo service? ¿Es igual para todos los equipos o depende del tipo? Hoy está apagado hasta que se configure.
4. **Datos del taller:** hoy se pide nombre y contacto. ¿Hace falta distinguir taller interno y externo? ¿Remito y folio del libro de actas (en papel y digital)? ¿Con qué formato?
5. **Proveedores:** ¿tienen una lista fija de proveedores de service o alcanza con escribir el nombre?
6. **Reincidencia:** hoy un equipo se marca "reincidente" desde 3 ingresos al taller en 12 meses. ¿Es un buen número para ellos?
7. **Plazos del taller:** el semáforo marca verde antes de 7 días, ámbar entre 7 y 14 y rojo desde 15. ¿Son los plazos correctos? ¿Cada cuánto quieren el recordatorio de reclamo (hoy cada 7 días)?
8. **Dónde queda el equipo:** al reportar una falla se pide a dónde se traslada hasta la entrega al taller, y al recibirlo se pide dónde queda. ¿Es como lo hacen? ¿Cuáles son los lugares habituales?
9. **Recepción del taller:** el sistema pide la serie de la placa del fabricante para confirmar que vuelve el mismo equipo. La etiqueta QR de la clínica identifica al equipo, pero no reemplaza a la serie. ¿Aceptan que la etiqueta alcance como confirmación, o quieren seguir exigiendo la serie de la placa?
10. **Serie ilegible:** hoy solo la administración puede aceptar un equipo con la serie ilegible. ¿Es correcto?

## 5. Guardias, turnos y permisos

1. ¿Existen turnos o guardias que quieran ver reflejados (día, noche, fin de semana)? ¿Quién los define y para qué se usarían?
2. ¿Quiénes registran los movimientos de noche y de fin de semana, y qué rol tienen?
3. ¿Los permisos por rol (administración, supervisor general, supervisor de área, técnico) son los correctos? ¿Hace falta dar permisos distintos a personas del mismo rol?
4. Retención en sala: se avisa a las 48 horas y se marca crítica a las 72. ¿Son los tiempos correctos?
5. Protocolo LT8: el tiempo de contacto de 15 minutos ya fue confirmado.

## 6. Datos de las planillas de Excel

Salen de comparar las planillas de Alejandra y el formulario oficial del Ministerio con el sistema. Las preguntas completas (sobre mantenimiento Interno o Externo, fecha del último mantenimiento, declaración jurada, equipos que no se encuentran y capacidad de los servicios) están en [plan-datos-planillas-excel.md](plan-datos-planillas-excel.md), sección 9.
