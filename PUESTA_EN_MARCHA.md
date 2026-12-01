# Puesta en marcha

Todo lo que hay que hacer para que la tienda esté en producción, ordenado por lo que
bloquea a lo que puede esperar. Lo que está hecho en código no aparece aquí; esto es
la lista de lo que necesita una persona con acceso a Holded, Google o el banco.

---

## 1. Bloqueante: etiquetar el catálogo en Holded

**Sin esto la tienda sale vacía.** Es intencionado: que un producto aparezca a la venta
tiene que ser una decisión explícita, no lo que pasa por defecto.

En cada producto que quieras vender, añade el tag:

- `b2b` → lo ven las delegaciones
- `b2c` → lo ven los particulares
- los dos → lo ven todos

Mayúsculas y minúsculas dan igual (`B2B`, `b2b` y ` B2B ` valen lo mismo).

### Tags opcionales: Drops MCM y reservas

- `drop001` → el producto es del **Drop 001** de los Drops MCM: tarjeta especial de
  tinta, su propia sección, **la primera** para particulares y en el puesto, y **la
  última** para delegaciones. Lleva la reserva incluida. El número dice de qué tanda
  es (`drop002`, `drop003`…) y la sección los pone del más nuevo al más antiguo.
  - El nombre del drop puede ir pegado al tag: `drop001-esenciales` (Holded lo guarda
    como `drop001esenciales`) sale como **Drop 001 · Esenciales**. Una sola palabra.
  - Si el tag no lo trae, se usa el de `NOMBRES_DROP` en `shared/utils/categorias.ts`
    (hoy, `001` → Esenciales).
  - `drop` a secas también vale: es un drop sin número.
  - `silentmerch`, el nombre antiguo, se sigue entendiendo como **Drop 001**, así que
    no hace falta reetiquetar nada para el cambio de nombre. Lo que sí conviene
    revisar en Holded es si algún **nombre o descripción de producto** dice todavía
    "Silent Merch": eso lo escribe Holded, no la tienda.
- `reserva` → se puede pedir aunque no haya stock. En vez de "Sin stock" sale
  **Reserva** ("Pagas ahora, te avisamos cuando llegue"). El pedido entra en Holded con
  el tag `reserva` y cada línea reservada lleva `RESERVA · talla` en la descripción,
  para saber qué encargar. Plazo que se promete: 2 meses como mucho
  (`PLAZO_RESERVA` en `shared/utils/categorias.ts`).

Con reservas en el carrito aparece un enlace discreto, "Prefiero pagar más adelante",
que crea el pedido con `pago-pendiente`. En el puesto no se ofrece: ahí se paga en el
momento, y lo reservado pide un teléfono o correo para avisar.

Las categorías salen del nombre (pañuelos, camisetas, sudaderas, otros). Arriba, en los
chips para filtrar, camisetas y sudaderas van separadas; abajo, en las secciones, van
juntas en **Camisetas y sudaderas**. El orden de las secciones:

- Particulares (y el puesto): Drops MCM → camisetas y sudaderas → pañuelos → otros.
- Delegaciones: pañuelos → camisetas y sudaderas → otros → Drops MCM.

Mientras pruebas, `NUXT_CATALOGO_SIN_FILTRO=true` se salta el filtro y muestra todo.
**En producción tiene que quedar en `false`.**

### Precios

Un producto sin tarifa principal, o con la tarifa a 0, **se muestra como Gratis**.
Eso es a propósito para poder regalar cosas, pero revisa la lista: hoy hay 10 productos
activos sin precio y algunos son casi seguro un descuido, no un regalo.

Están en `/api/catalogo` bajo `diagnostico.avisos`.

### Fotos por color (opcional, pero barato y se nota)

El portal ya lee la **descripción de cada imagen** en Holded. Si escribes ahí el nombre
del color (`Granate`, `Azul Royal`), la tarjeta cambia sola a esa foto cuando alguien
elige ese color. Hoy las 27 descripciones están vacías, así que no hace nada.

### Rótulos de variante

Las variantes no tienen datos estructurados: el color y la talla se leen del `barcode`.
El convenio actual (`Camiseta M+C Azul Royal XL`) funciona perfecto y **no hay que
tocarlo**. Sólo si algún día pones a la venta las Guías, Chapas o Estatutos, dales un
`barcode` legible en vez de dejarlos con el SKU (`EST-OLD` se ve tal cual).

