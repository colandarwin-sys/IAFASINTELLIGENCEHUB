# IAFAS Intelligence Hub — Código preparado para GitHub

**Este es el único paquete para subir.** Extrae el ZIP y sube sus archivos y carpetas a la raíz de un **repositorio PRIVADO**.

- No contiene Excel originales, bases SQLite, contraseñas ni archivos locales de usuarios.
- Los catálogos convertidos a JavaScript y documentación interna de consulta están incluidos para que el portal funcione. **Son contenido interno:** NO subir a repositorio público, NO servir en Netlify sin protección.
- No hay GitHub Actions: subir el código **no consume minutos de GitHub Actions**. Netlify generará sus propios despliegues cuando conectes el repositorio (pueden tener límites/costos separados).
- No hay conexiones activadas ni claves reales incluidas. `netlify.toml` prepara una publicación privada de prueba y bloquea su compilación si falta configuración.
- Los cambios de código futuros se suben a GitHub; cuando Netlify esté conectado, podrá desplegarlos automáticamente.
- Datos de usuarios en Supabase y fuentes dinámicas en Netlify Blobs: requieren configuración y una prueba real de persistencia antes de uso institucional.

**Para la persona que conectará los servicios después:** leer `README-PUBLICACION.md`. No ejecutar SQL sobre bases existentes sin revisión.
