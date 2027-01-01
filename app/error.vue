<script setup lang="ts">
import type { NuxtError } from '#app'

/**
 * La página a la que se llega cuando una dirección no existe o algo se rompe.
 * Sin ella salía la de Nuxt, en inglés y sin forma de volver a la tienda.
 */
const props = defineProps<{ error: NuxtError }>()

const noExiste = computed(() => props.error.status === 404)

const { atributo: temaAtributo } = useTema()

useHead({
  title: () => (noExiste.value ? 'Página no encontrada' : 'Algo ha fallado'),
  titleTemplate: '%s · Tienda MCM',
  htmlAttrs: { lang: 'es', 'data-tema': () => temaAtributo.value },
})

/** Vuelve al catálogo y limpia el error: con un enlace normal se quedaría puesto. */
const volver = () => clearError({ redirect: '/' })
</script>

<template>
  <main class="mx-auto max-w-lg px-4 py-16 text-center">
    <LogoMCM class="mx-auto size-12" />
    <div class="mt-6 rounded-xl border border-border bg-card p-8">
      <h1 class="text-xl font-semibold">
        {{ noExiste ? 'Esta página no existe' : 'Algo ha fallado' }}
      </h1>
      <p class="mt-2 text-sm text-muted-foreground">
        {{
          noExiste
            ? 'Puede que el enlace esté mal copiado o que la página haya cambiado de sitio.'
            : 'No es cosa tuya. Vuelve al catálogo y prueba otra vez; tu carrito sigue tal cual.'
        }}
      </p>
      <button
        type="button"
        class="mt-6 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover"
        @click="volver"
      >
        Volver al catálogo
      </button>
      <p class="mt-5 text-xs text-muted-foreground tabular-nums">Error {{ error.status }}</p>
      <div class="mx-auto mt-5 max-w-sm text-left">
        <ContactoAyuda variante="destacada" />
      </div>
    </div>
  </main>
</template>
