# Hallazgos sobre los datos reales de Holded

Reconocimiento de solo lectura contra la API v2, 9 de agosto de 2026.
Cierra la sección 10 de `PRIMEROS_PASOS.md`. Las conclusiones aquí **corrigen** varias
suposiciones del brief original.

## Resumen ejecutivo

| Pendiente del brief | Estado |
|---|---|
| ¿Tallas como `variants` o productos sueltos? | ✅ Son `variants`. **No hace falta migración** |
| ¿Existen los tags `b2b` / `b2c`? | ❌ **No existen.** Bloqueante para el catálogo |
| ¿Imágenes binario o URL? | ✅ **URL pública**, con 5 tamaños. Sin proxy |
| Inventariar catálogo | ✅ 18 productos, 49 variantes, 2 almacenes |
| Límites de la API | ⏭️ Descartado por decisión del equipo |
| Crear `sales_channel` propio | ⚠️ **No conviene** (ver abajo) |
| Webhooks | ✅ Se pueden crear por API (`POST /api/v2/webhooks`) |

## Autenticación

`Authorization: Bearer <API_KEY>`, base `https://api.holded.com`, prefijo `/api/v2`.
Paginación con `?cursor=` + `?limit=` (máx. 100); la respuesta trae `{ cursor, has_more }`.
Ojo: el campo es `cursor`, **no** `next_cursor`.

## Catálogo: 18 productos

8 `simple`, 10 `variants`, 49 variantes en total. Todos con `for_sale: true`.

### 1. Las tallas son variantes, pero no están estructuradas

Buena noticia: no hay que migrar nada, ya es `kind: "variants"`.

Mala noticia: **las 49 variantes tienen `options: []` vacío y no tienen nombre.**
El color y la talla solo existen dentro de cadenas de texto, y cada producto usa un
convenio distinto:

| Producto | Dónde vive la etiqueta | Ejemplo | Eje real |
|---|---|---|---|
| Camisetas M+C (22) | `barcode` | `Camiseta M+C Azul Royal XL` | color + talla |
| Sudaderas M+C (4) | `barcode` | `Sudadera M+C Talla S` | talla |
| Sudaderas LC (6) | `barcode` | `Sudadera LC Naranja S` | color + talla |
| Pañuelos MCM (4) | `barcode` | `Pañuelo COM Verde` | tipo/color, **sin talla** |
| Cuelga móviles (2) | `sku` (barcode vacío) | `BLANCO`, `ROJO` | color |
| Guías del COM (2) | `sku` (barcode vacío) | `CONOC. I`, `CRECIM. III` | edición |
| Chapas Antiguas (3) | `sku` | `CHAP-AMA`, `CHAP-VER` | color codificado |
| Libros Estatutos (2) | `sku` | `EST-OLD`, `EST-NEW` | edición |

Consecuencias para el portal:

- El selector no puede ser siempre "talla". El eje de variación **cambia según el producto**.
- El `sku` **no es identificador único**: las 6 variantes de Sudaderas LC comparten `SUD-LC`.
  Hay que usar el `id` de variante como clave, siempre.
- Los SKU están truncados de forma inconsistente (`CAM-MC-Gran-M` = Granate,
  `CAM-MC-Morad-XL` vs `CAM-MC-Morado-L`). El `barcode` es la fuente fiable cuando existe.

**Enfoque elegido:** un resolvedor de etiqueta con cadena de respaldo
`barcode` → `sku` → `"Opción N"`, más una normalización de tallas conocidas
(S/M/L/XL/XXL) para que los productos que sí tienen tallas muestren un selector de tallas
de verdad, y el resto muestre un selector genérico de opción. Degrada sin romperse: una
variante que no encaje en ningún patrón se muestra con su etiqueta cruda en lugar de fallar.

### 2. Los tags `b2b` / `b2c` no existen

Tags actualmente en uso en productos: `camisetasmc` (2), `panuelos` (1). Y nada más:
**15 de 18 productos no tienen ningún tag.**

Además `for_sale: true` está en los 18, así que ese campo no sirve para separar lo vendible
de lo interno. Y hay claramente cosas que no deberían salir en una tienda:

- `Bolsas de plástico`, `Bolsa de imperdibles`, `Bolsa de cintas rojas (pequeñas)` — material interno
- `Pañuelos OLD`, `Guías del COM - OLD` — descatalogados
- `Camisetas Random` — sin definir

