# Conectar la oficina

1. Crea una cuenta y un proyecto en supabase.com.
2. SQL Editor: pega `schema.sql`, cambia `My Company` por el nombre de la empresa y toca Run.
   Al final salen dos códigos: `foreman` y `office`. Guárdalos.
3. Authentication > Sign In / Providers > Email: apaga "Confirm email" (o configura un servidor de correo propio).
4. Settings > API Keys: copia la URL del proyecto y la llave **publishable** (o `anon`) a `config.js`.
   La llave `secret` / `service_role` nunca va en la app ni en un chat.

La oficina entra en `/office.html` con el código `office`. Los foremen tocan "Submit week" en la app y usan el código `foreman`.

Para pausar a una empresa: Table Editor > companies > `active` = false. Ya no podrá enviar semanas nuevas, pero conserva y puede ver todo lo anterior.
