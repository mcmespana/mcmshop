import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: ['@nuxt/image'],

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      /*
        El SVG lo usan los navegadores modernos y escala sin pixelarse; los PNG
        cubren al resto, y el .ico va para quien lo pide a pelo en la raíz sin
        mirar estas etiquetas. El de 180 es el que usa iOS al añadir a inicio.
      */
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      ],
      meta: [
        /*
          Color de la barra del navegador en móvil. En claro es el verde de la
          Tienda —el mismo #13684b del logo y de `--color-acento`—; en oscuro,
          el lienzo, porque la barra imita a la página y no a la marca.

          Se queda fijo aunque el acento pase a azul en modo delegación, por la
          misma razón que el logo: algo que cambia de color deja de identificar.
        */
        { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#13684b' },
        { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#161310' },
      ],
    },
  },

  vite: {
    plugins: [tailwindcss()],
  },

  runtimeConfig: {
    // Privado: solo servidor.
    holdedApiKey: '',
    sessionSecret: '',
    googleClientId: '',
    googleClientSecret: '',
    // Secreto compartido que Holded no firma: se pasa en la URL del webhook.
    webhookSecret: '',
    // Almacén del que se lee el stock. Vacío = suma de todos.
    warehouseId: '',
    // Correo saliente.
    resendApiKey: '',
    correoRemitente: '',
    correoEquipo: '',
    /**
     * Aprobar el pedido nada más crearlo le asigna número de serie y lo deja como
     * los que hace el equipo a mano. Por defecto no, para que alguien revise
     * antes: el formulario es público y la numeración no se recupera.
     */
    aprobarPedidos: false,
    /**
     * Se salta el filtro por tag `b2b`/`b2c` y muestra todo el catálogo. Sólo para
     * probar antes de haber etiquetado nada en Holded: en producción va a false,
     * porque que un producto salga a la venta debe ser una decisión explícita.
     */
    catalogoSinFiltro: false,
    // Redsys (TPV de Banco Sabadell). Ver PUESTA_EN_MARCHA.md, punto 6.
    redsysComercio: '',
    redsysTerminal: '001',
    redsysClave: '',
    /** `pruebas` o `produccion`. Cada entorno tiene SU PROPIA clave de firma. */
    redsysEntorno: 'pruebas',
    /**
     * Clave del TPV del equipo (`/tpv`). Vacía = TPV cerrado para todo el mundo:
     * desde ahí se apuntan ventas como cobradas sin que nadie lo compruebe.
     */
    tpvClave: '',
    /** `true` abre el TPV sin clave. Temporal: se cierra quitando NUXT_TPV_LIBRE. */
    tpvLibre: false,
    /**
     * Contacto de Holded al que van las ventas del TPV hechas sin nombre ni
     * correo («Venta Camisetas/Sudaderas MC Presenciales»). Se puede cambiar con
     * NUXT_TPV_CONTACTO_GENERICO sin tocar código.
     */
    tpvContactoGenerico: '6b0eaad8caf01d112e0d1d33',
    public: {
      siteUrl: 'http://localhost:3000',
    },
  },

  image: {
    // Las fotos de producto viven en el bucket público de Holded.
    domains: ['storage.googleapis.com'],
  },

  routeRules: {
    /*
      El catálogo NO se cachea en el CDN. La ISR de Vercel guarda una única copia
      por ruta, ignorando la query y las cookies: la primera respuesta que se
      generase (normalmente la de un particular, B2C) se servía después a todo el
      mundo, así que las delegaciones veían el catálogo B2C y los productos con
      sólo el tag `b2b` no aparecían nunca.

      No hace falta esa caché: `obtenerCatalogo()` ya guarda el catálogo de Holded
      cinco minutos con stale-while-revalidate, que es lo caro. Lo único que se
      hace por petición es filtrar por público, que son unos milisegundos.
    */
    '/': { isr: false },
    '/api/catalogo': { isr: false },
    // Nada de cachear lo que depende de la sesión o muta datos.
    '/checkout': { isr: false },
    '/api/pedidos': { isr: false },
    /*
      Redsys deriva la clave de firma con 3DES (`node:crypto`), que no existe en
      runtime edge. En Vercel el preset por defecto ya despliega funciones Node,
      así que esto funciona tal cual; lo que NO se puede hacer es cambiar el
      proyecto al preset `vercel-edge` sin sacar antes estas rutas.
    */
    '/api/pago/**': { isr: false },
    '/api/tpv/**': { isr: false },
    '/tpv': { isr: false },
  },
})
