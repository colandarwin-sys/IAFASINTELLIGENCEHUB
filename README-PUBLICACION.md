# IAFAS Hub 5.72 - repositorio publico

Este paquete permite que el repositorio siga PUBLICO.

IMPORTANTE: Se excluyeron los PDF/DOCX originales de static/docs y static/processes/docs para evitar exponerlos en GitHub sin auditoria documental. Los enlaces a esos documentos requieren una migracion a almacenamiento protegido antes de funcionar. La interfaz y los catalogos JS se conservan, pero al estar en un repositorio publico esos catalogos son legibles por cualquiera. No incorporar datos confidenciales en static/.

La compilacion conserva un bloqueo hasta configurar en Netlify: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, HUB_GATE_USERNAME, HUB_GATE_PASSWORD (min. 16 caracteres), HUB_STAGING_CONTENT_APPROVED=confirmed. Nunca guardar contrasenas ni secretos en GitHub. La prueba de autentificacion real de Supabase esta pendiente.

Para subir: descomprimir y subir los archivos y carpetas de la raiz del paquete a la raiz del repositorio GitHub existente. Netlify debe utilizar el archivo netlify.toml. No subir el ZIP como un solo archivo. Antes de hacer commit, validar que las variables existan en Netlify para evitar un deploy fallido.

No publicado ni validado en produccion. El administrador inicial debe crearse de forma segura en Supabase; el login no crea cuentas automaticamente.
