<script setup lang="ts">
/**
 * Visor de fotos a pantalla completa, con zoom.
 *
 * Se abre desde la foto de una tarjeta y sale volando desde ella (y vuelve a
 * ella al cerrar), para que se entienda de dónde viene y adónde va (§3.4).
 *
 * Gestos, los que la gente ya sabe de la galería del móvil:
 * - pellizcar, rueda del ratón o doble toque: ampliar (alrededor del dedo);
 * - arrastrar con la foto ampliada: moverse por ella;
 * - deslizar a los lados: foto anterior o siguiente;
 * - deslizar hacia abajo o tocar fuera de la foto: cerrar;
 * - un toque en la foto: esconder o enseñar los controles.
 * Con teclado: flechas, + / − / 0 y Escape.
 *
 * Calidad: se pinta al instante la versión mediana (ya está en caché, es la de
 * la tarjeta), encima la de 1280 px en cuanto llega, y la original de Holded
 * sólo cuando alguien amplía, que es cuando se nota y cuando merece la pena
 * descargar varios megas.
 */
import type { ImagenCatalogo } from '~~/server/utils/catalogo'

const abierto = defineModel<boolean>({ required: true })
const indice = defineModel<number>('indice', { required: true })
const props = defineProps<{
  imagenes: ImagenCatalogo[]
  titulo: string
  /** Elemento del que sale la foto al abrir y al que vuelve al cerrar. */
  origen?: HTMLElement | null
}>()

const ESCALA_MAX = 5
const ESCALA_DOBLE_TOQUE = 2.5
const HUECO = 24 // entre fotos al deslizar
const CURVA_BRIO = 'cubic-bezier(0.23, 1, 0.32, 1)'
const CURVA_CAJON = 'cubic-bezier(0.32, 0.72, 0, 1)'

const n = computed(() => props.imagenes.length)
const hayVarias = computed(() => n.value > 1)

// ── Tamaño del escenario ────────────────────────────────────────────────────
const escenario = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const anchoE = ref(0)
const altoE = ref(0)
const escritorio = ref(false)
let observador: ResizeObserver | null = null

function medir() {
  const el = escenario.value
  if (!el) return
  anchoE.value = el.clientWidth
  altoE.value = el.clientHeight
  escritorio.value = window.matchMedia('(min-width: 640px)').matches
}

// ── Proporciones y encaje ───────────────────────────────────────────────────
/** Proporción aprendida de la propia foto al cargar, si el catálogo no la traía. */
const proporcionesVistas = ref<Record<number, number>>({})

function proporcion(i: number): number {
  const img = props.imagenes[i]
  if (!img) return 1
  return (
    img.proporcion ||
    proporcionesVistas.value[i] ||
    (img.ancho && img.alto ? img.ancho / img.alto : 1)
  )
}

/** Tamaño de la foto "entera" en pantalla, antes de ampliar. */
function encaje(i: number) {
  const margenX = escritorio.value ? 88 : 0
  const margenY = escritorio.value ? 84 : 56
  const W = Math.max(1, anchoE.value - margenX * 2)
  const H = Math.max(1, altoE.value - margenY * 2)
  const r = proporcion(i)
  return W / H > r ? { w: H * r, h: H } : { w: W, h: W / r }
}

// ── Capas de calidad ────────────────────────────────────────────────────────
const cargadas = ref<Record<string, boolean>>({})
const quiereOriginal = ref<Record<number, boolean>>({})

function alCargar(i: number, url: string, e: Event) {
  cargadas.value[url] = true
  const img = e.target as HTMLImageElement
  if (!props.imagenes[i]?.proporcion && img.naturalWidth && img.naturalHeight) {
    proporcionesVistas.value[i] = img.naturalWidth / img.naturalHeight
  }
}

function capas(i: number) {
  const img = props.imagenes[i]
  if (!img) return []
  const lista = [{ url: img.url, clave: 'base' }]
  if (img.grande && img.grande !== img.url) lista.push({ url: img.grande, clave: 'grande' })
  if (quiereOriginal.value[i] && img.original && img.original !== img.grande) {
    lista.push({ url: img.original, clave: 'original' })
  }
  return lista
}

