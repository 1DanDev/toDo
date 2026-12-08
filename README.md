# toDo personal · 0.1.2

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
```

La base D1 de este proyecto ya está vinculada en wrangler.jsonc. Para otro entorno, crea una base independiente y cambia el ID. Para desplegar:

```sh
npm run deploy
npx wrangler secret put SYNC_TOKEN
```

Se admite cualquier clave no vacía para pruebas. Para datos reales utiliza una clave exclusiva, aleatoria y larga generada con tu gestor de contraseñas. Evita palabras comunes: el endpoint de sincronización es público y no tiene limitación de intentos específica de autenticación. Usa caracteres ASCII imprimibles sin espacios al inicio o final para evitar diferencias de codificación o recorte. No la subas a GitHub. Abre la URL HTTPS que devuelve el despliegue en todos los dispositivos y, desde el engranaje, introduce esa misma clave. En iOS usa Safari > Compartir > Agregar a inicio; en Android/desktop utiliza el menú de instalación del navegador compatible.

La clave se conserva en IndexedDB en cada dispositivo; cualquier persona con acceso al perfil del navegador puede obtenerla. No es cifrado de extremo a extremo, no hay gestión de sesiones ni revocación individual. Utiliza una clave exclusiva; cambia el secreto si se pierde un dispositivo. El servidor nunca incluye la clave en archivos públicos. No uses esta versión para datos sensibles. Para producción conviene autenticación por sesión/passkey y endurecimiento adicional.

## Sincronización

Cola local de cambios, operaciones identificadas por UUID, lotes de 20 y cambios parciales por campo. Se envían al iniciar, editar, volver a la app, recuperar conexión y con consultas adaptativas de 30 s a 5 min mientras está visible, enviando solo los registros modificados desde el último cursor (páginas de hasta 200). Si dos dispositivos cambian el mismo campo, prevalece el último cambio recibido por el servidor. Las eliminaciones prevalecen sobre ediciones tardías. No se garantiza sincronización con la app cerrada en iOS. Las operaciones y registros borrados se mantienen en el servidor para evitar duplicados/resurrecciones; en versiones futuras se debe compactar. Una pestaña activa por dispositivo recomendada en esta versión; no se implementó coordinación de escrituras entre pestañas. El respaldo JSON es exportable, aún sin importación.

Para despliegue automático desde Workers Builds, selecciona main, directorio raíz, comando de compilación `npm test` y comando de despliegue `npm run deploy`. El token de compilación debe permitir migraciones D1. Configura SYNC_TOKEN como secreto de ejecución, no de compilación. Desactiva los despliegues de ramas no productivas para evitar compartir la base de producción.

## Pruebas

`npm test` ejecuta pruebas de modelo y validación. No requiere instalación de dependencias. La sincronización real con D1 y la instalación en dispositivos deben validarse después del despliegue. Próximos pasos: edición/borrado de listas, pasos de tareas, recordatorios, recurrencia, importación Microsoft To Do y CLI.
