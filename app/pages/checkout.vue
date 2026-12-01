<script setup lang="ts">
import type { PagoTique, Tique } from '~/composables/useTiques'

const { lineas, totalCentimos, unidades, vacio, vaciar, hayReserva, hayDrop, plazoReserva } = useCarrito()
const { modo, delegacion, proponer } = useModo()
const { evento } = useEvento()
const { guardar: guardarTique } = useTiques()

const { data: sesion } = await useFetch('/api/sesion')

/**
 * Con la sesión iniciada, el teléfono de la última vez (o el de su ficha de
 * Holded). Se pide aparte y sin esperar: si tarda, el formulario ya está.
 */
const { data: perfil } = useLazyFetch('/api/perfil', { server: false, immediate: !!sesion.value?.autenticado })
watch(perfil, (p) => {
  if (p?.telefono && !formulario.telefono) formulario.telefono = p.telefono
})

const formulario = reactive({
  email: '',
  nombre: '',
  telefono: '',
  cif: '',
  direccion: '',
  poblacion: '',
  provincia: '',
  codigoPostal: '',
  personaContacto: '',
  notas: '',
  transporte: 'consolacion' as 'consolacion' | 'mensajeria',
  fechaLimite: '',
  // Marcada de salida por decisión del equipo. Ver la nota bajo la casilla.
  proteccionDatos: true,
  /** En el puesto, con algo reservado: un correo o un teléfono para avisar. */
  contactoReserva: '',
})

const sinFechaConcreta = ref(false)
watch(sinFechaConcreta, (v) => {
  if (v) formulario.fechaLimite = ''
})

const hoy = new Date().toISOString().slice(0, 10)

/**
 * Dirección de la MCM Local elegida en la bienvenida, si la tenemos. Marcada
 * por defecto: quien pide para su MCM Local casi siempre quiere que llegue ahí.
 */
/**
 * Pedido personal que se hace llegar a través de una MCM Local: entonces no
 * hace falta dirección, la lleva la delegación. Es la primera opción a propósito:
 * es lo más habitual y lo más barato para todos.
 */
const viaMcmLocal = ref(false)
const mcmLocalEntrega = ref('')
const { data: listaMcmLocales, pending: cargandoMcmLocales } = useLazyFetch<{
  delegaciones: Array<{ id: string; nombre: string }>
}>('/api/delegaciones', { server: false, immediate: false, key: 'checkout-delegaciones' })
watch(viaMcmLocal, (v) => {
  if (v && !listaMcmLocales.value) refreshNuxtData('checkout-delegaciones')
})
const entregaPorMcmLocal = computed(() => modo.value === 'b2c' && !evento.value && viaMcmLocal.value)

const hayDireccionMcmLocal = computed(
  () => modo.value === 'b2b' && !!delegacion.value?.direccion?.address,
)
const usarDireccionMcmLocal = ref(true)

function aplicarDireccionMcmLocal() {
  const dir = delegacion.value?.direccion
  if (!dir) return
  formulario.direccion = dir.address ?? ''
  formulario.poblacion = dir.city ?? ''
  formulario.provincia = dir.province ?? ''
  formulario.codigoPostal = dir.postal_code ?? ''
}

watch(usarDireccionMcmLocal, (v) => {
  if (v) {
    aplicarDireccionMcmLocal()
  } else {
    formulario.direccion = ''
    formulario.poblacion = ''
    formulario.provincia = ''
    formulario.codigoPostal = ''
  }
})

/**
 * Autorrelleno inicial, una sola vez con los datos ya disponibles (la sesión se
 * espera arriba, la MCM Local viene de una cookie): no es reactivo a propósito,
 * para no pisar lo que la persona edite a mano si algo cambia después.
 *
 * Prioridad del email: la cuenta de Google (identidad verificada) manda sobre
 * el correo genérico de la MCM Local.
 */
if (modo.value === 'b2b' && delegacion.value) {
  formulario.nombre = delegacion.value.nombre
  if (delegacion.value.email) formulario.email = delegacion.value.email
  if (hayDireccionMcmLocal.value) aplicarDireccionMcmLocal()
}
if (sesion.value?.autenticado) {
  formulario.email = sesion.value.email
  formulario.nombre ||= sesion.value.nombre ?? ''
}
// Su contacto es MCM Local: se propone B2B, pero si ya eligió, manda su elección.
if (sesion.value?.autenticado && sesion.value.esDelegacion) proponer('b2b')