### Datos a corregir

- **MCM Quintanar** tiene el correo `quintanar@movilmientoconsolacion.com` — el dominio
  está mal escrito, así que su login de Google nunca casaría con su contacto.
- **MCM Zaragoza** no tiene email: no se le puede resolver el contacto por login.
- **MCM Nules, MCM Benicarló-Vinaròs y MCM Madrid** no salen en el selector de MCM
  Locales (comprobado el 24/11/2026 contra la tienda en producción). O no existe su
  contacto en Holded, o existe sin el tag `mcmlocal`. En los dos casos se arregla en
  Holded: crear el contacto (con su correo y dirección) y ponerle el tag. Tarda hasta
  una hora en aparecer, que es lo que dura la caché de la lista.
- Queda un **pedido de prueba** que hay que borrar: `6a7903a0aad33d885005a320`
  (MCM Castellón, 4,00 €, nota "PEDIDO DE PRUEBA — borrar").

---

## 2. Bloqueante: variables de entorno

Copia `.env.example` a `.env` en local, y mételas en Vercel para producción.

### Holded

`NUXT_HOLDED_API_KEY` — Holded → Configuración → Desarrolladores → API.

Permisos mínimos que necesita el portal:

| Permiso | Para qué |
|---|---|
| `inventory:products.read` | catálogo, stock e imágenes |
| `contacts:contacts.read` | buscar el contacto por email |
| `contacts:contacts.write` | crear el contacto si no existe |
| `sales:orders.read` | página de "Mis pedidos" y el PDF |
| `sales:orders.write` | crear el pedido |
| `developers:webhooks.write` | registrar los webhooks (sólo una vez) |

### Sesión

`NUXT_SESSION_SECRET` — cadena aleatoria larga, mínimo 32 caracteres:

```
openssl rand -base64 48
```

### Webhook

`NUXT_WEBHOOK_SECRET` — otra cadena aleatoria. Holded **no firma** sus webhooks, así
que este secreto en la URL es la única protección contra que alguien envenene la caché.

### Almacén

`NUXT_WAREHOUSE_ID` — de qué almacén sale el stock. Vacío = suma de todos.

- ECE Castellón: `63e1a26d17932443220d4e95`
- ECE Madrid: `677a68306cb5ce3b380b7496`

> Aparece un tercer almacén (`677a67deda196cb92708d293`) en los datos de stock que no
> está en la lista de almacenes. Todo su stock es 0. Probablemente esté archivado.

---

## 3. Bloqueante: Google OAuth

El login está escrito pero **no se ha podido probar** porque hace falta el client ID.

1. Entra en <https://console.cloud.google.com/> → crea un proyecto (o usa el que ya tengáis).
2. **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo: **Externo**.
   - Nombre de la app, correo de soporte y datos de contacto.
   - Ámbitos: sólo `openid`, `email` y `profile`. Con eso no hace falta verificación de
     Google, que es lo que se llevaría semanas.
   - Si la dejas en modo *Testing*, sólo entran los correos que añadas a mano. Para
     abrirla a todo el mundo hay que **publicarla**.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**:
   - Orígenes autorizados: `https://TU-DOMINIO`
   - **URI de redirección autorizada**: `https://TU-DOMINIO/auth/google/callback`
     (exacta, con la barra y sin barra final; es el error más común)
   - Para local, añade también `http://localhost:3000/auth/google/callback`
4. Copia el ID y el secreto a `NUXT_GOOGLE_CLIENT_ID` y `NUXT_GOOGLE_CLIENT_SECRET`.
5. `NUXT_PUBLIC_SITE_URL` tiene que coincidir **exactamente** con el dominio de la URI
   de redirección, porque el callback se construye a partir de ella.

Recuerda: el login es **opcional** en todo el portal. Sirve para precargar datos y ver
el histórico, no para dejar pedir.

---

## 4. Correos (Resend)

1. Crea la cuenta en <https://resend.com> y **verifica el dominio**
   `movimientoconsolacion.com` (registros DNS que te da Resend: SPF y DKIM).
   Sin dominio verificado sólo se puede enviar a tu propia dirección.
