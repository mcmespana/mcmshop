/**
 * Lo poco que la tienda recuerda de quien entra con Google, aparte de lo que
 * ya está en Holded: de momento, su teléfono, para no pedírselo cada vez.
 *
 * Vive en el almacén (Redis en producción, sin caducidad) y no en la ficha de
 * Holded a propósito: la API de contactos sólo deja reemplazar la ficha ENTERA,
 * y reescribir un contacto para guardar un teléfono es arriesgar el resto de
 * sus datos. Al crear un contacto nuevo el teléfono sí se guarda en Holded.
 */

import { obtenerContacto } from './holded'
import type { Sesion } from './sesion'

interface Perfil {
  telefono?: string
}

function clave(email: string): string {
  return email.trim().toLowerCase()
}

export async function guardarTelefono(email: string, telefono: string): Promise<void> {
  const limpio = telefono.trim()
  if (limpio.replace(/\D/g, '').length < 9) return
  const almacen = useStorage('perfiles')
  const actual = (await almacen.getItem<Perfil>(clave(email))) ?? {}
  if (actual.telefono === limpio) return
  await almacen.setItem(clave(email), { ...actual, telefono: limpio })
}

/** El teléfono guardado de esta persona; si no hay, el de su ficha de Holded. */
export async function telefonoDe(sesion: Sesion): Promise<string | null> {
  const perfil = await useStorage('perfiles').getItem<Perfil>(clave(sesion.email))
  if (perfil?.telefono) return perfil.telefono
  if (!sesion.contactoId || sesion.esDelegacion) return null
  const contacto = await obtenerContacto(sesion.contactoId).catch(() => null)
  return contacto?.mobile || contacto?.phone || null
}
