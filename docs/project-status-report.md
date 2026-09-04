# Evon — informe de estado

**Estado: ciclo de facturación local avanzado para Tuya; pendiente de validación operativa.** Evon calcula el consumo eléctrico de los cargadores de las cocheras y lo prepara como un cargo para incorporar a las expensas.

## Qué está implementado

- **Lectura desde Tuya:** el conector autentica contra el cloud, obtiene la escala del dispositivo y lee el contador acumulado `total_forward_energy`.
- **Cálculo auditable:** se guardan muestras y respuestas crudas; el sistema deriva consumo diario y mensual, y rechaza días faltantes o contadores que retroceden.
- **Facturación:** aplica la tarifa vigente en cada día, agrupa por unidad y conserva el detalle de cálculo. El importe final se redondea a dos decimales.
- **Cierre mensual:** el cron toma un edificio por ejecución, genera líneas de facturación y deja el período en revisión. Ante una falla, queda marcado para reintento.
- **Entregables:** genera CSV genérico y PDF por unidad, los registra en R2 y envía el CSV por email mediante Resend.
- **Panel:** permite administrar edificios, unidades, dispositivos y tarifas; incluye vistas de consumo, períodos y archivos.
- **Tuya único:** todos los medidores usan un único juego de credenciales de proyecto, configurado con variables de entorno del servidor; la base solo guarda el Device ID globalmente único.

La lógica se validó localmente con **51 pruebas en 16 archivos**, TypeScript y el build de producción.

## Límites actuales

- Falta validar Tuya con una cuenta, dispositivos y una secuencia real de muestras diarias del piloto.
- La configuración de Neon, Tuya, R2, Resend y secretos de cron debe verificarse de punta a punta.
- El acceso todavía no valida credenciales ni aplica aislamiento real por administrador.
- La tarifa actual solo contempla precio por kWh; faltan reglas como IVA y recargos.

## Hoja de ruta

| Fase | Resultado | Entregable |
| --- | --- | --- |
| **1. Validación Tuya** | Datos reales confiables | Dispositivos y credenciales del piloto configurados, con muestras diarias continuas y contador confirmado. |
| **2. Cierre piloto** | Primer archivo real | Tarifa cargada; cierre con Tuya, CSV/PDF, R2 y email verificados. |
| **3. Acceso por administrador** | Panel seguro | Login funcional y todos los datos limitados al administrador autenticado. |
| **4. Operación productiva** | Ciclo repetible | Monitoreo, alertas y primer cierre supervisado y trasladado a las expensas por el administrador. |

**Producto completo:** un administrador autenticado configura sus edificios; Evon toma las muestras de sus medidores Tuya, calcula un cargo reconstruible por unidad y muestra los importes por unidad en el panel y los entrega en un archivo para que el administrador los cargue a mano en las expensas.