2. Crea una API key → `NUXT_RESEND_API_KEY`.
3. `NUXT_CORREO_REMITENTE` → p. ej. `Tienda MCM <tienda@movimientoconsolacion.com>`.
   Tiene que estar en el dominio verificado.
4. `NUXT_CORREO_EQUIPO` → dónde queréis recibir el aviso de pedido nuevo.

Si Resend no está configurado, el portal **no falla**: crea el pedido igual y deja un
aviso en el log. Los correos nunca tumban una venta.

---

## 5. Desplegar en Vercel

1. Conecta el repositorio. Nuxt se detecta solo, no hay que configurar comandos.
2. Mete todas las variables de entorno del punto 2, 3 y 4.
3. **Bloqueante para cobrar con tarjeta: Redis compartido.** El carrito de un pago
   con tarjeta se guarda al mandar al cliente al banco y se lee cuando el banco
   avisa de que ha cobrado. En Vercel esas dos peticiones pueden caer en
   instancias distintas, y sin almacén compartido la segunda no encuentra nada:
   **el cliente paga y no se crea el pedido.** Lo mismo con la idempotencia de
   pedidos y el límite por IP.

   Vercel → proyecto → **Storage** → conectar **Upstash Redis** (Marketplace, plan
   gratuito de sobra) → redesplegar. Mete solas `KV_REST_API_URL` y
   `KV_REST_API_TOKEN`, y `server/plugins/almacen.ts` las coge sin tocar nada. Sin
   ellas, en Vercel sale en el log `[almacen] Sin Redis compartido`.

### Webhooks de Holded (después del despliegue, necesita la URL pública)

```
POST https://api.holded.com/api/v2/webhooks
Authorization: Bearer <API_KEY>

{
  "url": "https://TU-DOMINIO/api/webhooks/holded?clave=<NUXT_WEBHOOK_SECRET>",
  "events": ["product.create", "product.update", "product.delete", "stock.update"],
  "version": "v1",
  "description": "Tienda MCM — invalidar caché del catálogo"
}
```

Comprobado que funciona: con la clave mal da 401, un evento de factura no invalida nada
y `stock.update` sí invalida.

### Cron de resync (recomendado)

Red de seguridad por si se pierde un webhook. En `vercel.json`, cada 30 minutos, que
llame al endpoint del webhook con un evento `product.update`. Hoy la caché ya caduca
sola a los 5 minutos, así que esto es opcional de verdad.

---

## 6. Redsys — TPV Virtual de Banco Sabadell

**El código está escrito y funcionando.** Sólo faltan las credenciales: en cuanto las
metas en las variables de entorno, se puede cobrar.

### Lo que tienes que pedirle a Sabadell

Pídelo todo de una vez, que si no son tres correos:

| Dato | Qué es | Variable |
|---|---|---|
| **Número de comercio (FUC)** | 9 dígitos | `NUXT_REDSYS_COMERCIO` |
| **Número de terminal** | normalmente `001` | `NUXT_REDSYS_TERMINAL` |
| **Clave secreta de firma SHA-256** | cadena en base64 | `NUXT_REDSYS_CLAVE` |

Y además, **dilo explícitamente en el correo**:

1. Que quieres **acceso al entorno de pruebas** además del de producción.
   **Son dos claves distintas** — usar la de producción contra el entorno de pruebas
   falla con un error de firma que no dice por qué, y se pierde media tarde ahí.
2. Que el terminal tenga activada la **notificación online** (URL de comercio /
   `Ds_Merchant_MerchantURL`). Sin ella no os enteráis de un pago si el cliente cierra
   la pestaña al terminar, que pasa constantemente.
3. Que el terminal admita **HMAC_SHA256_V1** (es el estándar actual; si os dan uno
   configurado en SHA-1 antiguo, que lo cambien).

Cuando las tengas: `NUXT_REDSYS_ENTORNO=pruebas` primero, y sólo `produccion` cuando
hayas hecho una compra de prueba entera.

### Cómo probarlo sin pagar de verdad

Con `NUXT_REDSYS_ENTORNO=pruebas` el portal apunta a
`https://sis-t.redsys.es:25443/sis/realizarPago`, que es el entorno de pruebas de
Redsys: **no hay dinero real, no hay cargos, no hay tarjetas reales**. Puedes pagar
mil veces sin que se mueva un céntimo.

