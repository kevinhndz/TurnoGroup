# TurnoGroup: temas a implementar, por prioridad

Plan pendiente de implementación. Basado en la revisión del 19 de noviembre de 2026. El orden indica por dónde empezar. Cada tema dice qué falta, cómo hacerlo y cómo comprobarlo.

## Prioridad 1 — Resolver antes de producción con usuarios reales

### 1. Corregir el registro y proteger su token

- **Qué falta:** eliminar la ruta y el esquema duplicados de registro. La prueba aislada confirmó que el manejador actual devuelve el token en el JSON y no establece la cookie.
- **Cómo:** dejar un solo `POST /usuarios/registro-negocio`, establecer la cookie con `poner_cookie` y devolver únicamente `RespuestaSesion`. Corregir [router.py](backend/Usuarios/router.py) y [schema.py](backend/Usuarios/schema.py).
- **Comprobar:** registrarse inicia sesión; el JSON no contiene el token; no existen rutas duplicadas.

### 2. Exigir TLS en la conexión a PostgreSQL/Supabase

- **Qué falta:** garantizar cifrado y verificación del servidor. La revisión anterior encontró `ssl=false` en el tramo observado por PostgreSQL; si hay un pooler, falta verificar también el tramo desde la aplicación.
- **Cómo:** configurar `sslmode=verify-full` y el certificado raíz correspondiente en la conexión; exigir SSL en Supabase después de comprobar la compatibilidad de los clientes. Verificar ambos tramos si se usa pooler. [Referencia de Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement).
- **Comprobar:** conecta con el certificado correcto, rechaza uno inválido y los tramos necesarios están cifrados.

### 3. Crear un usuario de base de datos con permisos mínimos

- **Qué falta:** reducir los permisos del usuario de ejecución. El rol revisado tenía `CREATEDB`, `CREATEROLE` y `BYPASSRLS`.
- **Cómo:** crear un rol exclusivo para la aplicación con los permisos necesarios sobre tablas y secuencias. Usar otra credencial para Alembic. Revisar propietarios y permisos heredados; probar el nuevo rol antes de sustituir la conexión.
- **Comprobar:** la aplicación funciona y su usuario no puede crear roles, bases o alterar el esquema.

### 4. Cerrar accesos innecesarios por las API de Supabase

