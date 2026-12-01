<script setup lang="ts">
import type { ImagenCatalogo } from '~~/server/utils/catalogo'
import IconoCamiseta from '~/components/IconoCamiseta.vue'
import IconoSudadera from '~/components/IconoSudadera.vue'
import IconoPanuelo from '~/components/IconoPanuelo.vue'
import IconoOtros from '~/components/IconoOtros.vue'

const props = defineProps<{
  imagenes: ImagenCatalogo[]
  alt: string
  /** Color elegido ahora mismo, para saltar a su foto si está identificada. */
  color?: string | null
}>()

const indiceManual = ref<number | null>(null)

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Si la descripción de la foto en Holded nombra el color, se salta a esa foto al
 * elegirlo. Mientras las descripciones estén vacías esto no hace nada y la
 * galería se comporta como una galería normal.
 */
const indicePorColor = computed(() => {
  if (!props.color) return null
  const objetivo = normalizar(props.color)
  const i = props.imagenes.findIndex((img) => {
    if (!img.descripcion) return false
    const d = normalizar(img.descripcion)
    return d === objetivo || d.includes(objetivo) || objetivo.includes(d)
  })
  return i === -1 ? null : i
})

// La elección manual manda mientras no cambie el color.
watch(indicePorColor, () => {
  indiceManual.value = null
})

const indice = computed(() => indiceManual.value ?? indicePorColor.value ?? 0)
const actual = computed(() => props.imagenes[indice.value] ?? null)
const hayVarias = computed(() => props.imagenes.length > 1)

/**
 * Tocar la foto la abre en grande (`VisorFotos`), que es lo que la gente espera
 * de una foto de producto. Para pasar de foto sin abrirla: deslizar a los lados
 * sobre la tarjeta, o los puntos de abajo.
 */
const raiz = ref<HTMLElement | null>(null)
const visorAbierto = ref(false)
const indiceVisor = ref(0)

function abrirVisor() {
  indiceVisor.value = indice.value
  visorAbierto.value = true
}

// Lo que se ve en el visor se queda en la tarjeta: al cerrar, la foto vuelve a su sitio.
watch(indiceVisor, (i) => {
  if (visorAbierto.value) indiceManual.value = i
})

function pasar(delta: number) {
  const n = props.imagenes.length
  indiceManual.value = (indice.value + delta + n) % n
}

let inicioDesliz: { x: number; y: number } | null = null
let huboDesliz = false

function alBajar(e: PointerEvent) {
  inicioDesliz = { x: e.clientX, y: e.clientY }
  huboDesliz = false
}

function alSoltar(e: PointerEvent) {
  if (!inicioDesliz) return
  const dx = e.clientX - inicioDesliz.x
  const dy = e.clientY - inicioDesliz.y
  inicioDesliz = null
  if (hayVarias.value && Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    huboDesliz = true
    pasar(dx < 0 ? 1 : -1)
  }
}

function alPulsar() {
  // Un deslizamiento también acaba en `click`: ése no abre el visor.
  if (huboDesliz) {
    huboDesliz = false
    return
  }
  abrirVisor()
}

/**
 * Producto sin foto: en vez de un hueco gris se pinta la silueta de su categoría,
 * deducida del nombre igual que los filtros del catálogo. No es un dato de Holded
 * — es que una tarjeta vacía parece un error, y así parece una tarjeta.
 */
const iconoVacio = computed(() => {
  const n = normalizar(props.alt)
  if (/camiseta/.test(n)) return IconoCamiseta
  if (/sudadera/.test(n)) return IconoSudadera
  if (/pa[nñ]uelo/.test(n)) return IconoPanuelo
  return IconoOtros
})
</script>

<template>
  <div ref="raiz" class="relative aspect-square overflow-hidden bg-background">
    <template v-if="actual">
      <Transition
        mode="out-in"
        enter-active-class="transition duration-200 ease-out"
        leave-active-class="transition duration-150 ease-in"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
      >
        <NuxtImg
          :key="actual.url"
          :src="actual.url"
          :alt="alt"
          loading="lazy"
          format="webp"
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 320px"
          class="size-full object-cover"
        />
      </Transition>

      <!-- Toda la foto es el botón de "ver en grande"; deslizar sobre ella pasa de foto. -->
      <button
        type="button"
        class="absolute inset-0 z-10 cursor-zoom-in touch-pan-y focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset focus-visible:outline-none"
        :aria-label="
          hayVarias
            ? `Ver en grande las fotos de ${alt} (${indice + 1} de ${imagenes.length})`
            : `Ver en grande la foto de ${alt}`
        "
        @pointerdown="alBajar"
        @pointerup="alSoltar"
        @click="alPulsar"
      />

      <!-- Pista de que se amplía: siempre visible, en táctil no hay hover (§3.7). -->
      <span
        class="pointer-events-none absolute right-2 bottom-2 z-20 flex size-7 items-center justify-center rounded-full bg-black/35 text-white opacity-80 backdrop-blur-sm transition duration-150 group-hover:opacity-100"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" />
        </svg>
      </span>

      <!-- Miniaturas sólo si hay más de una foto -->
      <div
        v-if="hayVarias"
        class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center gap-1.5 bg-gradient-to-t from-black/35 to-transparent p-2"
      >
        <button
          v-for="(img, i) in imagenes"
          :key="img.url"
          type="button"
          :aria-label="`Ver foto ${i + 1} de ${imagenes.length}`"
          :aria-current="i === indice"
          class="pointer-events-auto size-2 rounded-full transition"
          :class="i === indice ? 'w-5 bg-white' : 'bg-white/55 hover:bg-white/80'"
          @click="indiceManual = i"
        />
      </div>
    </template>

    <div
      v-else
      class="flex size-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-primary/8 via-background to-primary/12"
    >
      <!-- Trama diagonal muy tenue: da textura sin competir con las tarjetas que sí tienen foto. -->
      <div
        class="absolute inset-0 opacity-[0.07]"
        aria-hidden="true"
        style="
          background-image: repeating-linear-gradient(
            45deg,
            currentColor 0 1px,
            transparent 1px 9px
          );
        "
      />
      <component :is="iconoVacio" class="relative size-14 opacity-90" />
      <span class="relative text-xs text-muted-foreground">Foto en camino</span>
    </div>

    <VisorFotos
      v-if="imagenes.length"
      v-model="visorAbierto"
      v-model:indice="indiceVisor"
      :imagenes="imagenes"
      :titulo="alt"
      :origen="raiz"
    />
  </div>
</template>
