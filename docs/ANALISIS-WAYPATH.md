# WayPath (WhyPath) — Análisis del sistema de turismo

> Documento vivo de contexto. Se actualiza cada vez que agregamos o cambiamos algo.
> Última actualización: 27 nov 2026 — análisis inicial.
> Carpeta local: `C:\Users\marco\Desktop\Docs\Turismo` (repo Git, rama `main`).

---

## 1. Qué es

Plataforma web de agencia de turismo (destinos de Perú: Machu Picchu, Colca, Titicaca, Máncora, Huacachina, etc.). Tiene:

- **Sitio público**: home, destinos, servicios, reseñas, contacto, landings.
- **Área del cliente**: registro/login, mi cuenta (perfil, documentos, direcciones, preferencias, pasajeros), reserva, pago, compras.
- **Panel admin**: dashboard, catálogo, clientes, operación (salidas, cupos, proveedores, asignaciones), reservas, pagos, ventas, usuarios/roles, auditoría.
- **Dashboards** de marketing y ventas.
- Multi-idioma: ES, EN, FR, PT (`locales/*.json`). Tema claro/oscuro y controles de accesibilidad (tamaño de texto).

Marca visible: **WayPath** (los docs internos lo llaman "WhyPath V2").

---

## 2. Estructura de carpetas

```
Turismo/
├── backend/                     ← API ASP.NET Core (.NET 10)
│   ├── WayPath.slnx             ← solución (5 proyectos)
│   ├── global.json              ← SDK 10.0.301 (rollForward latestFeature)
│   ├── Directory.Build.props    ← net10.0, Nullable, TreatWarningsAsErrors
│   ├── src/
│   │   ├── WayPath.Domain/          entidades (sin lógica)
│   │   ├── WayPath.Application/     servicios + contratos/DTOs + interfaces de stores
│   │   ├── WayPath.Infrastructure/  EF Core (SQL Server), stores, PasswordService
│   │   └── WayPath.Api/             Program.cs, controllers, seguridad, filtros
│   ├── tests/WayPath.Tests/     ← xUnit (27 tests según baseline)
│   └── npxskillui/              ← herramienta Node aparte ("skillui"), NO es parte del sistema
├── Proyecto_Turismo/            ← frontend estático (HTML + CSS + JS vanilla, ES modules)
│   ├── *.html                   páginas públicas y de cliente
│   ├── admin/                   panel administrativo (html + js por módulo)
│   ├── dashboards/              dashboards marketing / ventas
│   ├── landings_pages/          landing Máncora y Guía
│   ├── js/                      api.js, navbar.js, reserva.js, cuenta.js, i18n.js...
│   ├── css/  Img/  locales/
│   └── CODEX-BASELINE-REPORT.md auditoría base (9 oct 2026)
└── docs/
    ├── PROJECT-STATUS.md                 estado del proyecto (24 oct 2026)
    ├── WHYPATH-FUNCTIONAL-CORRECTIONS.md correcciones funcionales (12 nov 2026)
    ├── ANALISIS-WAYPATH.md               este documento
    └── audit/CODEX-UX-UI-AUDIT.md        auditoría UX/UI
```

---

## 3. Arquitectura backend

**Capas (Clean-ish):** `Api → Infrastructure → Application → Domain`.

- **Domain**: entidades por módulo — `Seguridad`, `Configuracion`, `Catalogo`, `Cliente`, `Operacion`, `Ventas`, `Pagos`, `Reportes`, `Auditoria`.
- **Application**: un `XxxService` por módulo + `XxxContracts.cs` (DTOs/requests) + interfaces `IXxxStore`. Validaciones de negocio (ej. `ReservaService`: al menos 1 pasajero, exactamente 1 titular, tipos ADULTO/NINO/INFANTE/ADULTO_MAYOR, sin repetidos). Errores vía `SecurityFault(status, mensaje)`.
- **Infrastructure**: `WayPathDbContext` (~67 tablas en 9 schemas SQL) y un `XxxStore` por módulo con EF Core. `PasswordService` para hash.
- **Api**: controllers delgados, `ApiExceptionHandler` (ProblemDetails + traceId, log saneado), `AuditChangeFilter` (auditoría de cambios), `BootstrapAdmin` (crea el primer admin por consola).

