# toDo personal · 0.1.0

Prototipo de PWA personal inspirado en la organización de Microsoft To Do. HTML/CSS/JS sin framework, IndexedDB, service worker, Cloudflare Workers + D1. Un único espacio privado, sin cuentas múltiples.

## Vista local (sin sincronización)

Con Python instalado, desde la carpeta del proyecto:

```sh
python -m http.server 8000 --directory public
```

Abre http://localhost:8000. Puedes crear tareas y listas, completar, marcar importancia, asignar fecha, notas y agregar a Mi día. IndexedDB conserva los datos en ese navegador. La caché offline se instala tras la primera carga. La URL local no es accesible como PWA segura desde otros dispositivos sin HTTPS.

## Publicación y sincronización (Cloudflare)

Requiere Node.js, una cuenta de Cloudflare y acceso a Workers/D1. Desde la raíz:

```sh
npm install
npx wrangler login
npx wrangler d1 create todo-personal
```

Copia el database_id que devuelve Cloudflare en wrangler.jsonc, reemplazando REEMPLAZAR_CON_ID_D1. Después:

```sh
npx wrangler d1 migrations apply todo-personal --remote
npx wrangler secret put SYNC_TOKEN
npm run deploy
```

Usa una clave aleatoria de al menos 32 caracteres (por ejemplo, generada con tu gestor de contraseñas) cuando Wrangler la solicite. No la subas a GitHub. Abre la URL HTTPS que devuelve el despliegue en todos los dispositivos y, desde el engranaje, introduce esa misma clave. En iOS usa Safari > Compartir > Agregar a inicio; en Android/desktop utiliza el menú de instalación del navegador compatible.

La clave se conserva en IndexedDB en cada dispositivo; cualquier persona con acceso al perfil del navegador puede obtenerla. No es cifrado de extremo a extremo, no hay gestión de sesiones ni revocación individual. Utiliza una clave exclusiva; cambia el secreto si se pierde un dispositivo. El servidor nunca incluye la clave en archivos públicos. No uses esta versión para datos sensibles. Para producción conviene autenticación por sesión/passkey y endurecimiento adicional.

## Sincronización

Cola local de cambios, operaciones identificadas por UUID, lotes de 20 y cambios parciales por campo. Se envían al iniciar, editar, volver a la app, recuperar conexión y cada 15 s mientras está visible. Si dos dispositivos cambian el mismo campo, prevalece el último cambio recibido por el servidor. Las eliminaciones prevalecen sobre ediciones tardías. No se garantiza sincronización con la app cerrada en iOS. Las operaciones y registros borrados se mantienen en el servidor para evitar duplicados/resurrecciones; en versiones futuras se debe compactar y paginar. Una pestaña activa por dispositivo recomendada en esta versión; no se implementó coordinación de escrituras entre pestañas. El respaldo JSON es exportable, aún sin importación.

## Pruebas

`npm test` ejecuta pruebas de modelo y validación. No requiere instalación de dependencias. La sincronización real con D1 y la instalación en dispositivos deben validarse después del despliegue. Próximos pasos: edición/borrado de listas, pasos de tareas, recordatorios, recurrencia, importación Microsoft To Do y CLI.