**Esto es bloqueante para el catálogo público** y solo se resuelve etiquetando en Holded.

### 3. Precios: solo 6 de 18 productos tienen precio utilizable

Confirmado que el campo `price` **es** la "Tarifa principal" del panel. El array `rates`
contiene las otras dos tarifas (`Gratis`, `Coste real`), que por decisión del equipo se ignoran.

Con precio real: Camisetas M+C (4,00), Sudaderas M+C (12,00), Pañuelos MCM (2,00).
A cero: Sudaderas LC, Cuelga móviles. Sin precio (`null`): los 8 `simple` y otros 5.

**12 productos no se pueden vender hoy** porque no tienen precio.

### 4. Ningún producto tiene impuestos configurados

Los 18 tienen `taxes: []`. Como la API guarda las líneas tal y como se envían, hay que
decidir explícitamente qué IVA lleva cada línea del pedido — o confirmar que la actividad
está exenta y enviarlo sin impuestos, que es lo que refleja el catálogo actual.

### 5. Imágenes: URLs públicas, sin proxy

`GET /api/v2/products/{id}/images` devuelve JSON con URLs de Google Cloud Storage
(bucket `public-permanent`) en 5 tamaños: `original`, `large` (1280), `medium` (600),
`small` (250), `thumbnail` (65). Se pasan directas a `@nuxt/image`.

Cobertura: 16 de 18 productos tienen al menos una foto. Sin foto: `Guías del COM`,
`Cruces Laicos`.

## Contactos: 153

Por tipo: 120 `supplier`, 23 sin tipo, 6 `lead`, 4 `client`. 48 con email.

### El tag `mcmlocal` ya identifica a las delegaciones

10 contactos lo llevan, y son exactamente las delegaciones:

Caravaca, Quintanar, Onda, Vila-real, Burriana, Castellón, L'Alcora, Espinardo,
Villacañas, Zaragoza.

Esto resuelve la sección 6 del brief sin inventar nada: si un usuario entra con Google y su
contacto lleva el tag `mcmlocal`, se le propone modo B2B. El modo lo sigue eligiendo el
usuario, pero el valor por defecto sale de un dato real.

**Dos incidencias de datos encontradas:**

1. `MCM Quintanar` tiene el email `quintanar@movilmientoconsolacion.com` —
   dominio mal escrito (`movilmiento`). Con ese dato, el login de Google de Quintanar
   nunca casaría con su contacto.
2. `MCM Zaragoza` no tiene email, así que tampoco se puede resolver por login.

### Búsqueda de contacto por email: disponible

`GET /api/v2/contacts?email=<exacto>` filtra por email exacto. Es lo que necesita el
checkout. (Existe además `/api/v2/contacts/search`.)

Ningún contacto tiene el campo `rate` asignado, lo que es coherente con la decisión de
usar siempre la Tarifa principal.

## Almacenes, canales y numeración

**Almacenes (2):** `ECE Castellón` (por defecto) y `ECE Madrid`.
El stock se lleva por almacén, así que hay que decidir de cuál tira el portal.

**Canales de venta (8):** aquí el brief se equivoca. Los canales no marcan el origen de la
venta, sino la **cuenta contable por línea de producto**: `Camisetas MC` → 70800002,
`Pañuelos MCM` → 70800001, `Sudaderas MC` → 70800003, `Guías del COM` → 70000004.

Usar `sales_channel_id` para marcar "viene del portal", como propone el brief, **rompería
esa separación contable**. Alternativa recomendada: etiquetar el pedido con un tag
(`tienda-web`) y/o darle una serie de numeración propia.

**Numeración de pedidos:** una sola serie, `Línea SO`, formato `PED-MAT-[YY]-%%`,
con `last: 7`. Es decir, 7 pedidos de venta históricos: el volumen es pequeño y una serie
propia para el portal deja el histórico limpio desde el día uno.

## Pedidos: cómo se escriben las líneas

Comprobado contra los 7 pedidos históricos reales, no sólo contra el esquema.

### Tres correcciones al brief

1. **El array de líneas se llama `items` al escribir y `lines` al leer.** La misma
   entidad, dos nombres según la dirección. Fácil de no ver hasta que falla.

