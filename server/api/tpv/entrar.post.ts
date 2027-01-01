import { z } from 'zod'
import { limitarPeticiones } from '../../utils/limite'
import { abrirTpv, claveTpvCorrecta, tpvConfigurado } from '../../utils/tpv'

/** Entrar al TPV con la clave del equipo. */
export default defineEventHandler(async (event) => {
  // Una clave corta se adivina probando: diez intentos cada diez minutos por IP.
  await limitarPeticiones(event, { clave: 'tpv-entrar', maximo: 10, ventanaSegundos: 600 })

  if (!tpvConfigurado()) {
    throw createError({
      statusCode: 503,
      statusMessage: 'El TPV no tiene clave configurada (NUXT_TPV_CLAVE en Vercel).',
    })
  }

  // Sin clave, o con algo que no es un texto, es lo mismo que una clave equivocada.
  const validacion = z.object({ clave: z.string().max(100) }).safeParse(await readBody(event))
  if (!validacion.success || !claveTpvCorrecta(validacion.data.clave)) {
    throw createError({ statusCode: 401, statusMessage: 'Esa no es la clave del TPV.' })
  }

  await abrirTpv(event)
  return { ok: true }
})
