# toDo personal · 0.4.4

PWA personal con HTML/CSS/JS, IndexedDB, service worker, Cloudflare Workers y D1. La interfaz abre desde la caché y las tareas se cargan desde IndexedDB. La sincronización es independiente de la interfaz, sin pantalla de inicio de sesión ni contraseña por dispositivo.

## Desarrollo y despliegue
Node.js 22.13 o superior para las pruebas con SQLite.
```sh
npm install
npm test
npx wrangler login
npm run deploy
```
Workers Builds: rama main, raíz /, build `npm test`, deploy `npm run deploy`. Las migraciones se aplican automáticamente. Mantener Preview builds desactivado.

### Configuración de producción (una sola vez)
1. Genera una clave aleatoria en tu propio equipo:
   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
2. En Workers & Pages > todo-personal > Settings > Variables and Secrets, crea un **Secret** llamado `TODO_LINK_KEY` con el valor de 64 caracteres hexadecimales generado. Despliega. Alternativamente, usa `npx wrangler secret put TODO_LINK_KEY` desde tu proyecto. No pongas el valor en el repositorio.
3. Confirma que la versión 0.3.0 y el secreto están desplegados. Solo entonces deshabilita Cloudflare Access para **este Worker** (pestaña Access, o Settings > Domains & Routes según la configuración). No deshabilites Access para otras aplicaciones.
4. Abre una vez el enlace privado en cada dispositivo: `https://todo-personal.4dandev.workers.dev/#access=TU_CLAVE_GENERADA`. Reemplaza el marcador por la clave real. Se guardará en el almacenamiento local, se quitará de la barra de direcciones y se usará automáticamente al sincronizar. Si el secreto falta o no es válido, la API devuelve un error sin consultar D1. La interfaz pública sin enlace funciona exclusivamente en modo local.

El enlace es una credencial: cualquiera que lo posea puede leer y cambiar todas las tareas del espacio compartido. Guárdalo en tu gestor de contraseñas y no lo compartas. Puedes generar otro secreto y volver a vincular los dispositivos para revocar el anterior. Los datos y la credencial local no están cifrados; no uses dispositivos públicos ni compartidos. No registrar enlaces ni enviar credenciales por chat.

## Uso e instalación
Abre el enlace privado una vez desde cada dispositivo conectado. Después usa la URL normal o la PWA instalada. Para instalar, usa el menú del navegador; en iOS, Safari > Compartir > Agregar a inicio. Si una PWA instalada tiene almacenamiento separado, entra a Configuración > Vincular con enlace y pega el enlace completo una vez.

Si ya utilizas una versión anterior, cierra todas las pestañas y ventanas de toDo, vuelve a abrir en línea y deja que se actualice el service worker. Puede ser necesario cerrar y abrir otra vez para activar la nueva caché. No borres los datos del sitio (podrías perder cambios pendientes).

Tras la primera carga y la instalación completa de la caché, las reaperturas usan recursos locales. Las tareas se pueden agregar o modificar sin Internet; la conexión se intenta en segundo plano, con un límite de ocho segundos por solicitud. Al recuperar Internet se reintenta automáticamente. El primer acceso o una caché eliminada requieren Internet.

## Sincronización
Cola local con UUID, lotes de 20, cambios parciales, cursor de revisiones y páginas de 200. Consultas adaptativas de 30 segundos a 5 minutos mientras visible; sincronización al editar, abrir y recuperar Internet. Cambios concurrentes del mismo campo: prevalece el último recibido. Las eliminaciones no se revierten por ediciones tardías. Una pestaña activa por dispositivo recomendada. No se garantiza sincronización con la aplicación cerrada. La importación JSON, compactación y separación de usuarios son futuras mejoras.

## Pruebas
`npm test` incluye modelo, validación de operaciones, autorización por enlace, rechazo de solicitudes no autenticadas sin consultar D1, y comportamiento cache-first del service worker. Falta comprobar el despliegue real, instalación, actualización desde 0.2.0 y sincronización entre dispositivos.

