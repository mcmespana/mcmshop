import { z } from 'zod'
import { filtrarPorModo, obtenerCatalogo } from '../utils/catalogo'
import { ordenarPorCategoria } from '../../shared/utils/categorias'

const consulta = z.object({
  modo: z.enum(['b2b', 'b2c']).default('b2c'),
})

export default defineEventHandler(async (event) => {
  const validacion = consulta.safeParse(getQuery(event))
  if (!validacion.success) {
    throw createError({ statusCode: 400, statusMessage: 'El modo del catálogo es b2b o b2c.' })
  }
  const { modo } = validacion.data

  const catalogo = await obtenerCatalogo()

  return {
    modo,
    // Agrupado por secciones, en el orden de cada público (ver categorias.ts).
    productos: ordenarPorCategoria(filtrarPorModo(catalogo, modo), modo),
    generadoEn: catalogo.generadoEn,
    // Diagnóstico para el equipo, no para el cliente final.
    diagnostico: {
      sinEtiquetar: catalogo.sinEtiquetar,
      excluidos: catalogo.excluidos,
      avisos: catalogo.avisos,
    },
  }
})