Ahí se paga con las **tarjetas de prueba** que da Redsys. Los valores habituales:

| Campo | Valor |
|---|---|
| Número | `4548 8120 4940 0004` |
| Caducidad | cualquier fecha futura (p. ej. `12/34`) |
| CVV | `123` |
| Clave de autenticación (3DS) | `123456` |

> Estos valores los publica Redsys y **los cambia de vez en cuando**. Si esa tarjeta
> te da error, pide a Sabadell la ficha de tarjetas de prueba vigente en lugar de
> pelearte con ella: no es un fallo del código.

Para forzar un **rechazo** y comprobar que la vuelta KO funciona, usa un importe cuyos
últimos dígitos correspondan a un código de error, o simplemente mete un CVV
equivocado. Interesa probar los dos caminos, no sólo el feliz.

**El problema del `localhost`:** la notificación la manda Redsys **a tu servidor**, no
el navegador, así que apuntando a `http://localhost:3000` nunca llega. Para probar en
local hace falta un túnel público:

```bash
npx untun@latest tunnel http://localhost:3000
# y pon NUXT_PUBLIC_SITE_URL con la URL https que te dé
```

O más simple: prueba directamente sobre el despliegue de vista previa de Vercel, que ya
tiene URL pública.

### Cómo está montado

Dos endpoints:

- `POST /api/pago/iniciar` — recalcula el importe **en el servidor** releyendo el
  catálogo (para que nadie pague 1 céntimo por una sudadera editando la petición),
  guarda el pedido pendiente y devuelve el formulario firmado para Redsys.
- `POST /api/pago/notificacion` — verifica la firma y, sólo si el banco confirma el
  cobro, crea el pedido en Holded ya marcado como cobrado.

**El pedido se crea al cobrar, no antes.** Así, quien abandona el TPV a medias no deja
un pedido fantasma en el ERP, y quien paga tiene su pedido guardado con la referencia
de autorización aunque Holded fallase en ese momento. La notificación es idempotente:
Redsys reintenta si no recibe un 200, y un reintento no crea un segundo pedido.

También se comprueba que el importe cobrado coincida con el preparado. Si no cuadra,
**no se crea el pedido** y queda registrado en el log: es mejor una llamada del equipo
que un documento con un importe que nadie sabe de dónde sale.

### Aviso técnico

Redsys deriva la clave de firma con **3DES**, que no existe en runtime edge. En Vercel
el preset por defecto despliega funciones Node, así que funciona tal cual. Lo que **no**
se puede hacer es cambiar el proyecto al preset `vercel-edge` sin sacar antes las rutas
de `/api/pago/`.

---

## 6 bis. Eventos presenciales y TPV

Hay dos formas de vender en un evento, y se pueden usar a la vez:

### a) Cada persona pide desde su móvil

1. **Dar de alta el evento** en `shared/utils/eventos.ts`: id, nombre, lugar, fechas
   (`desde`/`hasta`, incluidas), si se quiere que se vea antes `publicarDesde`, y
   `datafono: true` si en el puesto hay datáfono físico. Se
   puede editar desde GitHub en el navegador; al guardar en `main` se publica solo.
   Pasado `hasta` se apaga solo.
2. Mientras está publicado, sale **destacado arriba del todo en la bienvenida**
   ("Estoy en el Congreso de Monitores"), y a quien ya conocía la tienda se le ofrece
   en una franja del catálogo. También vale un QR a `/evento/<id>`.
3. La persona elige, pone **nombre y localidad** (un solo campo, sin correo; si entra
   con Google se guarda también en su cuenta) y elige efectivo, Bizum o tarjeta. Con
   `datafono: true`, "tarjeta" es pasarla por el datáfono en el puesto; sin él, pago
   online por Redsys desde el móvil.
4. Le sale un **tique con número** (Nº 023) que enseña en el puesto: qué lleva,
   cuánto y cómo paga, con un sello de **PAGADO** o **A COBRAR** y una franja "en vivo"
   con la hora corriendo, para distinguirlo de una captura. Queda guardado en su
   móvil (`/tique`, o "Mis pedidos" en la franja de arriba).

