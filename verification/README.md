# Verificación por correo · integración en pausa

La versión actual registra el correo sin verificar y activa la cuenta local al resolver un CAPTCHA. No utiliza este servicio. El ejemplo de Apps Script queda archivado hasta definir el dominio y el remitente. Las instrucciones siguientes corresponden a la versión anterior con verificación por correo y requieren volver a integrar el cliente de envío.

La web pública de GitHub Pages llama a un servicio de Google Apps Script para verificar el correo al crear una cuenta local. El servicio no recibe la contraseña y no autentica el acceso a una base de datos remota.

1. En [Apps Script](https://script.google.com/home/start), creá un proyecto con la cuenta que enviará los mensajes. Copiá el contenido de [Code.gs](Code.gs) y guardá.
2. En **Implementar → Nueva implementación → Aplicación web**, elegí ejecutar como propietario y permitir el acceso de cualquier persona. Autorizá el envío de correo desde la cuenta elegida. El destinatario podrá ver la dirección del remitente. Usá una cuenta dedicada y revisá sus límites de envío.
3. Copiá la URL pública de la implementación que termina en `/exec`. No compartas credenciales. Colocá esa URL como atributo `content` de la etiqueta `meta` llamada `verification-endpoint` de `docs/index.html`, `docs/stock.html` y `index.html`.
4. Comprobá la entrega con una dirección propia. La aplicación usa POST con JSON como texto y sin cookies. El código es de un solo uso y vence a los 10 minutos. Cada reenvío reemplaza el código. Si la caché se vacía antes, solicitá otro.

El endpoint es público. El script limita reenvíos e intentos, pero la caché y las cuotas del proveedor no garantizan disponibilidad. Para un servicio multiusuario con permisos en la nube se necesita autenticación y autorización en un servidor.