## 0.4.0 · Modelo de productividad (etapa 1)
La migración 0003 amplía el campo kind de entities y conserva los datos, las
revisiones y applied. La PWA mantiene el mismo almacén de IndexedDB y su cola.
La interfaz de productividad se incorpora en etapas posteriores.

- task.scheduledDate (AAAA-MM-DD o null) es independiente de day y due.
- subtask enlaza taskId, title, done y position. Admite ediciones parciales.
- session registra un intervalo terminado por ID único. El primer registro
  prevalece en reintentos. Incluye taskId opcional (null si no hay tarea),
  date, startedAt y endedAt en UTC, durationSeconds sin pausas, plannedSeconds,
  type (focus, shortBreak, longBreak) y status (completed, interrupted).
  Los descansos usan taskId null. El reloj en curso queda fuera de la API.
- dailyGoal usa goal_AAAA-MM-DD. Enviar juntos date, mode (pomodoros o minutes)
  y target. Un achievedAt vacío no borra una meta alcanzada.
- settings usa pomodoro_settings. Campos admitidos en src/schema.js.
- Se mantienen /api/sync y su autorización. No se guardan contadores acumulados
  en las tareas. Los totales se derivarán de las sesiones.

## 0.4.1 · Mi día automático
En Detalles, selecciona Fecha programada para elegir cuándo trabajar. Planeado
incluye tareas con programación o vencimiento. Su entrada rápida programa para
hoy sin fijar una fecha límite. Mi día muestra la selección manual y las tareas
programadas para hoy. Si no hay programación se usa el vencimiento.
Se evalúa la fecha local del dispositivo al abrir, reanudar o cruzar medianoche,
incluso sin red. El cambio de día no edita las tareas ni consume escrituras en D1.

## 0.4.2 · Creación avanzada
Usa Enter o ＋ para crear al instante. Detalles recupera el título escrito y
permite elegir lista, fechas, notas, estado, importancia, Mi día y subtareas.
Cancelar descarta el formulario y conserva el título de la entrada rápida.
Crear tarea guarda la tarea y los pasos en una escritura local. El envío sigue
en lotes de hasta 20 operaciones. Desde la ficha se pueden agregar, renombrar,
completar o quitar pasos. Eliminar la tarea elimina también sus pasos conocidos.

## 0.4.3 · Pomodoro
Selecciona Pomodoro en el menú o en los detalles de una tarea. Elige la tarea
antes de iniciar o trabaja sin asignación. La tarea queda fija durante la sesión.
Iniciar, pausar y reanudar guardan el reloj en IndexedDB. Finalizar registra
el tiempo efectivo (segundos enteros). Los descansos y pausas no suman trabajo.
Cada sesión completada propone el descanso siguiente. El inicio es manual.
La duración inicial es 25/5/15 minutos con descanso largo cada cuatro pomodoros.
La configuración y las sesiones se sincronizan. El reloj activo y el ciclo
pertenecen al dispositivo. Usa una sola pestaña. Si la PWA se suspende o cierra,
el reloj se recalcula al volver sin exceder el tiempo previsto. La sesión se
asigna a la fecha local de finalización. No hay alarma con la app cerrada.

## 0.4.4 · Metas y rachas
Pomodoro > Meta de hoy > Editar permite configurar pomodoros completos o minutos
efectivos. El valor inicial es cuatro pomodoros. La casilla de próximos días
también actualiza el valor predeterminado. Las sesiones anteriores sin meta
explícita usan cuatro pomodoros para días pasados. Los cambios de meta conservan
el día ganado. Los minutos incluyen sesiones parciales y el tiempo local activo.
Si una sesión en curso asegura la racha antes de medianoche, se atribuye a ese
día para evitar que la misma sesión asegure también el día siguiente.
La fecha se basa en el calendario local del dispositivo. Las rachas se recalculan
con el historial disponible, incluidos cambios recibidos después de estar offline.
