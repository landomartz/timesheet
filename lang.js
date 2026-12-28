// English / Spanish for the screens. Texts are written in English in the code
// and looked up here. PDFs, emails and data files always stay in English,
// because the office and payroll use them.
const LANG = localStorage.getItem('csp_lang') || (/^es/i.test(navigator.language)?'es':'en');
const ES = {
  // Crew app
  '+ Worker':'+ Trabajador','Email':'Correo','Send PDF':'Enviar PDF','Download PDF':'Bajar PDF','Print':'Imprimir',
  'Company':'Compañía','Company name':'Nombre','Job / Project':'Trabajo / Proyecto','Job site':'Lugar de la obra','Foreman':'Foreman','Name':'Nombre','Week ending':'Semana termina',
  'Paid holiday this week':'Día festivo pagado (holiday)',
  "Tap the day. Every worker gets 8 paid hours that don't count toward overtime.":'Toca el día. Cada trabajador recibe 8 horas pagadas que no cuentan para overtime.',
  'Clear hours':'Borrar horas','Clear all':'Borrar todo',
  'No workers yet':'Todavía no hay trabajadores','Add your crew to start filling in hours.':'Agrega a tu gente para empezar a poner horas.',
  '+ Add worker':'+ Agregar trabajador','+ Add job':'+ Agregar trabajo','Worker':'Trabajador',
  'Job name':'Nombre del trabajo','Cost code':'Código de costo','Remove job':'Quitar trabajo','Edit %s':'Editar a %s','Remove %s':'Quitar a %s',
  '1-Foundations':'1 - Cimientos','2-Slab on Grade':'2 - Losa sobre suelo','3-Slab off Grade':'3 - Losa elevada','4-Masonry':'4 - Albañilería',
  'Hours':'Horas','Reg':'Reg','Holiday':'Festivo','OT':'Extra (OT)','Gross':'Bruto',
  'Paid holiday: does not count toward overtime':'Festivo pagado: no cuenta para overtime',
  'Job total %s h:':'Total del trabajo %s h:','%s regular':'%s regulares','%s overtime':'%s extra',
  '1 worker':'1 trabajador','%s workers':'%s trabajadores',
  'Remove %s and their hours?':'¿Quitar a %s y sus horas?',
  'Clear all jobs and hours? Your workers stay on the list.':'¿Borrar todos los trabajos y horas? Tus trabajadores se quedan en la lista.',
  'Hours cleared':'Horas borradas',
  'Remove ALL workers and hours? This cannot be undone.':'¿Borrar TODOS los trabajadores y horas? Esto no se puede deshacer.',
  'Timesheet cleared':'Todo borrado','Add a worker first':'Primero agrega un trabajador',
  'PDF tool did not load. Check your connection and reload the page.':'No cargó la herramienta de PDF. Revisa tu conexión y recarga la página.',
  'PDF downloaded':'PDF descargado','Could not open sharing, so the PDF was downloaded':'No se pudo abrir el menú de compartir, así que se descargó el PDF',
  'Edit worker':'Editar trabajador','Full name':'Nombre completo','Trade / Role':'Oficio / Puesto','Pay rate ($/hr)':'Pago por hora ($)','Pay rate ($/hr, optional)':'Pago por hora ($, opcional)',
  'Cancel':'Cancelar','Save':'Guardar','Add worker':'Agregar trabajador','Added %s':'Se agregó a %s',
  'e.g. Frank Suarez':'ej. Frank Suarez','e.g. Carpenter':'ej. Carpintero','e.g. 28.50':'ej. 28.50',
  'Email timesheet':'Enviar por correo','Office email':'Correo de la oficina','Subject':'Asunto','Continue':'Continuar',
  'Next, choose your mail app. The PDF will be attached. The office email is copied, so just paste it in "To".':'Ahora escoge tu app de correo. El PDF ya va adjunto. El correo de la oficina queda copiado: solo pégalo en "Para".',
  'The PDF will download and your email will open. Attach the PDF before sending.':'Se va a descargar el PDF y se abrirá tu correo. Adjunta el PDF antes de enviar.',
  // Receipts
  'Receipts':'Recibos','Receipt':'Recibo','+ Add receipt':'+ Agregar recibo','Send receipts only':'Enviar solo recibos',
  'Take a photo of each receipt from this week. They go at the end of the PDF.':'Toma foto de cada recibo de esta semana. Salen al final del PDF.',
  '1 receipt':'1 recibo','%s receipts':'%s recibos','See photo':'Ver foto','Store or what it was':'Tienda o qué fue','Amount':'Cantidad',
  'Delete receipt':'Borrar recibo','Delete this receipt?':'¿Borrar este recibo?','Receipt added':'Recibo agregado',
  'That photo could not be read':'No se pudo leer esa foto','Choose the week ending first':'Primero escoge cuándo termina la semana',
  'The phone could not save the photo. Free up space and try again.':'El teléfono no pudo guardar la foto. Libera espacio e intenta otra vez.',
  'The phone could not save this change':'El teléfono no pudo guardar este cambio',
  'Saved from other weeks: %s. Change the week ending to see them.':'Guardados de otras semanas: %s. Cambia la fecha en que termina la semana para verlos.',
  // Send to office by email
  'Send to office':'A la oficina','Send':'Enviar','Sending...':'Enviando...','Keep the app open for a moment.':'Deja la app abierta un momento.',
  '%s, week ending %s. The office will get the PDF by email.':'%s, semana que termina el %s. La oficina recibirá el PDF por correo.',
  'Sent':'Enviado','Done':'Listo','Close':'Cerrar','Try again':'Intentar otra vez','Not sent yet':'Todavía no se envió',
  'The office has the timesheet for %s, week ending %s.':'La oficina ya tiene las horas de %s, semana que termina el %s.',
  'There was no answer. Check your signal.':'No hubo respuesta. Revisa tu señal.','Your hours are still saved here.':'Tus horas siguen guardadas aquí.',
  'That code is not right':'Ese código no es correcto','The email could not be sent':'No se pudo enviar el correo','The PDF could not be read':'No se pudo leer el PDF',
  'The office email is not set up yet':'Falta configurar el correo de la oficina','Too many wrong codes. Try again in an hour':'Demasiados códigos incorrectos. Intenta en una hora',
  // Sending to the office + accounts
  'Send to the office':'Mandar a la oficina','Submit week':'Mandar semana','Sign out':'Cerrar sesión',
  'Signed in as %s, %s.':'Entraste como %s, %s.','Sign in once, then send your hours with one tap.':'Entra una vez y después manda tus horas con un toque.',
  'Week ending must be a Wednesday':'La semana debe terminar en miércoles',
  'Send %s for the week ending %s?':'¿Mandar %s de la semana que termina el %s?',
  'Sent the week ending %s. If you change something, send it again.':'Se mandó la semana que termina el %s. Si cambias algo, mándala otra vez.',
  'Sent to the office':'Mandado a la oficina','Could not send. Your hours are still saved here.':'No se pudo mandar. Tus horas siguen guardadas aquí.',
  'Sign in':'Entrar','Create account':'Crear cuenta','Join your company':'Únete a tu compañía','Join':'Unirme',
  'Your name':'Tu nombre','Company code':'Código de la compañía','Password':'Contraseña',
  'First time? Create an account':'¿Primera vez? Crea una cuenta','I already have an account':'Ya tengo cuenta','Use another account':'Usar otra cuenta',
  'Check your email to confirm the account, then sign in.':'Revisa tu correo para confirmar la cuenta y luego entra.',
  'Invalid login credentials':'El correo o la contraseña no son correctos','User already registered':'Ese correo ya tiene cuenta',
  'Please sign in':'Entra a tu cuenta','That company code is not valid':'Ese código de compañía no es válido',
  'This account already belongs to a company':'Esta cuenta ya pertenece a una compañía','Join your company first':'Primero únete a tu compañía',
  'The company subscription is paused. Your hours are still saved on this phone.':'La suscripción de la compañía está en pausa. Tus horas siguen guardadas en este teléfono.',
  'The timesheet could not be read':'No se pudo leer la hoja',
  'The office already approved this week. Ask them to reopen it.':'La oficina ya aprobó esta semana. Pídeles que la abran otra vez.',
  // Office page
  'Demo. These people and hours are made up. Nothing here is saved.':'Demo. Estas personas y horas son inventadas. Aquí no se guarda nada.',
  'Previous week':'Semana anterior','Next week':'Semana siguiente','Week ending %s':'Semana termina %s','Payroll file':'Archivo de payroll',
  'Foremen':'Foremen','%s sent, %s missing':'%s mandaron, faltan %s','%s, sent %s':'%s, mandado %s',
  'Approved':'Aprobado','Approved by %s':'Aprobado por %s','To review':'Por revisar','Not sent':'No ha mandado','Reopen':'Reabrir','Approve':'Aprobar',
  'Payroll':'Payroll','Hours from all foremen added together, so overtime is right for people who work on two crews.':'Suma las horas de todos los foremen, para que el overtime salga bien si alguien trabaja en dos cuadrillas.',
  'Regular':'Regular','Overtime':'Extra','Total':'Total','On %s sheets: %s':'En %s hojas: %s','More than 24 h on %s. Check it.':'Más de 24 h el %s. Revísalo.',
  'No hours yet for this week':'Todavía no hay horas de esta semana','Hours by job':'Horas por trabajo','Job file':'Archivo de trabajos','Job':'Trabajo',
  'People and codes':'Personas y códigos',
  'New people create an account and type the code. The foreman code lets them send hours. The office code lets them see and approve everything, so share it only with the office. Removing someone changes both codes.':'Las personas nuevas crean una cuenta y escriben el código. El de foreman les deja mandar horas. El de oficina les deja ver y aprobar todo, así que compártelo solo con la oficina. Al quitar a alguien cambian los dos códigos.',
  'Office code':'Código de oficina','Foreman code':'Código de foreman','Office':'Oficina','Remove':'Quitar',
  'Something went wrong. Try again.':'Algo salió mal. Intenta otra vez.',
  '%s can send changes again':'%s puede mandar cambios otra vez',
  'Remove %s? Their past timesheets stay. Both company codes will change.':'¿Quitar a %s? Sus hojas anteriores se quedan. Los dos códigos de la compañía van a cambiar.',
  'This sheet has no workers':'Esta hoja no tiene trabajadores',
  'Not approved yet: %s. Download anyway?':'Sin aprobar todavía: %s. ¿Descargar de todos modos?',
  'Sign in to see the timesheets.':'Entra para ver las hojas.','This page is for the office':'Esta página es para la oficina',
  'Your account is for a foreman. Send your hours from the CrewSheet app.':'Tu cuenta es de foreman. Manda tus horas desde la app CrewSheet.','Open CrewSheet':'Abrir CrewSheet',
  'Only the office can approve':'Solo la oficina puede aprobar','Only the office can remove people':'Solo la oficina puede quitar personas','You cannot remove yourself':'No te puedes quitar a ti mismo',
  'The foreman changed these hours. Reload and check again.':'El foreman cambió estas horas. Recarga y revisa otra vez.'
};
// t('Added %s', name). Values are inserted as they are: escape them first when building HTML.
function t(text,...values){
  let s=LANG==='es'?(ES[text]??text):text;
  return s.replace(/%s/g,()=>values.shift());
}
function nWorkers(n){ return n===1?t('1 worker'):t('%s workers',n); }
function setLang(l){ localStorage.setItem('csp_lang',l); location.reload(); }

// Fixed texts in the page. Runs before anything the user typed is on screen.
document.documentElement.lang=LANG;
if(LANG==='es'){
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){ const n=walk.currentNode, k=n.data.trim(); if(ES[k]) n.data=n.data.replace(k,ES[k]); }
  document.querySelectorAll('[placeholder]').forEach(e=>{ e.placeholder=t(e.placeholder); });
}
{
  const b=document.getElementById('btn-lang'), other=LANG==='es'?'en':'es';
  b.textContent=other==='es'?'Español':'English'; b.lang=other;
  b.onclick=()=>setLang(other);
}