const enviando = ref(false)
const error = ref<string | null>(null)
const pedidoHecho = ref(false)
/** El total, guardado antes de vaciar el carrito: en el puesto es lo que hay que cobrar. */
const importePedido = ref(0)
/** Si el pedido llevaba reservas, guardado también antes de vaciar. */
const pedidoConReserva = ref(false)
/** Cuándo llega lo reservado, guardado antes de vaciar el carrito. */
const plazoReservaPedido = ref('')
/** La MCM Local por la que le llega, para la confirmación. */
const mcmLocalPedido = ref('')

/**
 * Cómo se paga:
 *  - En un evento: efectivo por defecto, o Bizum o tarjeta, ahí delante.
 *  - B2C: bizum, transferencia o tarjeta, las tres a la vista.
 *  - B2B: transferencia por delante; bizum y tarjeta viven en "otros métodos".
 */
type FormaDePago = 'transferencia' | 'bizum' | 'tarjeta' | 'efectivo' | 'datafono' | 'pendiente'
function pagoPorDefecto(): FormaDePago {
  if (evento.value) return 'efectivo'
  // Particulares: tarjeta, que deja el pedido pagado y cerrado en el momento.
  return modo.value === 'b2b' ? 'transferencia' : 'tarjeta'
}
const formaDePago = ref<FormaDePago>(pagoPorDefecto())
const otrosMetodosAbierto = ref(false)
watch([modo, evento], () => {
  formaDePago.value = pagoPorDefecto()
  otrosMetodosAbierto.value = false
})

/**
 * Reservar sin pagar: existe para casos concretos, así que no es una opción
 * más entre las otras sino un enlace pequeño debajo. Lo normal es pagar.
 * En el puesto no se ofrece: ahí se paga en el momento, que es lo que se traza.
 */
// Los Drops MCM no: se pagan al reservarlos.
const puedePagarLuego = computed(() => hayReserva.value && !evento.value && !hayDrop.value)
function pagarLuego() {
  formaDePago.value = 'pendiente'
}
function pagarAhora() {
  formaDePago.value = pagoPorDefecto()
}
watch(puedePagarLuego, (v) => {
  if (!v && formaDePago.value === 'pendiente') pagarAhora()
})

/** En el puesto el contacto de la reserva es un solo campo: si lleva @, es un correo. */
const contactoReservaEsCorreo = computed(() => formulario.contactoReserva.includes('@'))

/**
 * En un puesto no hay envío: se entrega en mano. Y los pedidos personales, por
 * ahora, sólo con Transporte Consolación: la mensajería queda para delegaciones.
 */
const transporte = computed(() =>
  evento.value ? ('en-mano' as const) : modo.value === 'b2c' ? ('consolacion' as const) : formulario.transporte,
)

// Se genera una vez por carrito: si la petición se corta y se reintenta, Holded
// no acaba con dos pedidos iguales.
const claveIdempotencia = ref(crypto.randomUUID())

function datosComunes() {
  return {
    modo: modo.value,
    transporte: transporte.value,
    evento: evento.value?.id,
    fechaLimite:
      transporte.value === 'consolacion' && !sinFechaConcreta.value
        ? formulario.fechaLimite || undefined
        : undefined,
    lineas: lineas.value.map((l) => ({
      productoId: l.productoId,
      varianteId: l.varianteId,
      cantidad: l.cantidad,
    })),
    cliente: {
      email:
        formulario.email ||
        (evento.value && contactoReservaEsCorreo.value ? formulario.contactoReserva.trim() : '') ||
        undefined,
      nombre: formulario.nombre,
      telefono:
        formulario.telefono ||
        (evento.value && !contactoReservaEsCorreo.value ? formulario.contactoReserva.trim() : '') ||
        undefined,
      cif: formulario.cif || undefined,
      // En el puesto no se pide dirección, ni yendo por la MCM Local; si quedó
      // una de otra visita, no se manda.
      ...(evento.value || entregaPorMcmLocal.value
        ? {}
        : {
            direccion: formulario.direccion || undefined,
            poblacion: formulario.poblacion || undefined,
            provincia: formulario.provincia || undefined,
            codigoPostal: formulario.codigoPostal || undefined,
          }),
    },
    personaContacto: formulario.personaContacto || undefined,
    notas: formulario.notas || undefined,
    mcmLocalEntrega: entregaPorMcmLocal.value ? mcmLocalEntrega.value || undefined : undefined,
  }
}