const cargandoOriginal = computed(() => {
  const img = props.imagenes[indice.value]
  return !!(quiereOriginal.value[indice.value] && img?.original && !cargadas.value[img.original])
})

// ── Estado de la foto actual ────────────────────────────────────────────────
const escala = ref(1)
const x = ref(0)
const y = ref(0)
/** Desplazamiento lateral de la tira de fotos mientras se desliza. */
const desliz = ref(0)
/** Desplazamiento vertical al arrastrar para cerrar. */
const bajada = ref(0)
const animando = ref(false)
const controles = ref(true)

type Fase = 'cerrado' | 'abriendo' | 'abierto' | 'cerrando'
const fase = ref<Fase>('cerrado')
/** Transformación de "vuelo" desde/hacia la tarjeta. */
const vuelo = ref<{ x: number; y: number; s: number } | null>(null)

watch(escala, (s) => {
  if (s > 1.15) quiereOriginal.value[indice.value] = true
})

function limites(s: number) {
  const { w, h } = encaje(indice.value)
  return {
    x: Math.max(0, (w * s - anchoE.value) / 2),
    y: Math.max(0, (h * s - altoE.value) / 2),
  }
}

/** Fuera de los límites la foto se resiste, como una goma. */
function goma(valor: number, limite: number) {
  if (valor > limite) return limite + (valor - limite) * 0.3
  if (valor < -limite) return -limite + (valor + limite) * 0.3
  return valor
}

function encajarEnLimites(animar = true) {
  if (escala.value < 1) escala.value = 1
  if (escala.value > ESCALA_MAX) escala.value = ESCALA_MAX
  const l = limites(escala.value)
  animando.value = animar
  x.value = Math.min(l.x, Math.max(-l.x, x.value))
  y.value = Math.min(l.y, Math.max(-l.y, y.value))
  if (escala.value <= 1.001) {
    escala.value = 1
    x.value = 0
    y.value = 0
  }
}

/** Amplía o reduce dejando quieto el punto `p` (relativo al centro del escenario). */
function ampliarEn(nueva: number, p: { x: number; y: number }, animar = true) {
  const s0 = escala.value
  const s1 = Math.min(ESCALA_MAX, Math.max(1, nueva))
  animando.value = animar
  x.value = p.x - ((p.x - x.value) * s1) / s0
  y.value = p.y - ((p.y - y.value) * s1) / s0
  escala.value = s1
  encajarEnLimites(animar)
}

function restablecer(animar = true) {
  animando.value = animar
  escala.value = 1
  x.value = 0
  y.value = 0
}

function puntoRelativo(clientX: number, clientY: number) {
  const r = escenario.value!.getBoundingClientRect()
  return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 }
}

// ── Navegación ──────────────────────────────────────────────────────────────
let temporizadorPaso: ReturnType<typeof setTimeout> | undefined

function ir(delta: number) {
  if (!hayVarias.value || fase.value !== 'abierto') return
  clearTimeout(temporizadorPaso)
  animando.value = true
  desliz.value = -delta * (anchoE.value + HUECO)
  temporizadorPaso = setTimeout(() => {
    animando.value = false
    indice.value = (indice.value + delta + n.value) % n.value
    desliz.value = 0
    restablecer(false)
  }, 280)
}

function irA(i: number) {
  if (i === indice.value) return
  restablecer(false)
  indice.value = i
}

// ── Gestos ──────────────────────────────────────────────────────────────────
type Gesto = 'indeciso' | 'pan' | 'desliz' | 'bajada' | 'pellizco'
const punteros = new Map<number, { x: number; y: number }>()
let gesto: Gesto | null = null
let inicio = { x: 0, y: 0, t: 0 }
let base = { x: 0, y: 0, s: 1, d: 1, cx: 0, cy: 0 }
let ultimoToque = { x: 0, y: 0, t: 0 }
let temporizadorToque: ReturnType<typeof setTimeout> | undefined