### Base de datos (punto crítico)
- SQL Server, BD `WayPathDB`. En Development: `(localdb)\MSSQLLocalDB` con Integrated Security.
- **Todas las tablas usan `ExcludeFromMigrations()`**: no hay migraciones, ni `EnsureCreated`, ni seeds en el repo. El esquema viene de un script externo **`BD.sql` que NO está en la carpeta**.
- Datos mínimos que el código espera: rol `CLIENTE` y `ADMINISTRADOR`, estado `Grupo=USUARIO / Codigo=ACTIVO`, y permisos (ver abajo). Sin eso el registro falla.

### Seguridad
- **JWT HS256 en cookie HttpOnly** `WayPath.Access` (SameSite=Strict, Secure fuera de Dev), vida 15 min (máx 30).
- Al validar el token se **recargan roles y permisos desde la BD** (no se confía en claims del token) y se verifica que la sesión (`jti`) siga activa → permite revocar sesiones.
- **CSRF**: antiforgery con header `X-CSRF-TOKEN`; el front pide `/api/auth/csrf` antes de cada POST/PUT/DELETE.
- **Autorización por permisos**: `[Authorize(Policy = "permission:CODIGO")]` resuelto por `PermissionPolicyProvider`. Política especial `security.manage` = rol ADMINISTRADOR + `SEGURIDAD_USUARIOS_GESTIONAR`.
- Permisos usados: `REPORTES_LEER`, `AUDITORIA_LEER`, `CATALOGO_DESTINOS_GESTIONAR`, `VENTAS_RESERVAS_LEER/GESTIONAR`, `PAGOS_LEER/GESTIONAR`, `SEGURIDAD_USUARIOS_LEER/GESTIONAR`.
- Rate limit `credentials`: 10 req/min por IP en login, registro y cambio de clave.
- Headers: nosniff, X-Frame-Options DENY, Referrer-Policy, CSP frame-ancestors, `no-store` en `/api`. Fuera de Dev: HSTS + HTTPS obligatorio.
- Body máx 32 KB; JSON con propiedades desconocidas → rechazado.
- Protección de último admin (no se puede desactivar/quitar rol al último ADMINISTRADOR activo).

### Endpoints principales (prefijo `/api`)
| Módulo | Ruta | Acceso |
|---|---|---|
| Auth | `auth/csrf`, `register`, `login`, `me`, `logout`, `profile`, `change-password` | público / autenticado |
| Catálogo | `catalogo/destinos`, `paquetes`, `opciones` (GET públicos); admin CRUD + imagen | `CATALOGO_DESTINOS_GESTIONAR` |
| Clientes | `clientes/me` (+ documentos, direcciones, preferencias, catalogos) | autenticado; listado admin `security.manage` |
| Reservas | `POST reservas`, `reservas/me...`, pasajeros; admin listado/estado | autenticado / `VENTAS_RESERVAS_*` |
| Pagos | `pagos/metodos`, `ordenes`, `intentos`, `estado/{id}`, `me`; admin | autenticado / `PAGOS_*` |
| Ventas | `ventas/compras/me`, tickets, vouchers, reseñas; admin compras/comprobantes/moderación | autenticado / `VENTAS_RESERVAS_*` |
| Operación | `operacion/disponibilidad` (público); salidas, cupos, proveedores, asignaciones, bloqueos, itinerario | `VENTAS_RESERVAS_GESTIONAR` |
| Reportes | kpis, métricas diarias, comercial, eventos, snapshots | `REPORTES_LEER` |
| Admin dashboard | `admin/dashboard/*` | `REPORTES_LEER` |
| Seguridad | `security/users`, roles, permisos | `security.manage` |
| Auditoría | cambios, accesos, errores, resumen | `AUDITORIA_LEER` |
| Health | `/health/live`, `/health/ready` (prueba conexión BD) | público |
| OpenAPI | `/openapi/v1.json` (solo Development) | — |