async function enviar() {
  if (enviando.value) return
  if (entregaPorMcmLocal.value && !mcmLocalEntrega.value) {
    error.value = 'Elige tu MCM Local para que te lo hagamos llegar.'
    return
  }
  enviando.value = true
  error.value = null

  try {
    if (formaDePago.value === 'tarjeta') {
      // Redsys se paga con un formulario que se autoenvía por POST: el pedido no
      // se crea todavía en Holded, sólo cuando el banco confirme el cobro.
      const redsys = await $fetch('/api/pago/iniciar', {
        method: 'POST',
        body: { claveIdempotencia: claveIdempotencia.value, ...datosComunes() },
      })

      // En el puesto, el tique se guarda ya, sin número: al volver del banco la
      // pantalla del tique pregunta hasta que el cobro esté confirmado.
      if (evento.value) {
        guardarTique(
          tiqueDelCarrito({
            numero: null,
            estado: 'esperando-banco',
            pagoRedsys: redsys.numeroPedido,
            totalCentimos: totalCentimos.value,
          }),
        )
      }

      const form = document.createElement('form')
      form.method = 'POST'
      form.action = redsys.url
      form.style.display = 'none'
      for (const [nombre, valor] of Object.entries({
        Ds_SignatureVersion: redsys.Ds_SignatureVersion,
        Ds_MerchantParameters: redsys.Ds_MerchantParameters,
        Ds_Signature: redsys.Ds_Signature,
      })) {
        const campo = document.createElement('input')
        campo.type = 'hidden'
        campo.name = nombre
        campo.value = valor
        form.appendChild(campo)
      }
      document.body.appendChild(form)
      form.submit()
      // No se desactiva `enviando`: la página va a navegar fuera ahora mismo.
      return
    }

    const respuesta = await $fetch('/api/pedidos', {
      method: 'POST',
      body: {
        claveIdempotencia: claveIdempotencia.value,
        formaDePago: formaDePago.value,
        ...datosComunes(),
      },
    })

    // En el puesto no hay pantalla de "gracias": hay un tique que enseñar.
    if (evento.value) {
      const tique = tiqueDelCarrito({
        numero: respuesta.numero ?? null,
        estado: 'confirmado',
        totalCentimos:
          'totalCentimos' in respuesta && respuesta.totalCentimos
            ? respuesta.totalCentimos
            : totalCentimos.value,
      })
      guardarTique(tique)
      vaciar()
      await navigateTo({ path: '/tique', query: { t: tique.clave, nuevo: '1' } })
      return
    }

    importePedido.value = totalCentimos.value
    pedidoConReserva.value = hayReserva.value
    plazoReservaPedido.value = plazoReserva.value
    mcmLocalPedido.value = entregaPorMcmLocal.value
      ? (listaMcmLocales.value?.delegaciones.find((d) => d.id === mcmLocalEntrega.value)?.nombre ?? '')
      : ''
    pedidoHecho.value = true
    vaciar()
  } catch (e) {
    const mensaje = (e as { statusMessage?: string })?.statusMessage
    error.value = mensaje ?? 'No hemos podido registrar el pedido. Inténtalo en un momento.'
    enviando.value = false
  }
}

/** El tique del puesto a partir del carrito, antes de vaciarlo. */
function tiqueDelCarrito(extra: Pick<Tique, 'numero' | 'estado' | 'totalCentimos'> & { pagoRedsys?: string }): Tique {
  const e = evento.value!
  return {
    clave: claveIdempotencia.value,
    eventoId: e.id,
    eventoNombre: e.nombre,
    lugar: e.lugar ?? null,
    nombre: formulario.nombre.trim(),
    lineas: lineas.value.map((l) => ({
      nombre: l.nombre,
      variante: l.variante,
      cantidad: l.cantidad,
      precioCentimos: l.precioCentimos,
      reserva: l.reserva,
    })),
    pago: formaDePago.value as PagoTique,
    creadoEn: new Date().toISOString(),
    ...extra,
  }
}