function distancia() {
  const [a, b] = [...punteros.values()]
  return Math.hypot(a!.x - b!.x, a!.y - b!.y)
}
function centro() {
  const [a, b] = [...punteros.values()]
  return puntoRelativo((a!.x + b!.x) / 2, (a!.y + b!.y) / 2)
}

function empezarPan(px: number, py: number) {
  gesto = 'pan'
  inicio = { x: px, y: py, t: performance.now() }
  base = { ...base, x: x.value, y: y.value, s: escala.value }
}

function alBajar(e: PointerEvent) {
  if (fase.value !== 'abierto') return
  if (e.pointerType === 'mouse' && e.button !== 0) return
  escenario.value?.setPointerCapture(e.pointerId)
  punteros.set(e.pointerId, { x: e.clientX, y: e.clientY })
  animando.value = false

  if (punteros.size === 2) {
    const c = centro()
    gesto = 'pellizco'
    desliz.value = 0
    bajada.value = 0
    base = { x: x.value, y: y.value, s: escala.value, d: distancia(), cx: c.x, cy: c.y }
  } else if (punteros.size === 1) {
    gesto = 'indeciso'
    inicio = { x: e.clientX, y: e.clientY, t: performance.now() }
    base = { ...base, x: x.value, y: y.value, s: escala.value }
  }
}

function alMover(e: PointerEvent) {
  if (!punteros.has(e.pointerId)) return
  punteros.set(e.pointerId, { x: e.clientX, y: e.clientY })

  if (gesto === 'pellizco' && punteros.size >= 2) {
    const c = centro()
    const s = Math.min(ESCALA_MAX * 1.3, Math.max(0.7, (base.s * distancia()) / base.d))
    // El punto entre los dedos se queda bajo los dedos, y además sigue al centro.
    x.value = c.x - ((base.cx - base.x) * s) / base.s
    y.value = c.y - ((base.cy - base.y) * s) / base.s
    escala.value = s
    return
  }

  const dx = e.clientX - inicio.x
  const dy = e.clientY - inicio.y

  if (gesto === 'indeciso') {
    if (Math.hypot(dx, dy) < 8) return
    clearTimeout(temporizadorToque)
    if (escala.value > 1.01) gesto = 'pan'
    else if (Math.abs(dx) > Math.abs(dy) && hayVarias.value) gesto = 'desliz'
    else if (dy > 0 || e.pointerType !== 'mouse') gesto = 'bajada'
    else return
  }

  if (gesto === 'pan') {
    const l = limites(escala.value)
    x.value = goma(base.x + dx, l.x)
    y.value = goma(base.y + dy, l.y)
  } else if (gesto === 'desliz') {
    desliz.value = dx
  } else if (gesto === 'bajada') {
    bajada.value = dy
  }
}

function alSoltar(e: PointerEvent) {
  if (!punteros.has(e.pointerId)) return
  punteros.delete(e.pointerId)
  const t = performance.now() - inicio.t
  const dx = e.clientX - inicio.x
  const dy = e.clientY - inicio.y

  if (gesto === 'pellizco') {
    if (punteros.size === 1) {
      // Queda un dedo: se sigue moviendo la foto con él sin saltos.
      const [resto] = [...punteros.values()]
      empezarPan(resto!.x, resto!.y)
      return
    }
    gesto = null
    encajarEnLimites()
    return
  }
  if (punteros.size > 0) return

  const g = gesto
  gesto = null

  if (g === 'pan') {
    // Un poco de inercia: la foto sigue un trecho en la dirección del gesto.
    const vx = dx / Math.max(t, 1)
    const vy = dy / Math.max(t, 1)
    if (t < 300) {
      x.value += vx * 120
      y.value += vy * 120
    }
    encajarEnLimites()
  } else if (g === 'desliz') {
    const v = dx / Math.max(t, 1)
    if (Math.abs(dx) > anchoE.value * 0.18 || Math.abs(v) > 0.45) {
      ir(dx < 0 ? 1 : -1)
    } else {
      animando.value = true
      desliz.value = 0
    }
  } else if (g === 'bajada') {
    const v = dy / Math.max(t, 1)
    if (Math.abs(dy) > 110 || Math.abs(v) > 0.6) cerrar()
    else {
      animando.value = true
      bajada.value = 0
    }
  } else if (g === 'indeciso') {
    alTocar(e.clientX, e.clientY)
  }
}

