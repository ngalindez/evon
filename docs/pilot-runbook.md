# Evon — guía de la prueba piloto

Qué revisar antes, durante y después del primer mes real con un edificio. Cada paso dice quién lo
hace y cómo se comprueba. El comando que resume casi todo es:

```bash
pnpm pilot:check            # ✓ ok · ! advertencia · ✗ bloquea el piloto
```

Corrélo con el `.env` apuntando a los servicios de **producción** (es de solo lectura, salvo un
archivo de prueba que escribe y borra en R2). Agregá `--send-test` para recibir un email de
prueba y `--device <idTuya>` para leer un disyuntor que todavía no está cargado en el panel.

## 1. Decisiones con el administrador del piloto

| Tema | Qué hace hoy Evon | Qué confirmar |
| --- | --- | --- |
| Tarifa | La G1 de ENRE de la distribuidora del edificio (EDENOR o EDESUR). | Que G1 es la categoría correcta. |
| Importe | Solo el cargo variable por kWh, sin IVA, cargo fijo, recargos ni margen. | Que ese es el número que va a las expensas. |
| CSV | `unidad,monto,kwh,fecha_inicio,fecha_fin`, con punto decimal. | Que su sistema de expensas lo puede cargar. |
| Días sin lectura | Se cobran: el consumo aparece en la lectura siguiente y el cargo lo avisa. | Que está de acuerdo. |
| Sin lectura de cierre | Ese medidor queda fuera del mes (la unidad puede quedar en $ 0). | Qué hacer en ese caso. |

## 2. Servicios (equipo de Evon, en Vercel)

- [ ] **Variables de producción** en Vercel. `pilot:check` marca las que faltan:
  - `CRON_SECRET`
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET`
  - `RESEND_API_KEY` y `EMAIL_FROM`
  - `OPS_ALERT_EMAIL`
- [ ] **Dominio de `EMAIL_FROM` verificado en Resend.** Probalo con `pnpm pilot:check --send-test`.
- [ ] **Plan de Vercel** que permita funciones de 300 segundos. El cierre usa `maxDuration = 300`.
- [ ] **IoT Core de Tuya** vigente durante todo el mes. Se ve en iot.tuya.com → Cloud → Purchase. Si vence, no hay lecturas.
- [ ] **Neon:** conocer cuántos días de historial guarda el branch `production` para restaurar.

## 3. Disyuntores (instalación)

- [ ] **Señal de Wi-Fi** probada en cada cochera antes de instalar. El subsuelo es el riesgo principal.
- [ ] **Instalados y leyendo antes del día 1.** Uno instalado a mitad de mes empieza a cobrar desde su primera lectura.
- [ ] **Online en Tuya** (Cloud → Devices).
- [ ] **`pilot:check` muestra cada uno online, con contador y escala.**

## 4. Datos (equipo de Evon y administrador)

1. **Alta del administrador:**
   ```bash
   pnpm admin:create --email admin@ejemplo.com --name "Nombre Apellido"
   ```
2. **Habilitar sus disyuntores**, con el ID que figura en Tuya:
   ```bash
   pnpm admin:register-device --email admin@ejemplo.com --device <id1> --device <id2>
   ```
3. **En el panel:**
   - crear el edificio con su distribuidora,
   - crear **todas** las unidades (un edificio sin unidades hace fallar el cierre),
   - completar la **referencia en expensas** de cada una, tal como la usa el administrador,
   - asignar cada medidor a su unidad.
4. **Correr `pnpm pilot:check`** y resolver cada ✗.

Los scripts muestran a qué base se conectan antes de escribir. Revisalo.

## 5. Ensayo previo (1 o 2 semanas antes del mes real)

- **Dejar correr las lecturas diarias.** `pilot:check` lista los días sin lectura de las últimas dos semanas, y la meta es que no haya ninguno.
- **Anotar a mano el contador** de cada disyuntor (app SmartLife) el día 1 y el último día del mes real, para compararlo con Evon.

## 6. Durante el mes

Las alertas llegan a `OPS_ALERT_EMAIL`, una por tarea y por día:

| Alerta | Qué hacer |
| --- | --- |
| Lecturas diarias: sin respuesta o desconectados | Revisar luz y Wi-Fi del disyuntor. Un día suelto se cobra igual; el problema es el día 1. |
| Tarifas de ENRE | Ver si ENRE publicó y si cambió su sitio. Se reintenta solo al día siguiente. |

En el panel, la sección Lecturas muestra "Desconectado" o "Sin lectura reciente" en los medidores
que necesitan atención.

## 7. El cierre (día 1 a las 04:00 de Argentina)

1. **Tarifa del mes.** El cierre necesita la tarifa de ENRE del mes que se cobra. Si ENRE no la publicó, el cierre falla y se reintenta solo cada día.
2. **Si falla, llega una alerta con el motivo real.** El administrador solo ve un mensaje genérico. Se puede esperar el reintento automático o usar "Volver a calcular" en el panel: un mes completo fallido queda **para revisar**, con email, igual que el automático.
3. **Verificar:**
   - que llegue el email al administrador con el CSV,
   - al menos una unidad a mano: kWh por precio, comparado con lo anotado,
   - que los avisos "Días sin lectura" o "Lecturas incompletas" sean los esperados.
4. **No hacer cálculos parciales del mismo mes**, para no cobrar dos veces el mismo consumo.
5. **Disparar un cron a mano**, si hace falta:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://TU-DOMINIO/api/cron/monthly-close
   ```

## 8. Después

- El administrador aprueba y carga los importes en las expensas.
- Pedirle su opinión sobre el formato del CSV, los importes y lo que le faltó.
- Cerrar las decisiones del punto 1 y actualizar `CLAUDE.md` / `AGENTS.md`.