useSeoMeta({ title: 'Finalizar pedido' })
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-8">
    <!-- Confirmación: sale impresa como un tique -->
    <TicketImpresora v-if="pedidoHecho">
      <IconoExito class="mx-auto" />
      <h1 class="mt-2 text-2xl font-semibold">¡Pedido recibido!</h1>
      <p v-if="evento" class="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Gracias{{ formulario.nombre ? `, ${formulario.nombre.split(' ')[0]}` : '' }}. Enseña esta
        pantalla en el puesto y te lo damos.
      </p>
      <p v-else class="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Gracias{{ formulario.nombre ? `, ${formulario.nombre.split(' ')[0]}` : '' }}. Te hemos
        mandado un correo con todo el detalle
        <template v-if="transporte === 'mensajeria'">
          y te confirmamos el coste del envío antes de mandar nada.
        </template>
      </p>

      <p v-if="mcmLocalPedido" class="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
        Te lo haremos llegar a través de <span class="font-medium text-foreground">{{ mcmLocalPedido }}</span>.
      </p>

      <p
        v-if="pedidoConReserva"
        class="mx-auto mt-4 flex max-w-sm items-center justify-center gap-2 text-sm"
      >
        <span
          class="shrink-0 rounded-sm bg-foreground px-1.5 py-px text-[10px] font-semibold tracking-wide text-card uppercase"
        >
          Reserva
        </span>
        Envío estimado: {{ plazoReservaPedido }}. Te avisamos en cuanto esté.
      </p>

      <div class="mx-auto mt-6 max-w-sm text-left">
        <InstruccionesPago
          :metodo="formaDePago"
          :concepto="formulario.nombre || formulario.email"
          :importe="evento ? importePedido : undefined"
          :en-puesto="!!evento"
        />
      </div>

      <!-- En el puesto, lo siguiente es atender a la siguiente persona de la cola -->
      <div v-if="evento" class="mt-6">
        <NuxtLink
          to="/"
          class="inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover"
        >
          Hacer otro pedido
        </NuxtLink>
      </div>

      <div v-if="!evento" class="mx-auto mt-4 max-w-sm text-left">
        <ContactoAyuda variante="destacada" />
      </div>

      <div v-if="!evento" class="mt-6 flex flex-wrap justify-center gap-2">
        <NuxtLink
          to="/mis-pedidos"
          class="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover"
        >
          Ver mis pedidos
        </NuxtLink>
        <NuxtLink
          to="/"
          class="rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition hover:border-muted-foreground"
        >
          Volver al catálogo
        </NuxtLink>
      </div>
    </TicketImpresora>

    <div v-else-if="vacio" class="rounded-xl border border-border bg-card p-8 text-center">
      <p class="font-medium">Tu carrito está vacío</p>
      <NuxtLink to="/" class="mt-3 inline-block text-sm text-primary underline underline-offset-2">
        Ir al catálogo
      </NuxtLink>
    </div>

    <form v-else class="space-y-6" @submit.prevent="enviar">
      <div>
        <h1 class="text-xl font-semibold">Finalizar pedido</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ unidades }} {{ unidades === 1 ? 'unidad' : 'unidades' }}
          · {{ formatearEuros(totalCentimos) }}
        </p>
      </div>

      <!-- Login opcional: se invita, no se obliga -->
      <div
        v-if="!sesion?.autenticado"
        class="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
      >
        <p class="flex-1 text-sm text-muted-foreground">
          <template v-if="evento">
            Si quieres, entra con Google y el pedido queda guardado también en tu cuenta.
          </template>
          <template v-else>
            Si entras con Google te rellenamos los datos y podrás ver tus pedidos anteriores.
          </template>
        </p>
        <a
          href="/auth/google?destino=/checkout"
          class="rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition hover:border-muted-foreground"
        >
          Entrar con Google
        </a>
      </div>

      <section class="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 class="font-medium">Tus datos</h2>

        <div class="grid gap-3 sm:grid-cols-2">
          <!--
            En el puesto sólo hace falta saber de quién es el pedido: un campo,
            nombre y localidad juntos. El correo no se pide (si ha entrado con
            Google, se manda el suyo sin preguntar).
          -->
          <label v-if="evento" class="block sm:col-span-2">
            <span class="mb-1 block text-xs text-muted-foreground">Nombre y localidad</span>
            <input
              v-model="formulario.nombre"
              type="text"
              required
              minlength="2"
              autocomplete="name"
              placeholder="Marta, Vila-real"
              class="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-primary"
            />
            <span class="mt-1 block text-xs text-muted-foreground">
              Es lo que diremos en el puesto para darte tu pedido.
            </span>
          </label>

          <label v-if="!evento" class="block">
            <span class="mb-1 block text-xs text-muted-foreground">Correo electrónico</span>
            <input
              v-model="formulario.email"
              type="email"
              required
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </label>

          <label v-if="!evento" class="block">
            <span class="mb-1 block text-xs text-muted-foreground">
              {{ modo === 'b2b' ? 'Nombre de tu MCM Local' : 'Nombre y apellidos' }}
            </span>
            <input
              v-model="formulario.nombre"
              type="text"
              required
              minlength="2"
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </label>

          <label v-if="modo === 'b2b'" class="block">
            <span class="mb-1 block text-xs text-muted-foreground">
              ¿Con quién hablamos de este pedido?
            </span>
            <input
              v-model="formulario.personaContacto"
              type="text"
              required
              placeholder="Nombre de la persona"
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </label>

          <label v-if="!evento" class="block">
            <span class="mb-1 block text-xs text-muted-foreground">Teléfono</span>
            <input
              v-model="formulario.telefono"
              type="tel"
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </label>

          <template v-if="!evento">
          <!--
            Pedido personal: lo primero, que te llegue por tu MCM Local. Es lo
            habitual y entonces no hace falta dirección: la lleva la delegación.
          -->
          <div v-if="modo === 'b2c'" class="sm:col-span-2">
            <label
              class="mcm-via-local group flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition"
              :class="viaMcmLocal ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/60'"
            >
              <input v-model="viaMcmLocal" type="checkbox" class="peer sr-only" />
              <span
                class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
                :class="viaMcmLocal ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50 bg-card'"
                aria-hidden="true"
              >
                <svg v-if="viaMcmLocal" viewBox="0 0 20 20" fill="none" class="size-3.5">
                  <path d="M4 10.5 L8 14.5 L16 5.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-2 text-sm font-medium">
                  Enviar a través de mi MCM Local
                  <span class="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">Sin dirección</span>
                </span>
                <span class="mt-0.5 block text-xs text-muted-foreground">
                  Lo recoges con tu grupo, sin dar tu dirección.
                </span>
              </span>
            </label>

            <div v-if="viaMcmLocal" class="mcm-animar-entrada mt-3 space-y-2.5">
              <label class="block">
                <span class="mb-1 block text-xs text-muted-foreground">Tu MCM Local</span>
                <select
                  v-model="mcmLocalEntrega"
                  required
                  class="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-primary sm:text-sm"
                >
                  <option value="" disabled>
                    {{ cargandoMcmLocales && !listaMcmLocales ? 'Cargando…' : 'Elige tu MCM Local' }}
                  </option>
                  <option v-for="d in listaMcmLocales?.delegaciones ?? []" :key="d.id" :value="d.id">
                    {{ d.nombre }}
                  </option>
                </select>
              </label>
              <p class="flex gap-2.5 rounded-lg bg-background px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <svg viewBox="0 0 24 24" class="mt-px size-4 shrink-0 text-primary" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" />
                </svg>
                <span>
                  Lo haremos llegar a través de tu MCM Local. Las personas responsables de tu localidad
                  tendrán más información cuando se envíe el pedido. Tú también recibirás la confirmación.
                </span>
              </p>
            </div>
          </div>

          <label v-if="hayDireccionMcmLocal" class="flex items-center gap-2 sm:col-span-2">
            <input v-model="usarDireccionMcmLocal" type="checkbox" />
            <span class="text-sm text-muted-foreground">A la dirección de mi MCM Local</span>
          </label>

          <template v-if="!entregaPorMcmLocal">
          <label class="block sm:col-span-2">
            <span class="mb-1 block text-xs text-muted-foreground">Dirección de envío</span>
            <input
              v-model="formulario.direccion"
              type="text"
              :disabled="usarDireccionMcmLocal && hayDireccionMcmLocal"
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
            />
          </label>

          <label class="block">
            <span class="mb-1 block text-xs text-muted-foreground">Población</span>
            <input
              v-model="formulario.poblacion"
              type="text"
              :disabled="usarDireccionMcmLocal && hayDireccionMcmLocal"
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
            />
          </label>

          <label class="block">
            <span class="mb-1 block text-xs text-muted-foreground">Código postal</span>
            <input
              v-model="formulario.codigoPostal"
              type="text"
              inputmode="numeric"
              :disabled="usarDireccionMcmLocal && hayDireccionMcmLocal"
              class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
            />
          </label>
          </template>
          </template>
        </div>
      </section>

      <section v-if="evento" class="space-y-3 rounded-xl border border-border bg-card p-4">
        <div>
          <h2 class="font-medium">Te lo llevas ahora</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            Sin envío: te lo damos en mano en el puesto en cuanto confirmes.
          </p>
        </div>

        <!-- Lo reservado no está en el puesto: hace falta cómo avisar -->
        <div v-if="hayReserva" class="rounded-lg border border-foreground/15 bg-background p-3">
          <p class="flex items-center gap-2 text-sm font-medium">
            <span
              class="rounded-sm bg-foreground px-1.5 py-px text-[10px] font-semibold tracking-wide text-card uppercase"
            >
              Reserva
            </span>
            Pagas ahora, te avisamos cuando llegue.
          </p>
          <label class="mt-3 block">
            <span class="mb-1 block text-xs text-muted-foreground">Teléfono o correo para avisarte</span>
            <input
              v-model="formulario.contactoReserva"
              type="text"
              required
              autocomplete="tel"
              inputmode="email"
              class="w-full rounded-lg border border-border bg-card px-3 py-2.5 text-base outline-none focus:border-primary"
            />
          </label>
        </div>
      </section>

      <section v-if="!evento" class="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 class="font-medium">Cómo te lo hacemos llegar</h2>

        <p v-if="hayReserva" class="flex items-start gap-2 text-sm">
          <span
            class="mt-0.5 shrink-0 rounded-sm bg-foreground px-1.5 py-px text-[10px] font-semibold tracking-wide text-card uppercase"
          >
            Reserva
          </span>
          <span>
            Pagas ahora y te avisamos en cuanto esté. Envío estimado:
            <span class="font-medium">{{ plazoReserva }}</span>.
          </span>
        </p>

        <div
          class="rounded-lg border p-3 transition"
          :class="
            transporte === 'consolacion' ? 'border-primary bg-primary/5' : 'border-border'
          "
        >
          <label class="flex cursor-pointer gap-3">
            <input v-if="modo === 'b2b'" v-model="formulario.transporte" type="radio" value="consolacion" class="mt-1" />
            <span>
              <span class="block text-sm font-medium">Transporte Consolación · gratis</span>
              <span class="block text-xs text-muted-foreground">
                <template v-if="entregaPorMcmLocal">A tu MCM Local, cuando alguien de la Familia Consolación vaya para allá.</template>
                <template v-else>Te llegará cuando alguien de la Familia Consolación vaya para allá.</template>
              </span>
            </span>
          </label>

          <!--
            Fuera del <label> a propósito: un label sólo debe asociarse a un
            control, y aquí abajo hay otros dos (la fecha y su checkbox).
          -->
          <div v-if="transporte === 'consolacion'" class="mt-3" :class="modo === 'b2b' ? 'pl-7' : ''">
            <p class="mb-1 text-xs text-muted-foreground">¿Para qué fecha lo necesitas como muy tarde?</p>
            <div class="flex flex-wrap items-center gap-2">
              <input
                v-model="formulario.fechaLimite"
                type="date"
                :min="hoy"
                :disabled="sinFechaConcreta"
                class="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary disabled:opacity-50"
              />
              <label class="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input v-model="sinFechaConcreta" type="checkbox" />
                No tengo una fecha concreta
              </label>
            </div>
          </div>
        </div>

        <!--
          Nunca se muestra un precio de mensajería: no se sabe de antemano y no se
          inventa. Explicar por qué es lo que hace que se sienta honesto.
        -->
        <!-- Mensajería: por ahora sólo para delegaciones. -->
        <label
          v-if="modo === 'b2b'"
          class="flex cursor-pointer gap-3 rounded-lg border p-3 transition"
          :class="
            formulario.transporte === 'mensajeria' ? 'border-primary bg-primary/5' : 'border-border'
          "
        >
          <input v-model="formulario.transporte" type="radio" value="mensajeria" class="mt-1" />
          <span>
            <span class="block text-sm font-medium">Mensajería urgente</span>
            <span class="block text-xs text-muted-foreground">
              Te lo enviamos por agencia. El coste depende del destino y del peso; te lo
              confirmamos por correo antes de enviar nada.
            </span>
          </span>
        </label>
      </section>

      <section class="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 class="font-medium">Pago</h2>

        <!-- Evento: se paga ahí mismo, delante del equipo -->
        <div v-if="evento" class="space-y-2.5">
          <label
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'efectivo' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="efectivo" />
            <IconoEfectivo class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Efectivo</span>
              <span class="block text-xs text-muted-foreground">Lo pagas en el puesto.</span>
            </span>
          </label>

          <label
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'bizum' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="bizum" />
            <IconoBizum class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Bizum</span>
              <span class="block text-xs text-muted-foreground">
                Te damos el código al confirmar y lo haces ahí mismo.
              </span>
            </span>
          </label>

          <!--
            Con datáfono en el puesto, la tarjeta se pasa allí: es más rápido que
            ir al banco desde el móvil con la cola delante. Sin datáfono, pago
            online con Redsys, que deja el pedido cobrado antes de llegar.
          -->
          <label
            v-if="evento.datafono"
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'datafono' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="datafono" />
            <IconoTarjeta class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Tarjeta</span>
              <span class="block text-xs text-muted-foreground">
                La pasas por el datáfono en el puesto.
              </span>
            </span>
          </label>
          <label
            v-else
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'tarjeta' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="tarjeta" />
            <IconoTarjeta class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Tarjeta</span>
              <span class="block text-xs text-muted-foreground">
                Desde el móvil, con Redsys. Queda pagado al momento.
              </span>
            </span>
          </label>
        </div>

        <!-- B2C: los tres métodos a la vista, tarjeta primero y por defecto -->
        <div v-else-if="modo === 'b2c'" class="space-y-2.5">
          <label
            class="relative flex cursor-pointer items-center gap-3 rounded-lg border-2 p-3 transition"
            :class="
              formaDePago === 'tarjeta'
                ? 'border-primary bg-primary/5'
                : 'border-primary/30 hover:border-primary/60'
            "
          >
            <span
              class="absolute -top-2.5 right-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground"
            >
              Al instante
            </span>
            <input v-model="formaDePago" type="radio" value="tarjeta" />
            <IconoTarjeta class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Tarjeta, ahora mismo</span>
              <span class="block text-xs text-muted-foreground">
                Pago seguro con Redsys. El pedido se confirma en cuanto el banco lo autoriza.
              </span>
            </span>
          </label>
          <label
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'bizum' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="bizum" />
            <IconoBizum class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Bizum ONG</span>
              <span class="block text-xs text-muted-foreground">
                Te damos el código en cuanto confirmes.
              </span>
            </span>
          </label>

          <label
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'transferencia' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="transferencia" />
            <IconoTransferencia class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Transferencia bancaria</span>
              <span class="block text-xs text-muted-foreground">
                Te damos el IBAN en cuanto confirmes.
              </span>
            </span>
          </label>


        </div>

        <!-- B2B: transferencia por delante, el resto en "otros métodos" -->
        <div v-else class="space-y-2.5">
          <label
            class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
            :class="formaDePago === 'transferencia' ? 'border-primary bg-primary/5' : 'border-border'"
          >
            <input v-model="formaDePago" type="radio" value="transferencia" />
            <IconoTransferencia class="size-9 shrink-0" />
            <span>
              <span class="block text-sm font-medium">Transferencia bancaria</span>
              <span class="block text-xs text-muted-foreground">
                Te damos el IBAN en cuanto confirmes.
              </span>
            </span>
          </label>

          <p
            v-if="formaDePago === 'transferencia'"
            class="rounded-lg bg-background px-3 py-2 text-xs text-muted-foreground"
          >
            Recuerda que el pago debe efectuarse desde las cuentas del MCM, si están disponibles.
          </p>

          <button
            type="button"
            class="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            @click="otrosMetodosAbierto = !otrosMetodosAbierto"
          >
            {{ otrosMetodosAbierto ? 'Ocultar' : 'Otros métodos de pago' }}
          </button>

          <div v-if="otrosMetodosAbierto" class="mcm-animar-entrada space-y-2.5">
            <label
              class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
              :class="formaDePago === 'bizum' ? 'border-primary bg-primary/5' : 'border-border'"
            >
              <input v-model="formaDePago" type="radio" value="bizum" />
              <IconoBizum class="size-9 shrink-0" />
              <span>
                <span class="block text-sm font-medium">Bizum ONG</span>
                <span class="block text-xs text-muted-foreground">
                  Te damos el código en cuanto confirmes.
                </span>
              </span>
            </label>

            <label
              class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
              :class="formaDePago === 'tarjeta' ? 'border-primary bg-primary/5' : 'border-border'"
            >
              <input v-model="formaDePago" type="radio" value="tarjeta" />
              <IconoTarjeta class="size-9 shrink-0" />
              <span>
                <span class="block text-sm font-medium">Tarjeta, ahora mismo</span>
                <span class="block text-xs text-muted-foreground">
                  Pago seguro con Redsys. El pedido se confirma en cuanto el banco lo autoriza.
                </span>
              </span>
            </label>
          </div>
        </div>

        <!-- Reservar sin pagar: discreto a propósito, lo normal es pagar -->
        <div v-if="puedePagarLuego" class="text-xs">
          <p
            v-if="formaDePago === 'pendiente'"
            class="mcm-animar-entrada flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg border border-border bg-background px-3 py-2"
          >
            <span>
              <span class="font-medium">Reservar sin pagar.</span>
              <span class="text-muted-foreground"> Te escribimos para el pago.</span>
            </span>
            <button
              type="button"
              class="text-muted-foreground underline underline-offset-2 hover:text-foreground"
              @click="pagarAhora"
            >
              Mejor pago ahora
            </button>
          </p>
          <button
            v-else
            type="button"
            class="text-muted-foreground/80 underline-offset-2 hover:text-foreground hover:underline"
            @click="pagarLuego"
          >
            Prefiero pagar más adelante
          </button>
        </div>

        <label class="block pt-1">
          <span class="mb-1 block text-xs text-muted-foreground">¿Nos quieres decir algo más?</span>
          <textarea
            v-model="formulario.notas"
            rows="2"
            class="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </label>
      </section>

      <label class="flex cursor-pointer items-start gap-2.5 px-1 text-sm">
        <input v-model="formulario.proteccionDatos" type="checkbox" class="mt-0.5 shrink-0" />
        <span class="text-muted-foreground">
          He leído la
          <a
            href="https://comunica.movimientoconsolacion.com/politicadeprivacidad/"
            target="_blank"
            rel="noopener"
            class="text-primary underline underline-offset-2"
          >
            política de privacidad </a
          >. Usamos tus datos para preparar y enviarte este pedido.
        </span>
      </label>

      <p v-if="error" class="rounded-lg bg-warn/10 px-3.5 py-2.5 text-sm text-warn">
        {{ error }}
      </p>

      <button
        type="submit"
        :disabled="enviando || !formulario.proteccionDatos"
        class="w-full rounded-lg bg-primary py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
      >
        <template v-if="enviando">
          {{ formaDePago === 'tarjeta' ? 'Te llevamos al banco…' : 'Enviando…' }}
        </template>
        <template v-else-if="formaDePago === 'tarjeta'">
          Pagar {{ formatearEuros(totalCentimos) }} con tarjeta
        </template>
        <template v-else-if="formaDePago === 'pendiente'">
          Reservar sin pagar · {{ formatearEuros(totalCentimos) }}
        </template>
        <template v-else> Confirmar pedido · {{ formatearEuros(totalCentimos) }} </template>
      </button>
    </form>
  </main>
</template>