function alCancelar(e: PointerEvent) {
  punteros.delete(e.pointerId)
  if (punteros.size === 0) {
    gesto = null
    animando.value = true
    desliz.value = 0
    bajada.value = 0
    encajarEnLimites()
  }
}

/** Toque simple o doble. El simple espera un poco por si llega el segundo. */
function alTocar(cx: number, cy: number) {
  const ahora = performance.now()
  const esDoble =
    ahora - ultimoToque.t < 300 && Math.hypot(cx - ultimoToque.x, cy - ultimoToque.y) < 40
  if (esDoble) {
    clearTimeout(temporizadorToque)
    ultimoToque = { x: 0, y: 0, t: 0 }
    const p = puntoRelativo(cx, cy)
    if (escala.value > 1.05) restablecer()
    else ampliarEn(ESCALA_DOBLE_TOQUE, p)
    return
  }
  ultimoToque = { x: cx, y: cy, t: ahora }
  temporizadorToque = setTimeout(() => {
    const p = puntoRelativo(cx, cy)
    const { w, h } = encaje(indice.value)
    const dentro =
      Math.abs(p.x - x.value) <= (w * escala.value) / 2 &&
      Math.abs(p.y - y.value) <= (h * escala.value) / 2
    if (dentro || escala.value > 1.01) controles.value = !controles.value
    else cerrar()
  }, 260)
}

function alRueda(e: WheelEvent) {
  if (fase.value !== 'abierto') return
  e.preventDefault()
  // El pellizco del trackpad llega como rueda con ctrlKey y deltas pequeños.
  const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0025))
  ampliarEn(escala.value * factor, puntoRelativo(e.clientX, e.clientY), false)
}

// ── Teclado y foco ──────────────────────────────────────────────────────────
function alTeclado(e: KeyboardEvent) {
  if (!abierto.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    cerrar()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    ir(1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    ir(-1)
  } else if (e.key === '+' || e.key === '=') {
    ampliarEn(escala.value * 1.5, { x: 0, y: 0 })
  } else if (e.key === '-') {
    ampliarEn(escala.value / 1.5, { x: 0, y: 0 })
  } else if (e.key === '0') {
    restablecer()
  } else if (e.key === 'Tab' && panel.value) {
    // El foco no se escapa del visor mientras está abierto (§3.7).
    const focos = [...panel.value.querySelectorAll<HTMLElement>('button, a[href]')].filter(
      (el) => el.offsetParent !== null,
    )
    if (!focos.length) return
    const primero = focos[0]!
    const ultimo = focos[focos.length - 1]!
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault()
      ultimo.focus()
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault()
      primero.focus()
    }
  }
}

function alternarZoom() {
  if (escala.value > 1.05) restablecer()
  else ampliarEn(ESCALA_DOBLE_TOQUE, { x: 0, y: 0 })
}

// ── Abrir y cerrar ──────────────────────────────────────────────────────────
const movimientoReducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Transformación que pone la foto encima de la de la tarjeta. */
function vueloDesdeOrigen() {
  const el = props.origen
  if (!el || !escenario.value || movimientoReducido()) return null
  const o = el.getBoundingClientRect()
  if (!o.width) return null
  const e = escenario.value.getBoundingClientRect()
  const { w, h } = encaje(indice.value)
  // La tarjeta recorta la foto en cuadrado (`object-cover`): se usa la escala
  // que cubre, así el borde de la foto coincide con el de la tarjeta.
  const s = Math.max(o.width / w, o.height / h)
  return {
    x: o.left + o.width / 2 - (e.left + e.width / 2),
    y: o.top + o.height / 2 - (e.top + e.height / 2),
    s,
  }
}

let focoAnterior: HTMLElement | null = null
let overflowAnterior = ''
let temporizadorFase: ReturnType<typeof setTimeout> | undefined
const botonCerrar = ref<HTMLButtonElement | null>(null)
const pista = ref(false)