2. **`shipping` no es un tipo de línea válido.** El brief afirmaba lo contrario
   ("es un tipo de línea nativo, corrige una decisión anterior"). En la v2 el enum de
   `type` acepta sólo `product`, `service` y `title` — en pedidos, facturas,
   presupuestos y albaranes por igual. El transporte tiene que ir como `service`.

3. **`price` es numérico** en la petición, aunque en las respuestas venga como cadena
   con coma decimal.

### Cómo se pide una variante concreta: la almohadilla

**Éste es el hallazgo importante, y cuesta encontrarlo.** El endpoint de pedidos no
documenta ninguna forma de indicar la variante, y el campo obvio no funciona. La
solución es meter la variante **dentro del propio `product_id`**, separada por una
almohadilla:

```json
{ "type": "product", "product_id": "<idProducto>#<idVariante>", "units": 2 }
```

Es una sintaxis que la API sólo documenta para los `pack_items` de un producto, pero
funciona igual en las líneas de un pedido.

Comprobado enviando **las cuatro formas posibles en un mismo pedido** y leyendo qué
guardaba Holded en cada línea:

| Lo que se envió | `variant_id` guardado | `sku` guardado |
|---|---|---|
| `product_id: "PROD#VAR"` | ✅ **el correcto** | ✅ `PAN-MIC` (el de la variante) |
| `product_id: PROD` + `variant_id: VAR` | ❌ `null` | ❌ `PAN-` (el del padre) |
| `product_id: PROD` + `variantId: VAR` | ❌ `null` | ❌ `PAN-` |
| `product_id: PROD` + `variant: VAR` | ❌ `null` | ❌ `PAN-` |

Con la almohadilla, además, Holded **resuelve solo el SKU correcto** de la variante.
Sin ella pisa el `sku` de la línea con el del producto padre, y entonces no queda
ningún campo estructurado que diga qué talla se pidió.

La etiqueta legible se sigue mandando en `description` (`"Azul Royal · XL"`), pero ya
no como parche: es lo que el equipo lee de un vistazo al preparar el pedido, igual que
cuando lo escriben a mano.

### Otras dos cosas que sólo se ven creando un pedido

| Qué se envió | Qué guardó Holded |
|---|---|
| `tags: ["tienda-web"]` | `"tiendaweb"` — elimina los guiones |
| (nada) | `draft: true`, `document_number: null` |

El pedido nace en borrador y sin número, mientras que los que hace el equipo a mano
están aprobados con número (`PED-MAT-26-06`). El número se asigna con
`POST /sales-orders/{id}/approve`. El portal lo deja en borrador por defecto —el
formulario es público y la numeración consumida no se recupera— y se cambia con
`NUXT_APROBAR_PEDIDOS=true`.

Nota aparte: el `sku` no sirve como identificador único aunque se resuelva bien. Las 6
variantes de Sudaderas LC comparten `SUD-LC`.

### Foto por color, sin duplicar productos

Las imágenes tienen un campo `description` que hoy está vacío en las 27 fotos del
catálogo. El portal ya lee ese campo: **si se escribe ahí el nombre del color
("Granate"), la tarjeta cambia sola a esa foto al elegir ese color.** Mientras esté
vacío, la galería funciona como una galería normal. Es la forma barata de tener
foto por color: se escribe una palabra en Holded, sin tocar código.

### El equipo ya etiqueta los pedidos

Los pedidos existentes llevan tags como `mcmlocal` y `sudaderasmc`, tanto en el
documento como en cada línea. Marcar los pedidos del portal con un tag propio
(`tienda-web`) encaja con lo que ya se hace y evita tocar `sales_channel_id`, que
está reservado a la cuenta contable.

### Confirmado: no se aplica IVA

Los pedidos reales tienen `tax: "0"` y `taxes: []`, igual que el catálogo. El portal
enviará las líneas sin impuestos, salvo indicación contraria.

## Webhooks

`POST /api/v2/webhooks` con `{ url, events[], version, description }`. Eventos confirmados
que interesan: `product.create`, `product.update`, `product.delete`, `stock.update`,
`contact.create`, `contact.update`, `contact.delete`.

Se dejarán configurados cuando el portal esté desplegado y tenga URL pública. Requiere una
clave con permiso de escritura.

## Decisiones que necesitan al equipo

1. **Etiquetar el catálogo** con `b2b` / `b2c`. Sin esto no hay catálogo público.
2. **Poner precio** a los productos que se vayan a vender (12 sin precio hoy).
3. **IVA**: ¿exento, o hay que aplicar un tipo a las líneas?
4. **Almacén** del que tira el portal: ¿Castellón, o suma de los dos?
5. Corregir el email de MCM Quintanar y añadir el de MCM Zaragoza.

