# Evon — informe de estado

**Estado: ciclo de facturación implementado con login y aislamiento por administrador; pendiente de validación con un piloto real.** Evon calcula el consumo eléctrico de los cargadores de las cocheras y lo prepara como un cargo para incorporar a las expensas.

*Base del informe: código en `main` al 5 de noviembre de 2026. No se verificó el estado de los servicios en producción.*

## Qué está implementado

- **Lectura desde Tuya:** el conector autentica contra el cloud, obtiene la escala del dispositivo y lee el contador acumulado `total_forward_energy`. La lectura contra el proyecto `Evon-west` se verificó el 9 de septiembre de 2026.
- **Tarifas:** un cron diario importa de ENRE el cargo variable por kWh desde octubre de 2026, para G1, G2 y G3 de EDENOR y EDESUR.
- **Cálculo auditable:** se guardan muestras y respuestas crudas; el sistema deriva consumo diario y mensual. Una lectura diaria faltante agrupa días y se cobra igual; un dispositivo sin lectura inicial o de cierre, o con un contador que retrocede, queda fuera del cargo y el panel lo marca como consumo sin cobrar.
- **Facturación:** aplica la tarifa EDENOR G1 del mes a todos los edificios, agrupa por unidad y conserva el detalle de cálculo. El importe final se redondea a dos decimales.
- **Cierre mensual:** el cron cierra todos los edificios pendientes, hasta cinco a la vez, y deja cada período en revisión. Ante una falla, el edificio queda marcado para reintento sin frenar a los demás.
- **Entregables:** genera CSV genérico y PDF por unidad, los registra en R2 y envía el CSV por email mediante Resend.
- **Panel:** permite administrar edificios, unidades y dispositivos; consultar tarifas; revisar, aprobar o deshacer períodos; calcular un mes o parte de un mes; y descargar CSV y PDF.
- **Acceso:** login con email y contraseña, sesiones de 30 días, límite de intentos y datos limitados al administrador autenticado.
- **Tuya único:** todos los medidores usan un único juego de credenciales de proyecto, configurado con variables de entorno del servidor; la base solo guarda el Device ID globalmente único.

La lógica se validó con **117 pruebas en 32 archivos**: 104 corren sin base de datos y 13 de integración corren contra Postgres en CI. El último CI de `main` terminó bien el 2 de noviembre de 2026.

## Límites actuales

- Falta validar Tuya con dispositivos y una secuencia real de muestras diarias del piloto.
- La configuración de Neon, Tuya, R2, Resend y secretos de cron debe verificarse de punta a punta.
- La tarifa actual solo contempla el cargo variable por kWh; faltan reglas como IVA, recargos y cargo fijo.
- Administradores, contraseñas y habilitación de dispositivos se cargan directamente en la base. No hay alta ni recuperación de contraseña.
- Los archivos en R2 todavía no se leen: las descargas del panel los regeneran desde las líneas de facturación.

## Decisiones abiertas

- **Tarifa por edificio:** hoy un edificio de EDESUR también se factura con EDENOR G1.
- **Lecturas incompletas:** una lectura diaria faltante agrupa los días vecinos en un intervalo y se cobra con la diferencia del contador. Sin la lectura inicial o de cierre, o con un contador que retrocede, solo ese dispositivo queda sin cobrar, con el aviso en su línea.
- **Estado `exported`:** ningún código lo asigna; hay que definir qué lo activa o eliminarlo.
- **Formato del CSV:** columnas actuales `unidad, monto, kwh, fecha_inicio, fecha_fin`; falta confirmarlas con el piloto.

## Hoja de ruta

| Fase | Resultado | Entregable |
| --- | --- | --- |
| **1. Validación Tuya** | Datos reales confiables | Dispositivos del piloto configurados, con muestras diarias continuas y contador confirmado. |
| **2. Cierre piloto** | Primer archivo real | Decisiones abiertas resueltas; cierre con Tuya, CSV/PDF, R2 y email verificados. |
| **3. Alta de administradores** | Clientes sin tocar la base | Flujo para crear administradores, gestionar contraseñas y habilitar dispositivos. |
| **4. Operación productiva** | Ciclo repetible | Monitoreo, alertas y primer cierre supervisado y trasladado a las expensas por el administrador. |

**Producto completo:** un administrador autenticado configura sus edificios; Evon toma las muestras de sus medidores Tuya, calcula un cargo reconstruible por unidad y muestra los importes por unidad en el panel y los entrega en un archivo para que el administrador los cargue a mano en las expensas.