watch(abierto, async (v) => {
  if (v) await abrir()
})

async function abrir() {
  clearTimeout(temporizadorFase)
  focoAnterior = document.activeElement as HTMLElement | null
  overflowAnterior = document.documentElement.style.overflow
  document.documentElement.style.overflow = 'hidden'
  restablecer(false)
  desliz.value = 0
  bajada.value = 0
  controles.value = true
  fase.value = 'abriendo'
  await nextTick()
  medir()
  vuelo.value = vueloDesdeOrigen()
  animando.value = false
  // Dos fotogramas: uno para pintar la foto sobre la tarjeta, otro para soltarla.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      animando.value = true
      vuelo.value = null
      fase.value = 'abierto'
      botonCerrar.value?.focus({ preventScroll: true })
    }),
  )
  mostrarPista()
}

function cerrar() {
  if (fase.value === 'cerrando' || fase.value === 'cerrado') return
  clearTimeout(temporizadorToque)
  clearTimeout(temporizadorPaso)
  desliz.value = 0
  animando.value = true
  // Vuelve a la tarjeta desde donde esté (ampliada o arrastrada hacia abajo).
  const v = vueloDesdeOrigen()
  restablecer()
  bajada.value = 0
  vuelo.value = v
  fase.value = 'cerrando'
  temporizadorFase = setTimeout(terminarCierre, v ? 280 : 200)
}

function terminarCierre() {
  fase.value = 'cerrado'
  vuelo.value = null
  abierto.value = false
  document.documentElement.style.overflow = overflowAnterior
  focoAnterior?.focus?.({ preventScroll: true })
}

/** La primera vez, en táctil, se dice cómo ampliar. Una vez por sesión. */
function mostrarPista() {
  if (!window.matchMedia('(pointer: coarse)').matches) return
  try {
    if (sessionStorage.getItem('mcm-visor-pista')) return
    sessionStorage.setItem('mcm-visor-pista', '1')
  } catch {
    // Sin almacenamiento: se enseña igual, no pasa nada por repetirla.
  }
  pista.value = true
  setTimeout(() => (pista.value = false), 2600)
}

onMounted(() => {
  window.addEventListener('keydown', alTeclado)
  window.addEventListener('resize', medir)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', alTeclado)
  window.removeEventListener('resize', medir)
  observador?.disconnect()
  clearTimeout(temporizadorFase)
  clearTimeout(temporizadorPaso)
  clearTimeout(temporizadorToque)
  if (fase.value !== 'cerrado') document.documentElement.style.overflow = overflowAnterior
})

watch(escenario, (el) => {
  observador?.disconnect()
  if (!el) return
  observador = new ResizeObserver(medir)
  observador.observe(el)
  el.addEventListener('wheel', alRueda, { passive: false })
})

// Las miniaturas siguen a la foto actual.
const tira = ref<HTMLElement | null>(null)
watch(indice, async (i) => {
  await nextTick()
  const boton = tira.value?.children[i] as HTMLElement | undefined
  boton?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
})

// ── Estilos calculados ──────────────────────────────────────────────────────
const vecinas = computed(() => {
  if (!hayVarias.value) return [{ i: indice.value, k: 0 }]
  const ant = (indice.value - 1 + n.value) % n.value
  const sig = (indice.value + 1) % n.value
  // Con dos fotos, la anterior y la siguiente son la misma: se pinta una vez a cada lado.
  return [
    { i: ant, k: -1 },
    { i: indice.value, k: 0 },
    { i: sig, k: 1 },
  ]
})

const transicion = computed(() =>
  animando.value ? `transform 280ms ${CURVA_BRIO}, opacity 200ms ${CURVA_BRIO}` : 'none',
)

const estiloTira = computed(() => ({
  transform: `translate3d(${desliz.value}px, 0, 0)`,
  transition: animando.value ? `transform 280ms ${CURVA_CAJON}` : 'none',
}))