---

## Diciembre de 2026: tags heredados, contactos y cobros (tras el Congreso de Monitores)

Reconocimiento de solo lectura contra la API v2, 1 de diciembre de 2026.

### Los pedidos heredan los tags de los productos

Cada línea de un documento de Holded lleva los tags de su producto (`lines[].tags`),
y el documento lleva la unión de los de sus líneas más los que se mandan. Por eso
los pedidos del congreso llegan con `b2b`, `b2c`, `camisetasmc`, `dropsmcm`… además
de los nuestros (`tpv`, `pagoefectivo`, `cobrado`…).

- Al crear (`POST /sales-orders`) **no hay forma de mandar las líneas sin tags**: el
  esquema no tiene `tags` por línea y los copia Holded de la ficha del producto.
- Se podría intentar quitarlos después con `PUT /sales-orders/{id}`, pero ese PUT
  es un **reemplazo completo** (lo que no se manda se borra, incluidas las líneas),
  y no se ha podido probar sin tocar datos reales. **No está implementado.**
- Lo que sí está bajo nuestro control: que los tags de producto sean pocos y
  digan algo. Por eso `silentmerch` deja de contar como drop: un drop es `dropsmcm`.
  **Falta quitar a mano el tag `silentmerch` de «Camisetas chulas» en Holded**; si
  no, seguirá apareciendo en los pedidos (aunque la tienda ya no lo use).
- Si `b2b`/`b2c` estorban en los pedidos, la alternativa es dejar de usar tags para
  decidir quién ve qué (por ejemplo, una lista de productos en la propia tienda).
  Es un cambio de criterio, no un arreglo: hay que decidirlo.

### Cobros: qué se puede dejar cerrado desde la tienda y qué no

> **Corregido el 1 de diciembre.** Una primera lectura decía que la API no podía
> crear tickets ni registrar cobros. Sí puede: `POST /sales-receipts` crea el ticket
> y `POST /sales-receipts/{id}/payments` (`amount`, `date`, `treasury_id`) lo cobra
> en la cuenta de tesorería que se diga. Lo que **no** hay es «Convertir» un pedido:
> el ticket se crea aparte con sus líneas y se intenta colgar del pedido con
> `from: { id, doc_type: 'salesorder' }`, que es lo que deja Holded al convertir a
> mano (no está documentado para crear; si se rechaza, se crea sin él).

Modelo, copiado de lo que el equipo hizo a mano con los drops del congreso (ticket
de «Ana Crack Ayora», nº 059): ticket **en borrador y sin número**, `from` → el
pedido, nota «Pedido de venta #», cobro por el total en **AJMCM Central - Caja
efectivo** (`6658aa9437a59c8bde093f2b`), y el pedido queda «completado».

**Probado contra Holded el 1 de diciembre y descartado.** El ticket se crea y se
cobra bien en la caja de efectivo, pero **no hay forma de enlazarlo al pedido** por
la API: no existe «Convertir» y el campo `from` se ignora (probado con cinco nombres
de campo distintos; los tickets de prueba se borraron). Un ticket suelto, sin el
vínculo con su pedido, es más lío que hacerlo a mano, así que **la tienda no crea
tickets**: el equipo sigue usando «Convertir» en Holded, que deja el ticket colgado
del pedido y el pedido completado. Si algún día la API permite convertir, el
código de la prueba está en el historial de git (`server/utils/ticket.ts`).

| Forma de pago | ¿Se cierra solo? | Por qué |
|---|---|---|
| **Efectivo, drops (TPV)** | Se podría, pero **no**: la API no enlaza el ticket al pedido | «Convertir» a mano y cobrar en la Caja efectivo. |
| **Efectivo, camisetas de monitores** | No, a propósito | Se venden sin nombre y se juntan en un ticket a mano. |
| **Bizum** | No | Hay que ver el movimiento en el banco y conciliarlo. |
| **Datáfono** | No | El banco liquida al día siguiente (o en lotes, con comisión). |
| **Tarjeta online (Redsys)** | No (todavía) | Llega `cobrado` con la referencia de Redsys en la nota, pero el dinero entra al día siguiente y agrupado: el cobro se vincula al conciliar. |

