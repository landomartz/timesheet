# CrewSheet Pro

App de horas para cuadrillas de construcción. Página estática en GitHub Pages: lo que llega a `main` se publica solo.
App: https://landomartz.github.io/timesheet/ · Oficina (demo): `/office.html`

Este repositorio es público: aquí no van nombres de personas, correos, precios, códigos ni contraseñas.

## Cómo trabajar con el dueño
- Habla español y casi siempre está en el iPhone. Respuestas cortas, sin términos técnicos.
- No usa GitHub ni la terminal: los cambios se hacen y se publican desde el chat, con su visto bueno.
- Probar antes de publicar en tamaño iPhone y computadora, en inglés y español.

## Archivos
- `index.html`: app del foreman. `office.html` + `office.js`: página de la oficina.
- `core.js`: cálculo de horas y PDF, compartido por las dos. `lang.js`: textos en español. `app.css`: diseño.
- `receipts.js`: fotos de recibos por semana, guardadas en el teléfono (IndexedDB `crewsheet`); salen al final del PDF.
- `clock.html` + `clock.js`: reloj de entrada y salida. Con enlace personal (`#token`) es la pantalla del trabajador; sin él, la del foreman. `clock.html?demo` es una prueba con gente inventada.
- `cloud.js`, `config.js`: cuentas y conexiones. El reloj está conectado a Supabase; la oficina sigue apagada (`OFFICE_ON`).
- `setup/`: base de datos, envío por Gmail y **lista de pendientes** (`setup/README.md`).

## Reglas decididas
- La semana va de jueves a miércoles.
- Archivo de payroll (`csv`): un renglón por trabajador, día, obra y tipo de pago, para importarlo en FOUNDATION. Los números de empleado, obra, cost code y pago se escriben una vez y se quedan en el teléfono (`csp_codes`), nunca en este repositorio. Falta que payroll dé los números y pruebe una semana.
- Overtime solo después de 40 horas TRABAJADAS por semana, no por día. El sábado se llena al último.
- Holiday: 8 horas pagadas que no cuentan para las 40. Se guarda como un trabajo llamado "Holiday".
- Gross paga overtime a 1.5.
- En la oficina se suman las hojas de todos los foremen antes de calcular overtime.
- Reloj: el trabajador marca, el foreman revisa y aprueba, y solo lo aprobado pasa a la hoja. La oficina no corrige marcas: eso es del foreman.
- Reloj: llegar antes de la hora de entrada no suma. Hay una hora normal y se puede cambiar por día (colados a las 5 AM). Se paga por medias horas (`payIn`, `payOut`, `PAY_SLACK`): la salida sube desde el minuto 15 (6:14 es 6:00, 6:15 es 6:30; el foreman les dice que esperen al 15 para marcar) y la entrada 7:15 es 7:00, 7:16 es 7:30, así ninguna marca le quita más de 14 minutos. Lo decidió el dueño el 2026-12-29, después de ver cortes de 10 minutos y cuartos de hora; se le avisó que la regla federal habla de hasta 15 minutos y falta que lo confirme la oficina. La app avisa cuando quita minutos. Asistencia cuenta tarde desde 8 minutos. La hora real nunca se cambia.
- Reloj: se quitan 30 minutos de lonche solos, una vez al día, si trabajó más de 5 horas. El foreman toca "No lunch" si no lo tomaron.
- Reloj: "Asistencia" muestra al foreman quién llegó tarde, se fue temprano o no marcó en 4 semanas, con las horas reales. La hora de salida normal solo sirve para eso, no cambia las horas.
- Reloj: al cambiar de trabajo no se marca salida: "Going to another job" y "I arrived". El tiempo sigue, el camino cuenta para el trabajo al que van, y la hoja recibe las horas de cada trabajo. Si lo olvidan, el foreman usa "Two jobs".
- Reloj: si se le olvida a alguien, lo pone el foreman y queda marcado así. Fuera de la obra, la app pregunta dónde está (White Cap, Home Depot, R&W, oficina, otro).
- Reloj: la × borra una marca repetida. No la quita de la base de datos: la deja aprobada en 0 horas, en "Deleted", y se puede recuperar.
- Reloj: la ubicación solo se revisa al marcar y solo se guarda la distancia. No detecta a quien se va al carro a medio turno.
- Se aceptan decimales con punto o coma (9.5, 9,5, 8.25).
- Al escribir horas no se debe redibujar la página: solo `updateCalc()`. Redibujar cierra el teclado y hace brincar la pantalla.
- PDF, correos y archivos de payroll siempre en inglés, aunque la app esté en español.
- Sin agente de IA dentro de la app: se quitó a pedido del dueño.
- Las horas viven en cada teléfono (`localStorage`: `csp_v2`, `csp_memory`). No cambiar esas claves sin migrar los datos.

## Al publicar
Subir juntos `app-version` y todos los `?v=` en `index.html`, `office.html` y `clock.html`; así las apps abiertas se actualizan solas.
Todo texto nuevo en pantalla pasa por `t()` y lleva su traducción en `lang.js`.