function estiloFoto(i: number, k: number) {
  const { w, h } = encaje(i)
  const caja = {
    width: `${w}px`,
    height: `${h}px`,
  }
  if (k !== 0) return { ...caja, transform: 'none' }
  let t: string
  if (vuelo.value) {
    t = `translate3d(${vuelo.value.x}px, ${vuelo.value.y}px, 0) scale(${vuelo.value.s})`
  } else {
    const sBajada = 1 - Math.min(Math.abs(bajada.value) / 1400, 0.25)
    t = `translate3d(${x.value}px, ${y.value + bajada.value}px, 0) scale(${escala.value * sBajada})`
  }
  // Sin tarjeta de la que salir (o con movimiento reducido), aparece y se va fundiendo.
  const enTransito = fase.value === 'abriendo' || fase.value === 'cerrando'
  return {
    ...caja,
    transform: t,
    opacity: enTransito && !vuelo.value ? 0 : 1,
    transition: transicion.value,
    // Durante el vuelo la foto lleva las esquinas de la tarjeta.
    borderRadius: vuelo.value ? `${12 / vuelo.value.s}px` : '0px',
  }
}

/** El fondo se aclara al arrastrar para cerrar, que es lo que dice "se va". */
const opacidadFondo = computed(() => {
  if (fase.value === 'abriendo' || fase.value === 'cerrando') return 0
  return 1 - Math.min(Math.abs(bajada.value) / 320, 0.85)
})

const mostrarControles = computed(
  () => fase.value === 'abierto' && controles.value && Math.abs(bajada.value) < 20,
)