- **Qué falta:** comprobar qué tablas pueden alcanzar `anon` y `authenticated`; sus permisos y políticas remotas no fueron auditados.
- **Cómo:** si solo FastAPI necesita los datos, deshabilitar Data API o retirar la exposición innecesaria. Si se mantiene, configurar permisos y RLS para las tablas expuestas. Las sesiones propias de TurnoGroup no se convierten automáticamente en usuarios de Supabase Auth. [Referencia de Supabase](https://supabase.com/docs/guides/database/secure-data).
- **Comprobar:** las API habilitadas no permiten leer ni modificar datos sin autorización o de otra empresa.

### 5. Asegurar HTTPS, cookies y cabeceras del proxy

- **Qué falta:** activar cookies seguras en producción y comprobar la confianza entre Nginx, Next.js y FastAPI. Los entornos locales revisados tienen `COOKIE_SEGURA=false`.
- **Cómo:** usar `COOKIE_SEGURA=true` en producción, fijar el origen público y aceptar protocolo/IP reenviados únicamente desde proxies confiables. Ajustar el proxy del frontend para conservar correctamente esos datos.
- **Comprobar:** login y registro desde el dominio HTTPS crean cookies `Secure`, `HttpOnly` y `SameSite`; cabeceras falsificadas no permiten evitar controles.

### 6. Validar la configuración de producción al arrancar

- **Qué falta:** impedir que producción arranque con valores de desarrollo o secretos vacíos.
- **Cómo:** agregar un entorno explícito en [config.py](core/config.py), validar HTTPS, cookies, destinos y credenciales requeridas. Elegir configuración sin depender de `.git` y mantener secretos fuera de la imagen y del frontend.
- **Comprobar:** una configuración insegura detiene el arranque con un error que no revela secretos.

### 7. Completar y automatizar las pruebas críticas

- **Qué falta:** ejecutar en CI las pruebas existentes de roles, operaciones y concurrencia; actualmente solo se seleccionan dos archivos de pruebas del backend.
- **Cómo:** ampliar [ci.yml](.github/workflows/ci.yml), añadir PostgreSQL efímero, comprobar migraciones y duplicados de rutas, y probar registro/login/cierre desde navegador. Ejecutar las pruebas relevantes con cada mejora.
- **Comprobar:** un error de permisos, una ruta duplicada o una regresión de sesión impiden aprobar la entrega; las pruebas críticas de PostgreSQL no se omiten.

### 8. Completar la cobertura de permisos entre empresas

- **Qué falta:** demostrar el aislamiento en todas las operaciones; ya existen permisos y numerosas pruebas, no se parte de cero.
- **Cómo:** definir una tabla de permisos por rol y operación, dividir las reglas extensas de [autorizacion.py](utils/autorizacion.py) y completar pruebas de archivos, exportaciones, invitaciones y referencias a registros ajenos.
- **Comprobar:** usuarios de una empresa no pueden leer, modificar, descargar ni asociar recursos de otra; revocar un vínculo elimina el acceso.

### 9. Implementar verificación de correo y reautenticación

- **Qué falta:** verificar el correo en el alta y exigir identidad reciente para cambiarlo.
- **Cómo:** guardar una dirección pendiente, enviar un código temporal de un uso y limitar el acceso hasta confirmarla. Para cambiarla, pedir contraseña o MFA, confirmar la nueva dirección y avisar a la anterior. Separar este flujo de la edición normal del perfil.
- **Comprobar:** una sesión robada por sí sola no cambia el correo; los códigos usados, vencidos o sustituidos no funcionan.

### 10. Implementar límites compartidos de solicitudes y tamaño

- **Qué falta:** limitar el registro público, compartir los contadores entre procesos y rechazar cuerpos grandes antes de cargarlos completos.
- **Cómo:** reemplazar los contadores en memoria por un almacén compartido con operaciones atómicas y expiración, como Redis. Aplicar reglas por IP/cuenta/operación. Limitar bytes durante la recepción, además del límite de Nginx, y definir el comportamiento si Redis falla.
- **Comprobar:** varios trabajadores respetan el mismo límite; distintos usuarios no comparten por error la IP del proxy; solicitudes excesivas reciben `429` o `413` sin agotar memoria.

### 11. Implementar MFA para Superadministrador

- **Qué falta:** segundo factor para las cuentas con mayor privilegio.
- **Cómo:** incorporar WebAuthn/passkeys o TOTP mediante una biblioteca mantenida. Si se usa TOTP, cifrar su secreto; guardar códigos de recuperación mediante hash. Exigir verificación reciente para cambiar roles y recuperar el factor.
- **Comprobar:** conocer la contraseña no basta para administrar la plataforma; la recuperación de cuenta tampoco permite saltarse MFA.

### 12. Asegurar persistencia y probar restauraciones

- **Qué falta:** demostrar recuperación de PostgreSQL y de las imágenes almacenadas en `.archivos`.
- **Cómo:** usar almacenamiento persistente, programar respaldos y restaurar una copia en un entorno aislado. Definir cuánto dato se puede perder y cuánto debe tardar la recuperación. Preparar arranque de producción sin `--reload` ni `next dev`.
- **Comprobar:** reiniciar conserva archivos y una restauración recupera datos e imágenes coherentes dentro de los tiempos acordados.

## Prioridad 2 — Completar la seguridad y fiabilidad del sistema

### 13. Implementar cabeceras de seguridad del frontend

- **Qué falta:** una política explícita y comprobada de CSP y protección contra incrustación.
- **Cómo:** configurar CSP compatible con Next y sus workers, `frame-ancestors`, `X-Content-Type-Options` y `Referrer-Policy`. Activar HSTS con HTTPS validado. Probar la protección CSRF existente con solicitudes cruzadas; añadir token CSRF si el diseño lo requiere.
- **Comprobar:** el frontend funciona con la política activa, no acepta contenido prohibido ni solicitudes cruzadas indebidas. El encabezado `X-Solicitud` ya aporta protección; no debe eliminarse sin reemplazo probado.

### 14. Fortalecer conexiones y transacciones

- **Qué falta:** configuración explícita del pool y pruebas de recuperación ante cortes. Ya existen idempotencia y bloqueos en operaciones importantes.
- **Cómo:** añadir `pool_pre_ping`, límites del pool y tiempos de espera en [almacen.py](database/almacen.py). Revisar restricciones e idempotencia de las operaciones restantes. Reintentar solo cuando sea seguro y con un resultado recuperable.
- **Comprobar:** un corte o timeout no deja solicitudes esperando indefinidamente ni duplica pedidos/cobros. `pool_pre_ping` no recupera una transacción que ya se interrumpió.

### 15. Implementar auditoría de seguridad y alertas

- **Qué falta:** ampliar la bitácora operativa con eventos de autenticación y detección de incidentes.
- **Cómo:** registrar login fallido, recuperación, cambio de correo/rol y revocación, con identificador de solicitud. Añadir métricas de errores, latencia y conexiones; alertar sobre fallas relevantes y restringir acceso a los registros.
- **Comprobar:** reconstruir un incidente simulado y recibir su alerta sin registrar contraseñas, cookies o códigos.

### 16. Hacer persistentes los envíos de correo

- **Qué falta:** evitar perder correos cuando el proceso cae y conocer el resultado de los envíos.
- **Cómo:** guardar trabajos pendientes en la misma transacción que genera la solicitud y procesarlos con un trabajador, reintentos limitados y estado de entrega. Proteger y eliminar el contenido sensible cuando corresponda.
- **Comprobar:** reiniciar no pierde el trabajo; una falla SMTP queda registrada; no se envían códigos vencidos como válidos.

### 17. Implementar revisión automática de dependencias y secretos

- **Qué falta:** auditoría automatizada de librerías, secretos y patrones de código inseguros.
- **Cómo:** añadir auditoría Python/Node, detección de secretos y análisis estático a CI. Revisar cada hallazgo, fijar dependencias de forma reproducible y definir plazos para actualizaciones de seguridad.
- **Comprobar:** un secreto ficticio de prueba activa el detector; los hallazgos relevantes bloquean la entrega hasta corregirse o tener una excepción justificada.

### 18. Completar la administración de sesiones

- **Qué falta:** listado de sesiones activas, revocación individual y vencimiento por inactividad. Ya existen vencimiento absoluto y revocación general.
- **Cómo:** añadir última actividad y autenticación reciente al modelo; crear una pantalla de sesiones y endpoints protegidos para cerrarlas. Definir tiempos compatibles con los turnos de trabajo.
- **Comprobar:** el usuario solo administra sus sesiones; una sesión revocada o inactiva deja de funcionar y la rotación resiste solicitudes simultáneas.

## Prioridad 3 — Mantenibilidad y rendimiento

### 19. Simplificar el código y medir antes de optimizar

- **Qué falta:** reducir duplicados y métodos extensos, y medir consultas, bloqueos y exportaciones con datos representativos.
- **Cómo:** separar responsabilidades del registro y autorización, homogeneizar contratos/errores y tipar fronteras críticas. Medir tiempos y memoria; corregir consultas repetidas, índices o límites de exportación según los resultados.
- **Comprobar:** las pruebas siguen pasando, otra persona entiende los flujos y cada optimización tiene una medición antes/después.

## Condicional — Obligatorio antes de cobrar suscripciones reales

### 20. Integrar pagos y webhooks verificables

- **Qué falta:** completar Paddle; el proveedor actual solo permite simulación.
- **Cómo:** usar checkout del proveedor, verificar firmas de webhooks según su documentación vigente, guardar identificadores de eventos y procesarlos de forma idempotente. Confirmar pagos desde el servidor; no recibir números completos de tarjeta ni CVV.
- **Comprobar:** eventos falsificados, duplicados o fuera de orden no activan ni cobran suscripciones incorrectamente. Probar primero en sandbox. Si el lanzamiento incluye cobros, este tema pasa a prioridad 1.

**Por dónde empezar:** tema 1 junto con su prueba de regresión; después temas 2 a 6 y ampliación de CI. Los demás se implementan por entregas pequeñas con sus comprobaciones. Este archivo describe trabajo pendiente: no certifica seguridad ni autoriza cambios en producción.
