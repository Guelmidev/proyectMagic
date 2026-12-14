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

### Usuario de prueba precargado
- **Correo:** `coleccionista@canje.gg` (o `@usuario_mtg`)
- **Contraseña:** `canje123`
- También puedes navegar directamente en **modo invitado** o registrar una cuenta nueva desde la interfaz.
