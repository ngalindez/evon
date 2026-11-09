# Evon — informe de estado

**Estado: ciclo de facturación implementado con login y aislamiento por administrador; pendiente de validación con un piloto real.** Evon calcula el consumo eléctrico de los cargadores de las cocheras y lo prepara como un cargo para incorporar a las expensas.

*Base del informe: código en `main` al 5 de noviembre de 2026, más los cambios de preparación del piloto de la rama `pilot-readiness` (9 de noviembre). No se verificó el estado de los servicios en producción.*

## Qué está implementado

- **Lectura desde Tuya:** el conector autentica contra el cloud, obtiene la escala del dispositivo y lee el contador acumulado `total_forward_energy`. También lee si el disyuntor está conectado: si está offline, guarda el último contador, lo marca y el panel lo muestra como "Desconectado". La lectura contra el proyecto `Evon-west` se verificó el 9 de septiembre de 2026.
- **Tarifas:** un cron diario importa de ENRE el cargo variable por kWh desde octubre de 2026, para G1, G2 y G3 de EDENOR y EDESUR.
- **Cálculo auditable:** se guardan muestras y respuestas crudas; el sistema deriva consumo diario y mensual. Un día sin lectura no se pierde: su consumo aparece en la lectura siguiente y la línea lo informa como "Días sin lectura". Solo queda fuera del cargo un dispositivo sin lectura de cierre; un contador que retrocede hace fallar el cierre.
- **Facturación:** aplica a cada edificio la tarifa G1 del mes de su distribuidora (EDENOR o EDESUR), agrupa por unidad y conserva el detalle de cálculo. El importe final se redondea a dos decimales.
- **Cierre mensual:** el cron cierra todos los edificios pendientes, hasta cinco a la vez, y deja cada período en revisión. Ante una falla, el edificio queda marcado para reintento sin frenar a los demás. Un medidor que no responde al cerrar ya no frena al edificio: se usa la lectura diaria de esa mañana. Reintentar desde el panel un mes completo fallido también lo deja en revisión.
- **Entregables:** genera CSV genérico y PDF por unidad, los registra en R2 y envía el CSV por email mediante Resend.
- **Panel:** permite administrar edificios, unidades y dispositivos; consultar tarifas; revisar, aprobar o deshacer períodos; calcular un mes o parte de un mes; y descargar CSV y PDF.
- **Acceso:** login con email y contraseña, sesiones de 30 días, límite de intentos y datos limitados al administrador autenticado.
- **Alertas:** el equipo recibe un email (`OPS_ALERT_EMAIL`) cuando falla la importación de tarifas, un cierre o la lectura de un medidor, o cuando un disyuntor está desconectado.
- **Operación:** `pnpm admin:create` y `pnpm admin:register-device` dan de alta administradores y medidores sin SQL; `pnpm pilot:check` revisa servicios, datos, tarifas y disyuntores antes del piloto (ver `docs/pilot-runbook.md`).
- **Tuya único:** todos los medidores usan un único juego de credenciales de proyecto, configurado con variables de entorno del servidor; la base solo guarda el Device ID globalmente único.

La lógica se validó con **132 pruebas en 35 archivos**: 115 corren sin base de datos y 17 de integración corren contra Postgres.

## Límites actuales

- Falta validar Tuya con dispositivos y una secuencia real de muestras diarias del piloto.
- La configuración de Neon, Tuya, R2, Resend y secretos de cron debe verificarse de punta a punta.
- La tarifa actual solo contempla el cargo variable por kWh; faltan reglas como IVA, recargos y cargo fijo.
- Administradores, contraseñas y habilitación de dispositivos se cargan con scripts del equipo. No hay pantalla de alta ni recuperación de contraseña.
- Los archivos en R2 todavía no se leen: las descargas del panel los regeneran desde las líneas de facturación.

## Decisiones abiertas

- **Categoría tarifaria:** cada edificio paga la G1 de su distribuidora; falta confirmar que G1 es la categoría correcta.
- **Lecturas de cierre faltantes:** un medidor sin lectura el día 1 queda fuera del mes y la unidad puede quedar en $0, con el aviso en su línea.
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