### b) El equipo apunta ventas en el TPV (`/tpv`)

Para la caja del puesto, o para un pedido que entra por teléfono:

- **Acceso, ahora mismo abierto sin clave** (`NUXT_TPV_LIBRE=true` en Vercel), por
  decisión del equipo para los primeros eventos. **Para cerrarlo:** borra
  `NUXT_TPV_LIBRE` en Vercel y redespliega; entonces pide la clave de
  `NUXT_TPV_CLAVE`, que sigue puesta. Cada dispositivo la mete una vez y queda dentro
  30 días ("Salir del TPV" en el resumen de ventas para un móvil prestado).
- **QR para pedir desde el móvil:** botón "QR" arriba. Enseña el QR del evento elegido
  en pantalla, lo copia como enlace o abre un **cartel A4 listo para imprimir**.
  Lleva a `/evento/<id>`, que deja ese móvil comprando en el evento.
- Arriba se elige el **evento** o "Sin evento" (y entonces si entra por teléfono u otro).
- Tocar producto → talla/color → (nombre) → **Registrar venta**. Pago: efectivo,
  Bizum, tarjeta (datáfono) o "paga luego". Entrega: se lo lleva o reservado. Si se
  vende algo sin stock, pasa solo a reservado.
- El botón de arriba a la derecha suma lo apuntado hoy **en ese dispositivo** por
  forma de pago, para cuadrar la caja.

### En Holded

Todo pedido de evento o de TPV lleva el número del tique en la descripción
(`Congreso de Monitores · nº 023 · Marta (Vila-real)`) y estas etiquetas (Holded
quita los guiones):

| Etiqueta | Cuándo |
|---|---|
| `tiendaweb` | Pedido hecho desde la web (también el del móvil en un evento) |
| `ventapresencial` | Apuntado en el TPV en un evento o en mano (lo de teléfono no) |
| `evento` + `evento<id>` | Vendido en un evento |
| `canaltelefono` / `canalotro` | TPV sin evento |
| `pagoefectivo`, `pagobizum`, `pagodatafono`, `pagotarjeta`, `pagopendiente` | Cómo paga (`pagotarjeta` es online por Redsys; `pagodatafono`, la tarjeta en el puesto) |
| `cobrado` / `sincobrar` | Si ya está cobrado (tarjeta web, o lo marca el TPV) |
| `entregado` / `reservado` | Sólo TPV: si se lo ha llevado |

**Drops MCM y reservas en la web:**

- Los drops se **pagan al reservarlos** (tarjeta por defecto; también Bizum o
  transferencia). No hay «pagar más adelante» si el carrito lleva un drop.
- **Envío estimado:** se escribe en Holded, en la descripción del producto, en una
  línea propia: `Envío estimado: Final diciembre 2026`. La tienda la quita de la
  descripción y la enseña aparte (tarjeta, checkout, correo y nota del pedido). Si
  no hay línea, usa la fecha del drop en `shared/utils/categorias.ts` (`DROPS`), y
  si tampoco, «en 2 meses como mucho».
- **Pedidos personales:** sólo Transporte Consolación (la mensajería, por ahora,
  sólo delegaciones). Primera opción: **«Enviar a través de mi MCM Local»**, que
  quita la dirección; el pedido lleva el tag `entregamcmlocal` y la MCM Local en la
  nota y en la descripción.
- **Teléfono:** con la sesión de Google iniciada, el que se escribe se recuerda
  (en Redis, `mcmshop:perfiles`) y la próxima vez sale relleno. Si no hay, se usa el
  de su ficha de Holded.

**Pago con tarjeta, de punta a punta:** la tienda guarda el carrito, el banco cobra
y avisa a `/api/pago/notificacion` (firmado), y **sólo entonces** se crea el pedido
en Holded con `pagotarjeta` + `cobrado` y la referencia del banco en la nota. Si el
banco avisa dos veces, no se duplica; una firma falsa se rechaza. El cobro en sí se
concilia al día siguiente con la liquidación de Redsys (ver `HALLAZGOS.md`).

**A qué contacto va cada venta:**

