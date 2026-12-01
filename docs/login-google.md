# Inicio de sesion con Google

El boton de Google aparece en el dialogo de acceso sobre el landing. Mantiene la
sesion de Turno Group y acepta cuentas activas ya registradas con el mismo correo
verificado por Google. Las cuentas con autenticador deben usar correo y contrasena.
El registro de negocios continua por el flujo existente.

## Configuracion

1. En Google Cloud crea un cliente OAuth 2.0 de tipo **Aplicacion web**.
2. Agrega el origen del frontend, por ejemplo `http://localhost:3000`, a
   **Origenes autorizados de JavaScript**. En produccion usa el dominio HTTPS.
3. En el `.env` del backend define `GOOGLE_CLIENT_ID` con ese ID de cliente.
4. En `frontend/.env.local` define `NEXT_PUBLIC_GOOGLE_CLIENT_ID` con el mismo ID.
5. Reinicia frontend y backend. No guardes credenciales en Git.

Este flujo usa Google Identity Services para obtener un ID token. El backend
verifica firma, emisor, audiencia, vencimiento y correo verificado antes de
crear la cookie de sesion HTTP-only del sistema. No solicita acceso a los datos
de Google ni usa un secreto de cliente en el navegador.