---

## 4. Arquitectura frontend

- HTML/CSS/JS **vanilla con ES modules**, sin framework ni build. Restricción del proyecto: no agregar frameworks ni dependencias.
- `js/api.js`: cliente HTTP central (`api()`, `apiForm()`), `credentials: "include"`, timeout 15 s, CSRF automático, mensajes de error por status y log con `traceId`.
  - Base de la API: `window.WAYPATH_API_BASE` si existe; si la página corre en `localhost/127.0.0.1:5500` apunta a `:5187`; si no, usa el mismo origen.
- `js/navbar.js`: navbar + footer generados; solo un 401 marca sesión anónima (errores de red/500 conservan el estado).
- `js/reserva.js`: carga independiente de contexto/perfil/pasajeros; borrador en `sessionStorage`.
- `js/pago.js`: solo carga el resumen de la reserva (`wp_reserva_id` en localStorage). El pago es **simulado** (no hay pasarela real).
- `admin/admin-shared.js`: utilidades y control de acceso del panel.
- El backend **sirve el frontend**: en Development usa directamente `../../../Proyecto_Turismo`; al publicar lo copia a `wwwroot`.

---

## 5. Estado actual (según docs del repo)

- V2 visual terminada (home, destinos, auth, reserva, cuenta, compras, reseñas, contacto, admin).
- Correcciones del 12 nov: reserva/pasajeros, filtros de reseñas por `destinoId`, sesión resistente a errores, CORS local, escala tipográfica → **"corregido, pendiente de verificación real"**.
- **Pendientes / bloqueados:**
  - `POST /api/reservas` devolvía HTTP 500 sin causa identificada → reproducir con sesión real y cruzar `traceId` con logs.
  - Recuperación de contraseña: bloqueada (no hay tabla de tokens ni proveedor de correo).
  - i18n parcial (textos fijos en HTML/JS).
  - Regresión del panel admin con sesión real.
  - No existen credenciales de prueba documentadas.

## 6. Hallazgos / riesgos detectados

| Severidad | Hallazgo |
|---|---|
| Alta | `appsettings.Development.json` versiona la `Jwt:SigningKey`. Moverla a `appsettings.Local.json` (ya ignorado) o user-secrets. |
| Alta | El esquema de BD no está en el repo (`BD.sql` externo). Sin él no se puede levantar el sistema desde cero. |
| Media | `.vscode/settings.json` pone Live Server en **5501**, pero `api.js` y CORS solo contemplan **5500** → con Live Server en 5501 el front llama a sí mismo y falla. |
| Media | `css/login.css` referencia `../img/` pero la carpeta es `Img/` → 404 en Linux/servidores case-sensitive. |
| Media | `appsettings.json` (base) no tiene SigningKey ni cadena de conexión → fuera de Development la app no arranca sin variables de entorno. |
| Baja | `backend/npxskillui` es otra herramienta (Node) metida dentro de backend; no participa del sistema. |
| Info | Pago simulado; no integrar datos de tarjeta reales. |

---

## 7. Cómo ejecutar (resumen)

**Requisitos:** .NET SDK 10.0.3xx, SQL Server LocalDB (viene con Visual Studio o SQL Server Express), y la BD `WayPathDB` creada con `BD.sql`.

```powershell
cd C:\Users\marco\Desktop\Docs\Turismo\backend
dotnet --list-sdks                 # debe salir 10.0.3xx
sqllocaldb info                    # debe existir MSSQLLocalDB
dotnet restore WayPath.slnx
dotnet build WayPath.slnx
dotnet test tests\WayPath.Tests\WayPath.Tests.csproj    # opcional
dotnet run --project src\WayPath.Api                    # http://localhost:5187
```

- Abrir `http://localhost:5187/` (el backend sirve el frontend; no hace falta Live Server).
- Comprobar: `/health/live` → ok, `/health/ready` → ready (si da 503, falla la BD).
- Crear primer admin (una sola vez, en terminal interactiva):
  `dotnet run --project src\WayPath.Api -- --create-admin`
