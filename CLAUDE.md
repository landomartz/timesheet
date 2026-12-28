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
- `cloud.js`, `config.js`: cuentas y conexiones, apagadas mientras `config.js` esté vacío.
- `setup/`: base de datos, envío por Gmail y **lista de pendientes** (`setup/README.md`).

## Reglas decididas
- La semana va de jueves a miércoles.
- Overtime solo después de 40 horas TRABAJADAS por semana, no por día. El sábado se llena al último.
- Holiday: 8 horas pagadas que no cuentan para las 40. Se guarda como un trabajo llamado "Holiday".
- Gross paga overtime a 1.5.
- En la oficina se suman las hojas de todos los foremen antes de calcular overtime.
- Se aceptan decimales con punto o coma (9.5, 9,5, 8.25).
- Al escribir horas no se debe redibujar la página: solo `updateCalc()`. Redibujar cierra el teclado y hace brincar la pantalla.
- PDF, correos y archivos de payroll siempre en inglés, aunque la app esté en español.
- Sin agente de IA dentro de la app: se quitó a pedido del dueño.
- Las horas viven en cada teléfono (`localStorage`: `csp_v2`, `csp_memory`). No cambiar esas claves sin migrar los datos.

## Al publicar
Subir juntos `app-version` y todos los `?v=` en `index.html` y `office.html`; así las apps abiertas se actualizan solas.
Todo texto nuevo en pantalla pasa por `t()` y lleva su traducción en `lang.js`.