- **TPV sin nombre ni correo** → siempre al contacto «Venta Camisetas/Sudaderas MC
  Presenciales» (`NUXT_TPV_CONTACTO_GENERICO`; ya viene puesto en el código, sólo
  hace falta la variable si se quiere cambiar).
- **Drops MCM en el TPV**: siempre con nombre; sin él no deja registrar la venta.
- **A título personal** (TPV, evento o web): se busca primero por correo, luego por
  teléfono y luego por **nombre exacto** (sin tildes ni mayúsculas; en «Marta,
  Vila-real» se busca «Marta, Vila-real» y «Marta»). Sólo se reutiliza si hay **una
  única** coincidencia; con dos contactos del mismo nombre se crea uno nuevo para
  no mezclar personas. Nunca se cuelga de una MCM Local.
- Al crear un contacto se guarda también el teléfono, para reconocerlo la próxima vez.

**Etiquetas que llegan solas de los productos.** Holded copia en cada línea, y de
ahí al pedido, los tags del producto (`b2b`, `b2c`, `camisetasmc`, `dropsmcm`…). La
API no deja crear el pedido sin ellos; ver `HALLAZGOS.md`.

**Los números son correlativos por evento** (001, 002, 003…), compartidos entre la
web y el TPV, gracias a Redis (punto 5.3). Para comprobar que Redis está conectado:
abre `/api/salud` y mira `almacenCompartido: true`. Sin Redis
cada instancia de Vercel llevaría su propia cuenta y se repetirían, así que se usa un
código de cuatro letras (`K7F2`): funciona, pero es menos cómodo de cantar en la cola.

---

## 7. Decisiones vuestras que están puestas por defecto

| Ajuste | Ahora | Qué pasa si lo cambias |
|---|---|---|
| `NUXT_APROBAR_PEDIDOS` | `false` | A `true`, los pedidos nacen aprobados y con número `PED-MAT-26-NN` en vez de en borrador. Se deja en borrador porque el formulario es público y la numeración consumida no se recupera |
| `NUXT_CATALOGO_SIN_FILTRO` | `false` | A `true` se salta el filtro `b2b`/`b2c`. Sólo para probar |
| Límite de pedidos | 5 cada 5 min por IP | En `server/api/pedidos.post.ts` |
| IVA | ninguno | Ni el catálogo ni vuestros pedidos históricos aplican impuestos. Si eso cambia, hay que mandar `taxes` explícitos en cada línea |

---

## 8. Protección de datos

En el checkout hay una casilla que enlaza vuestra política de privacidad, **marcada por
defecto** por decisión del equipo.

Un apunte para que lo sepáis, no para discutirlo: una casilla premarcada **no es
consentimiento válido** según el RGPD (hace falta un acto afirmativo). La buena noticia
es que para tramitar un pedido no hace falta consentimiento: la base legal es la
**ejecución de un contrato**, y lo que exige la ley entonces es *informar*, que es
justo lo que hace el enlace. Así que el montaje actual es defendible.

Donde sí conviene tener cuidado es si algún día se añade un "quiero recibir novedades":
**eso sí sería consentimiento y no puede ir premarcado.**

---

## 9. Lo que sigue sin estar hecho

- **Favicon, `robots.txt` y sitemap.**
- **Tests automáticos.** La verificación ha sido manual contra la API real.
- **Página de error 404 propia.**
- **Cron de resync** (punto 5).

### Pagar con tarjeta ya está en el checkout — sólo en B2B

El checkout muestra "Transferencia bancaria" o "Tarjeta, ahora mismo" únicamente en
modo delegación; en particular sigue habiendo sólo Bizum, sin selector. Al elegir
tarjeta, el botón cambia a "Pagar X € con tarjeta" y construye un formulario oculto que
se autoenvía por POST a Redsys con lo que devuelve `/api/pago/iniciar`.

**Comprobado hasta donde el entorno de desarrollo lo permite**: interceptando la
petición se ve que sale correctamente hacia
`https://sis-t.redsys.es:25443/sis/realizarPago` con los tres campos
(`Ds_SignatureVersion`, `Ds_MerchantParameters`, `Ds_Signature`) y el importe, comercio,
terminal y titular bien puestos dentro del base64. Lo único que falta por probar es la
vuelta real del banco, y para eso hacen falta las credenciales del punto 6.