- Alternativa front separado: Live Server en puerto **5500** (no 5501) + API corriendo en 5187.

---

## 8. Testeo funcional (doc `Testeo.docx`, 27 nov 2026) vs. código actual

Nota: varias capturas muestran una versión anterior del front (fecha como input date, reseñas 4.9/1.248 fijas). Confirmar que se prueba la versión actual del repo.

| # | Reporte | Causa en el código | Cambio propuesto |
|---|---|---|---|
| 1 | Paso 2 "Detalles del viaje" vacío | `reserva.js` necesita destino → paquete → tarifa activa → salidas `PROGRAMADA` con cupo (`/api/operacion/disponibilidad`). Sin esos datos en BD no hay nada que elegir. | Cargar paquetes, tarifas y salidas (admin › Operación). Mostrar mensaje claro cuando el destino no tiene salidas. |
| 2 | Pasajero con fecha de nacimiento reciente (bebé) marcado "Adulto" | Front solo limita a fecha pasada (`previousDateIso`); backend no valida fecha ni coherencia edad ↔ categoría. | Validar en backend: fecha pasada y edad ≤ 120. Calcular/validar categoría por edad (INFANTE < 2, NINO < 12, ADULTO_MAYOR ≥ 65). |
| 3 | Pasajero agregado | OK | — |
| 4 | No deja pasar al pago | Botón se habilita solo con salida + tarifa + teléfono en perfil. Consecuencia de #1. | Se resuelve con #1; indicar qué falta. |
| 5 | Reseñas con 4.9 / 1.248 sin compras | Valores fijos en la versión antigua. El código actual calcula desde la API (arranca en 0). | Ya corregido; verificar versión desplegada. |
| 6 | "Escribir reseña" → error + listado con error 500 | `GET /api/ventas/resenas` y `GET /api/reservas/me` devuelven 500 (traceId). Probable desajuste entre `BD.sql` y el modelo EF en schema `Ventas`. | Revisar el log de la API con el traceId y alinear tablas/columnas. |
| 7–11 | Idioma cambia pero textos siguen en español (reseñas, compras, contacto, servicios, destinos) | Muchos textos están fijos en HTML sin `data-i18n` (reseñas.html solo tiene 1). Nombres/descripciones de destinos vienen de BD solo en español. | Añadir `data-i18n` + claves en los 4 JSON. Para contenido de BD: aceptar en español o agregar traducciones en BD. |
| 12 | Sesión se cierra sola | JWT dura 15 min y no hay renovación (ni refresh ni sliding). Al vencer → 401 → anónimo. | Renovación deslizante: reemitir cookie en requests autenticados cuando falte poco para expirar. |
| 13–14 | Al iniciar sesión queda en "Verificando…" y lleva a Reserva con error | `login.js` redirige a `wp_auth_return_url` guardado en localStorage de una visita previa a reserva; ahí falla por #1/#6. | Usar solo `returnUrl` de la URL (o expirar el guardado). Mostrar errores de reserva sin bloquear. |

---

## 9. Registro de cambios de este documento

- **2026-11-27** — Análisis inicial del código (backend, frontend, docs, configuración).
- **2026-11-27** — Copia añadida al repo en `docs/ANALISIS-WAYPATH.md`.
- **2026-11-27** — Primer arranque local OK: BD `WayPathDB` creada con sus tablas en SQL Server, API corriendo en `http://localhost:5187` desde Visual Studio (abrir `WayPath.slnx`, no la carpeta).
- **2026-11-27** — Añadida sección 8: contraste del documento de testeo con el código.
- **2026-11-27** — Error 500 en registro: la API buscaba `WayPathDB` en LocalDB pero la BD está en la instancia `ASUS_TUF`. Se creó `backend/src/WayPath.Api/appsettings.Local.json` (ignorado por Git) con la cadena `Server=ASUS_TUF;Database=WayPathDB;Integrated Security=True;...`.
