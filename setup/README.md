# Conectar la oficina y el reloj

Un solo proyecto de Supabase sirve para los dos.

1. Crea una cuenta y un proyecto en supabase.com.
2. SQL Editor: pega `schema.sql`, cambia `My Company` por el nombre de la empresa y toca Run.
   Al final salen dos códigos: `foreman` y `office`. Guárdalos.
3. Authentication > Sign In / Providers > Email: apaga "Confirm email" (o configura un servidor de correo propio).
4. Settings > API Keys: copia la URL del proyecto y la llave **publishable** (o `anon`) a `config.js`.
   La llave `secret` / `service_role` nunca va en la app ni en un chat.

La oficina entra en `/office.html` con el código `office`. Los foremen tocan "Submit week" en la app y usan el código `foreman`.

Reloj: el foreman abre "Crew clock" en la app y entra con el código `foreman`. Después: hora normal de entrada, guardar el lugar parado en la obra, agregar a su gente y mandarle a cada quien su enlace. Probar en un iPhone de verdad: permiso de ubicación y que "Agregar a inicio" conserve el enlace del trabajador.

Para pausar a una empresa: Table Editor > companies > `active` = false. Ya no podrá enviar semanas nuevas, pero conserva y puede ver todo lo anterior.

# Pendiente: botón "Send to office" por correo

La app ya lo trae, apagado. Falta conectar un Gmail (unos 10 minutos, en computadora):

1. Copia todo `setup/gmail-sender.gs`.
2. En script.google.com, con el Gmail que va a enviar: New project, borra lo que salga y pega el código.
3. Cambia `write-the-email-here` (correo que recibe) y `write-a-code-here` (código para los foremen, 6 caracteres o más). Esos datos se quedan ahí, nunca en GitHub.
4. Guarda, escoge `test`, toca Run y da permiso. Debe llegar el correo "CrewSheet test".
5. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
6. Pon la dirección que termina en `/exec` en `EMAIL_URL` de `config.js`, sube el número de versión en `index.html`, `office.html` y `clock.html`, publica y prueba un envío real.

Para cambiar después el correo o el código: edítalos en el script y luego Deploy > Manage deployments > editar > New version. La dirección `/exec` sigue igual.

# Otros pendientes

- Reloj de la cuadrilla: conectado a Supabase. Falta probarlo en un iPhone y empezar con dos o tres personas.
- Cambios en la base de datos: `schema.sql` ya se corrió. Correrlo otra vez falla; un cambio nuevo va en un archivo aparte.
- Oficina: en espera de que se decida. Cuando se quiera, poner `OFFICE_ON = true` en `config.js`; la base de datos ya está lista.
- Archivo de payroll: confirmar qué programa usa la oficina y qué formato acepta.
- Recordatorios a los foremen y cobro con Stripe: sin empezar.
- Nombre de compañía fijo (`DEFAULT_COMPANY`): cambiarlo si la app se vende a otra compañía.
