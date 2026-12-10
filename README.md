# mcmshop

Catálogo de productos de Holded a modo de tienda online para pedidos "b2b y b2c" (en cristiano: vender cositas a las delegaciones locales del MCM y/o a personitas normales)

Holded es la única fuente de verdad: catálogo, stock, contactos y pedidos. El portal no
tiene base de datos propia y el panel de administración es el propio Holded.

## Documentación

| Documento | Qué contiene |
|---|---|
| [`PUESTA_EN_MARCHA.md`](./PUESTA_EN_MARCHA.md) | **Empieza por aquí.** Qué hay que configurar en Holded, Google, Resend, Vercel y Redsys |
| [`HALLAZGOS.md`](./HALLAZGOS.md) | Cómo se comporta de verdad la API de Holded, comprobado contra datos reales |
| [`PRIMEROS_PASOS.md`](./PRIMEROS_PASOS.md) | Brief original del proyecto (es el punto de partida: donde difiera del código, manda el código y `PUESTA_EN_MARCHA.md`) |
| [`design.md`](./design.md) | **Sistema de diseño**, compartido con las otras tres apps MCM. Léelo antes de tocar nada visual |
| [`design-plans/`](./design-plans/) | Deuda de diseño, en planes numerados y ejecutables |
| [`lyric-video/`](./lyric-video/README.md) | Proyecto aparte (Remotion): lyric video de la canción «Samaritano». No forma parte de la tienda |

## Stack

Nuxt 4 (Vue 3) y Tailwind 4, desplegado en Vercel. Sesión con Google OAuth y cookie
firmada (`jose`), validación con `zod`, pedidos y catálogo contra la API de Holded,
correo con Resend, cobro con tarjeta por Redsys y una caché en Redis (Upstash).

## Estructura

```
app/       Interfaz: páginas (catálogo, checkout, mis pedidos, eventos, pago, TPV), componentes y composables
server/    API (Nitro): catálogo, pedidos, pago Redsys, TPV, webhook de Holded, sesión; utils/ con Holded, correo, Redsys…
shared/    Código común a cliente y servidor
```

## Desarrollo

```bash
npm install
cp .env.example .env    # y rellena al menos NUXT_HOLDED_API_KEY y NUXT_SESSION_SECRET
npm run dev
```

Para ver el catálogo antes de haber etiquetado nada en Holded,
`NUXT_CATALOGO_SIN_FILTRO=true`.

### Variables de entorno

Solo los nombres; los valores van en `.env` (local) o en Vercel, nunca en el repo.
Las explicaciones están en `.env.example` y en `PUESTA_EN_MARCHA.md`.

| Variable | Para qué |
|---|---|
| `NUXT_HOLDED_API_KEY` | API de Holded (obligatoria) |
| `NUXT_SESSION_SECRET` | Firma de la cookie de sesión (obligatoria) |
| `NUXT_GOOGLE_CLIENT_ID`, `NUXT_GOOGLE_CLIENT_SECRET` | Entrar con Google |
| `NUXT_WEBHOOK_SECRET` | Clave en la URL del webhook de Holded |
| `NUXT_WAREHOUSE_ID` | Almacén del que se lee el stock |
| `NUXT_RESEND_API_KEY`, `NUXT_CORREO_REMITENTE`, `NUXT_CORREO_EQUIPO` | Correo saliente |
| `NUXT_APROBAR_PEDIDOS` | Aprobar el pedido al crearlo (por defecto queda en borrador) |
| `NUXT_CATALOGO_SIN_FILTRO` | Salta el filtro por etiqueta `b2b`/`b2c` (solo para probar) |
| `NUXT_PUBLIC_SITE_URL` | URL pública, para los enlaces de los correos y el callback de Google |
| `NUXT_REDSYS_COMERCIO`, `NUXT_REDSYS_TERMINAL`, `NUXT_REDSYS_CLAVE`, `NUXT_REDSYS_ENTORNO` | TPV Virtual de Redsys (clave de pruebas y de producción distintas) |
| `NUXT_TPV_CLAVE`, `NUXT_TPV_LIBRE`, `NUXT_TPV_CONTACTO_GENERICO` | TPV del equipo (`/tpv`) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (o `KV_REST_API_URL`, `KV_REST_API_TOKEN`) | Redis compartido en Vercel |

> `NUXT_TPV_*` y las de Redis no están aún en `.env.example`; salen de `nuxt.config.ts` y `server/plugins/almacen.ts`.

```bash
npm run build        # build de producción
npx nuxi typecheck   # comprobación de tipos
```
