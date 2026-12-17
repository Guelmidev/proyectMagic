# CANJE · MTG

Plataforma integral de **Magic: The Gathering** (Mercado de singles, Constructor de Mazos, Mesa de Intercambios y Mi Colección) desarrollada con **Java 21 + Spring Boot + H2 + API de Scryfall**.

## Stack tecnológico

- **Backend:** Java 21, Spring Boot 4, Spring WebMVC, Spring Data JPA, Spring Security (BCrypt), Bean Validation, SpringDoc OpenAPI (Swagger UI).
- **Base de datos:** H2 en modo archivo persistente (`./data/canjemtg`) con consola web en `/h2-console`.
- **Integración externa:** API oficial de [Scryfall](https://scryfall.com/docs/api) para búsqueda en vivo, precios en EUR e imágenes de carta completa (`63:88`).
- **Frontend:** HTML5 + Tailwind CSS + JavaScript modular (`index.html`, `css/styles.css`, `js/api.js`, `js/app.js`) con temas **Tiza y Jade** (claro/verde) y **Carbón y Salvia** (oscuro).

## Configuración local (claves fuera de Git)

Las credenciales locales de H2 y secretos no se suben a GitHub (están en `.gitignore`).

1. Copia la plantilla de configuración local:
   ```powershell
   Copy-Item src\main\resources\application-local.properties.example src\main\resources\application-local.properties
   ```
2. Edita `src/main/resources/application-local.properties` con tus credenciales locales (`DB_USERNAME`, `DB_PASSWORD`, `APP_AUTH_SECRET`).

## Ejecución

Desde la carpeta `proyectMagic`:

```powershell
.\mvnw.cmd spring-boot:run
```

## Accesos útiles

- **Aplicación web:** `http://localhost:8080`
- **Documentación Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **Consola H2:** `http://localhost:8080/h2-console`
  - **JDBC URL:** `jdbc:h2:file:./data/canjemtg`
  - **User / Password:** los definidos en tu `application-local.properties`

### Variables de entorno (Google OAuth2 y Correo)

Configura estas variables en tu `application-local.properties`, archivo `.env` o variables de entorno del servidor:

- **Google OAuth2:**
  - `GOOGLE_CLIENT_ID`: ID de cliente OAuth 2.0 de Google Cloud Console (habilita el inicio de sesión con Google Identity Services).
  - `GOOGLE_CLIENT_SECRET`: Secreto de cliente OAuth 2.0 (reservado para flujos server-side).
  - `GOOGLE_REDIRECT_URI`: URI de redirección autorizada (por defecto `http://localhost:8080/api/auth/google/callback`).
- **Correo transaccional (recuperación y confirmación de contraseña):**
  - `RESEND_API_KEY` o `BREVO_API_KEY`: clave API del proveedor elegido. Si no se configuran en desarrollo local, el enlace y el código de recuperación se imprimen en la consola del servidor (`[MAIL-DEV]`).
  - `MAIL_FROM`: remitente (por defecto `CANJE MTG <onboarding@resend.dev>`).
  - `APP_PUBLIC_URL`: URL pública base de la aplicación (ej. `http://localhost:8080`).
- **Cuenta inicial de administrador:**
  - `OG_ADMIN_HANDLE`, `OG_ADMIN_EMAIL`, `OG_ADMIN_PASSWORD` (almacenada siempre con hash BCrypt).
  - `SEED_DEMO_USERS=false` por defecto para no crear usuarios de demostración adicionales.