const textoContador = computed(() => `${indice.value + 1} / ${n.value}`)
const urlOriginal = computed(() => {
  const img = props.imagenes[indice.value]
  return img?.original ?? img?.grande ?? img?.url ?? ''
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="fase !== 'cerrado'"
      ref="panel"
      role="dialog"
      aria-modal="true"
      :aria-label="`Fotos de ${titulo}`"
      class="mcm-visor fixed inset-0 z-[70] select-none"
    >
      <!-- Fondo -->
      <div
        class="mcm-visor-fondo absolute inset-0"
        aria-hidden="true"
        :style="{
          opacity: opacidadFondo,
          transition: animando || fase !== 'abierto' ? `opacity 260ms ${CURVA_BRIO}` : 'none',
        }"
      />

      <!-- Escenario: aquí viven los gestos -->
      <div
        ref="escenario"
        class="absolute inset-0 touch-none overflow-hidden"
        :class="escala > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'"
        @pointerdown="alBajar"
        @pointermove="alMover"
        @pointerup="alSoltar"
        @pointercancel="alCancelar"
        @dragstart.prevent
      >
        <div class="absolute inset-0" :style="estiloTira">
          <div
            v-for="{ i, k } in vecinas"
            :key="`${k}-${imagenes[i]?.url}`"
            class="absolute inset-0 flex items-center justify-center"
            :style="{ transform: `translate3d(${k * (anchoE + HUECO)}px, 0, 0)` }"
            :aria-hidden="k !== 0"
          >
            <div
              class="relative overflow-hidden will-change-transform"
              :style="estiloFoto(i, k)"
            >
              <img
                v-for="capa in capas(i)"
                :key="capa.url"
                :src="capa.url"
                :alt="k === 0 && capa.clave === 'base' ? `${titulo}, foto ${i + 1} de ${n}` : ''"
                decoding="async"
                draggable="false"
                class="absolute inset-0 size-full object-contain transition-opacity duration-300"
                :class="capa.clave === 'base' || cargadas[capa.url] ? 'opacity-100' : 'opacity-0'"
                @load="alCargar(i, capa.url, $event)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Barra de arriba -->
      <div
        class="mcm-visor-barra pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-6 transition-opacity duration-200"
        :class="mostrarControles ? 'opacity-100' : 'opacity-0'"
      >
        <span
          v-if="hayVarias"
          class="rounded-full bg-white/12 px-2.5 py-1 text-xs font-medium text-white/90 tabular-nums backdrop-blur-sm"
          aria-hidden="true"
        >
          {{ textoContador }}
        </span>
        <p class="min-w-0 flex-1 truncate px-1 text-sm font-medium text-white/90">{{ titulo }}</p>

        <span
          v-if="cargandoOriginal"
          class="mcm-visor-cargando size-4 rounded-full border-2 border-white/25 border-t-white/90"
          role="status"
          aria-label="Cargando la foto a máxima calidad"
        />

        <button
          type="button"
          class="mcm-visor-boton pointer-events-auto"
          :class="mostrarControles ? '' : 'pointer-events-none'"
          :aria-label="escala > 1.05 ? 'Ver la foto entera' : 'Ampliar la foto'"
          @click="alternarZoom"
        >
          <svg viewBox="0 0 24 24" class="size-[1.15rem]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
            <path d="M8 11h6" />
            <path v-if="escala <= 1.05" d="M11 8v6" />
          </svg>
        </button>
        <a
          :href="urlOriginal"
          target="_blank"
          rel="noopener"
          class="mcm-visor-boton pointer-events-auto hidden sm:flex"
          :class="mostrarControles ? '' : 'pointer-events-none'"
          aria-label="Abrir la foto original en otra pestaña"
          title="Abrir la original"
        >
          <svg viewBox="0 0 24 24" class="size-[1.1rem]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          </svg>
        </a>
        <button
          ref="botonCerrar"
          type="button"
          class="mcm-visor-boton pointer-events-auto"
          aria-label="Cerrar las fotos"
          @click="cerrar"
        >
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M18 6 6 18" /><path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      <!-- Flechas, sólo con ratón: en táctil se desliza -->
      <template v-if="hayVarias">
        <button
          type="button"
          class="mcm-visor-boton mcm-visor-flecha absolute top-1/2 left-4 z-10 hidden -translate-y-1/2 sm:flex"
          :class="mostrarControles ? 'opacity-100' : 'pointer-events-none opacity-0'"
          aria-label="Foto anterior"
          @click="ir(-1)"
        >
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <button
          type="button"
          class="mcm-visor-boton mcm-visor-flecha absolute top-1/2 right-4 z-10 hidden -translate-y-1/2 sm:flex"
          :class="mostrarControles ? 'opacity-100' : 'pointer-events-none opacity-0'"
          aria-label="Foto siguiente"
          @click="ir(1)"
        >
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </template>

      <!-- Miniaturas -->
      <div
        v-if="hayVarias"
        class="mcm-visor-pie pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center px-3 pt-8 pb-[max(0.875rem,env(safe-area-inset-bottom))] transition-opacity duration-200"
        :class="mostrarControles ? 'opacity-100' : 'opacity-0'"
      >
        <div ref="tira" class="pointer-events-auto flex max-w-full gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]" :class="mostrarControles ? '' : 'pointer-events-none'">
          <button
            v-for="(img, i) in imagenes"
            :key="img.url"
            type="button"
            class="size-12 shrink-0 overflow-hidden rounded-md ring-2 ring-offset-0 transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            :class="i === indice ? 'opacity-100 ring-white' : 'opacity-55 ring-transparent hover:opacity-90'"
            :aria-label="`Ver foto ${i + 1} de ${n}`"
            :aria-current="i === indice"
            @click="irA(i)"
          >
            <img :src="img.miniatura" alt="" class="size-full object-cover" draggable="false" />
          </button>
        </div>
      </div>

      <!-- Pista de gestos, una vez -->
      <Transition
        enter-active-class="transition duration-200"
        leave-active-class="transition duration-300"
        enter-from-class="opacity-0 translate-y-1"
        leave-to-class="opacity-0"
      >
        <p
          v-if="pista && fase === 'abierto'"
          class="pointer-events-none absolute inset-x-0 z-20 mx-auto w-max rounded-full bg-white/14 px-3.5 py-1.5 text-xs text-white backdrop-blur-md"
          :class="hayVarias ? 'bottom-28' : 'bottom-10'"
        >
          Pellizca o toca dos veces para ampliar
        </p>
      </Transition>

      <p class="sr-only" aria-live="polite">Foto {{ indice + 1 }} de {{ n }}</p>
    </div>
  </Teleport>
</template>
