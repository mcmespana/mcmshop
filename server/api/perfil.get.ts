import { leerSesion } from '../utils/sesion'
import { telefonoDe } from '../utils/perfil'

/** Datos para rellenar el checkout de quien ha entrado con Google. Sólo los suyos. */
export default defineEventHandler(async (event) => {
  const sesion = await leerSesion(event)
  if (!sesion) return { telefono: null }
  return { telefono: await telefonoDe(sesion).catch(() => null) }
})
