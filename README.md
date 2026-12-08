# toDo personal · 0.2.0

PWA personal con HTML/CSS/JS, IndexedDB, service worker, Workers y D1. Un espacio compartido entre los dispositivos autorizados por Cloudflare Access. No hay cuentas internas ni contraseña de sincronización.

## Desarrollo y despliegue
Node.js 22 o superior recomendado.
```sh
npm install
npm test
npx wrangler login
npm run deploy
```
Workers Builds: rama main, raíz /, build `npm test`, deploy `npm run deploy`. Desactivar Preview builds. Las migraciones se aplican automáticamente. No se requiere SYNC_TOKEN. Retirar el secreto anterior de compilación y ejecución tras validar el nuevo despliegue.

Cloudflare Access: proteger **All traffic** del Worker, con política Allow limitada a los miembros de la cuenta (solo el propietario si es una cuenta individual). ACCESS_ISSUER y ACCESS_AUD en wrangler.jsonc identifican la aplicación, no son secretos. La API valida JWT firmado, emisor, audiencia y caducidad mediante jose y las claves públicas del equipo. Una política por correo específico es recomendable si la cuenta tiene otros miembros. No desactivar Access. No almacenar datos sensibles sin revisar protección local, sesiones y permisos. IndexedDB conserva las tareas en el perfil local incluso sin sesión activa; no hay cifrado local ni separación por usuario.

## Uso
Abre la URL HTTPS e inicia sesión con Cloudflare Access cuando sea necesario. La sincronización inicia automáticamente y no pide una clave adicional. En configuración puedes sincronizar ahora, renovar sesión o exportar JSON. Para instalar, usa el menú del navegador; en iOS, Safari > Compartir > Agregar a inicio. Si vienes de v0.1.x, cierra todas las pestañas de toDo y vuelve a abrir en línea para actualizar el service worker; no borres los datos del sitio (podrías perder cambios pendientes).

## Sincronización
Cola local con UUID, lotes de 20, cambios parciales, cursor de revisiones y páginas de 200. Consultas adaptativas de 30 segundos a 5 minutos mientras visible; sincronización al editar, abrir y recuperar Internet. Cambios concurrentes del mismo campo: prevalece el último recibido. Las eliminaciones no se revierten por ediciones tardías. Una pestaña activa por dispositivo recomendada. No se garantiza sincronización con la aplicación cerrada. La importación JSON, compactación y separación de usuarios son futuras mejoras.

## Pruebas
`npm test` incluye modelo, validación de operaciones, rechazo de solicitudes no autenticadas y JWT con claves de prueba. Falta comprobar despliegue real, inicio de sesión, D1, instalación y sincronización entre dispositivos.
