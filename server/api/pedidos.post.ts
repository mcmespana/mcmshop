import { z } from 'zod'
import { avisoEquipo, confirmacionCliente } from '../utils/correo'
import { limitarPeticiones } from '../utils/limite'
import { crearPedidoCompleto, nombreMcmLocal } from '../utils/pedido'
import { leerSesion, type Sesion } from '../utils/sesion'
import { guardarTelefono } from '../utils/perfil'
import { eventoActivo } from '../../shared/utils/eventos'

const esquemaBase = z.object({
  /** Identificador que genera el navegador para que un reintento no duplique el pedido. */
  claveIdempotencia: z.string().min(8).max(100),
  modo: z.enum(['b2b', 'b2c']),
  /**
   * Sólo transferencia, bizum, lo del puesto, o `pendiente` (reservar sin
   * pagar, que sólo se acepta con alguna reserva en el carrito). Pagar con tarjeta va por /api/pago/iniciar, que
   * comparte este esquema pero nunca llega a crear el pedido con él — lo crea
   * la notificación de Redsys, una vez que el banco confirma el cobro.
   */
  formaDePago: z.enum(['transferencia', 'bizum', 'efectivo', 'datafono', 'pendiente']).optional(),
  transporte: z.enum(['consolacion', 'mensajeria', 'en-mano']),
  /** Id del evento presencial, si el pedido se hace en un puesto. */
  evento: z.string().max(60).optional(),
  /** Fecha límite deseada, sólo con transporte Consolación. Vacío = sin fecha concreta. */
  fechaLimite: z.string().optional(),
  lineas: z
    .array(
      z.object({
        productoId: z.string().min(1),
        varianteId: z.string().min(1).nullable(),
        cantidad: z.number().int().min(1).max(999),
      }),
    )
    .min(1)
    .max(60),
  cliente: z.object({
    email: z.email().optional(),
    nombre: z.string().min(2).max(120),
    telefono: z.string().max(40).optional(),
    cif: z.string().max(20).optional(),
    direccion: z.string().max(200).optional(),
    poblacion: z.string().max(120).optional(),
    provincia: z.string().max(120).optional(),
    codigoPostal: z.string().max(12).optional(),
  }),
  /** Persona concreta que hace el pedido dentro de la delegación. */
  personaContacto: z.string().max(120).optional(),
  /** Pedido personal que se hace llegar a través de esta MCM Local (contacto de Holded). */
  mcmLocalEntrega: z
    .string()
    .regex(/^[a-f0-9]{24}$/)
    .optional(),
  notas: z.string().max(1000).optional(),
})

/**
 * Las reglas del modo evento, en el servidor y no sólo en la pantalla: el
 * formulario es público y cualquiera puede mandar lo que quiera.
 *
 *  - Fuera de un evento activo: correo obligatorio, y ni efectivo ni entrega en
 *    mano (nadie va a estar en un puesto para cobrarlo ni para darlo).
 *  - Dentro: correo opcional, y la entrega es siempre en mano.
 */
export const esquemaPedido = esquemaBase.superRefine((datos, ctx) => {
  const evento = eventoActivo(datos.evento)
  if (datos.evento && !evento) {
    ctx.addIssue({ code: 'custom', message: 'evento-cerrado', path: ['evento'] })
    return
  }
  if (evento) {
    if (datos.transporte !== 'en-mano') {
      ctx.addIssue({ code: 'custom', message: 'en-mano', path: ['transporte'] })
    }
    // El datáfono sólo existe en los eventos que lo llevan.
    if (datos.formaDePago === 'datafono' && !evento.datafono) {
      ctx.addIssue({ code: 'custom', message: 'sin-datafono', path: ['formaDePago'] })
    }
    // En el puesto se paga ahí mismo, también lo reservado: es lo que se traza.
    if (datos.formaDePago === 'pendiente') {
      ctx.addIssue({ code: 'custom', message: 'pagar-en-puesto', path: ['formaDePago'] })
    }
    return
  }
  if (!datos.cliente.email) ctx.addIssue({ code: 'custom', message: 'email', path: ['cliente'] })
  // Por ahora los pedidos personales sólo van con Transporte Consolación (o a
  // través de su MCM Local, que también lo es). La mensajería, sólo delegaciones.
  if (datos.modo === 'b2c' && datos.transporte === 'mensajeria') {
    ctx.addIssue({ code: 'custom', message: 'sin-mensajeria', path: ['transporte'] })
  }
  if (datos.mcmLocalEntrega && (datos.modo !== 'b2c' || datos.transporte !== 'consolacion')) {
    ctx.addIssue({ code: 'custom', message: 'mcmlocal', path: ['mcmLocalEntrega'] })
  }
  if (
    datos.formaDePago === 'efectivo' ||
    datos.formaDePago === 'datafono' ||
    datos.transporte === 'en-mano'
  ) {
    ctx.addIssue({ code: 'custom', message: 'solo-evento', path: ['formaDePago'] })
  }
})

/** Mensaje para quien abrió la tienda en modo evento y el evento ya terminó. */
export const MENSAJE_EVENTO_CERRADO =
  'El evento ya ha terminado, así que no se puede pagar en el puesto. Recarga la página para pedir online.'

/** La MCM Local elegida para la entrega existe y es una MCM Local. Si no, 400. */
export async function comprobarMcmLocalEntrega(id: string | undefined): Promise<void> {
  if (!id) return
  if (!(await nombreMcmLocal(id))) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Esa MCM Local no aparece. Elige otra de la lista o pon tu dirección.',
    })
  }
}

/** Con la sesión iniciada, el teléfono que escribe se recuerda para la próxima vez. */
export async function recordarTelefono(sesion: Sesion | null, telefono: string | undefined): Promise<void> {
  if (!sesion || sesion.esDelegacion || !telefono) return
  await guardarTelefono(sesion.email, telefono).catch(() => {})
}

export function errorDeValidacion(error: z.ZodError): never {
  const motivo = (m: string) => error.issues.some((i) => i.message === m)
  throw createError({
    statusCode: 400,
    statusMessage: motivo('evento-cerrado')
      ? MENSAJE_EVENTO_CERRADO
      : motivo('sin-mensajeria')
        ? 'Por ahora los pedidos personales sólo se envían con Transporte Consolación.'
        : 'Faltan datos del pedido o el carrito está vacío. Revisa el formulario.',
  })
}

export default defineEventHandler(async (event) => {
  // Un cuerpo mal formado es culpa de quien llama: 400, no 500. Y sin devolver el
  // detalle de zod, que sólo sirve para exponer nombres de campos internos.
  const validacion = esquemaPedido.safeParse(await readBody(event))
  if (!validacion.success) errorDeValidacion(validacion.error)
  const datos = validacion.data

  // Un pedido cada pocos minutos por IP es de sobra para el volumen real y evita
  // que el formulario público se convierta en una manguera hacia el ERP.
  //
  // Menos en un evento: la tablet del puesto, o todos los móviles en la misma
  // wifi, salen por la misma IP, y con cinco pedidos se quedaría la cola parada.
  // Sólo vale mientras el evento está en fechas, así que el agujero dura días.
  await limitarPeticiones(
    event,
    eventoActivo(datos.evento)
      ? { clave: 'pedidos-evento', maximo: 60, ventanaSegundos: 300 }
      : { clave: 'pedidos', maximo: 5, ventanaSegundos: 300 },
  )

  // Este endpoint sólo crea pedidos ya decididos por transferencia o Bizum: si
  // llega sin forma de pago (o con "tarjeta", que no es una opción válida aquí),
  // es que algo en el cliente se ha saltado el paso, y no se adivina qué poner.
  if (!datos.formaDePago) {
    throw createError({ statusCode: 400, statusMessage: 'Falta indicar cómo se va a pagar.' })
  }

  const almacen = useStorage('pedidos')

  // Un reintento tras un timeout no puede crear un segundo pedido en Holded.
  const yaHecho = await almacen.getItem<{ id: string; numero?: string | null }>(
    datos.claveIdempotencia,
  )
  if (yaHecho) return { id: yaHecho.id, numero: yaHecho.numero ?? null, repetido: true }

  await comprobarMcmLocalEntrega(datos.mcmLocalEntrega)
  const sesion = await leerSesion(event)
  await recordarTelefono(sesion, datos.cliente.telefono)

  const { id, totalCentimos, lineasCorreo, numero, entregaMcmLocal } = await crearPedidoCompleto(
    {
      ...datos,
      contactoConocido:
        datos.cliente.email && sesion?.email === datos.cliente.email ? sesion.contactoId : null,
    },
    datos.formaDePago,
  )

  await almacen.setItem(datos.claveIdempotencia, { id, numero })

  // Los correos van después de guardar la idempotencia y sin bloquear: el pedido
  // ya existe y un fallo de Resend no puede convertirse en un error que empuje al
  // cliente a reintentar.
  const paraCorreo = {
    cliente: { nombre: datos.cliente.nombre, email: datos.cliente.email },
    lineas: lineasCorreo,
    totalCentimos,
    modo: datos.modo,
    formaDePago: datos.formaDePago,
    transporte: datos.transporte,
    notas: datos.notas,
    evento: eventoActivo(datos.evento)?.nombre,
    entregaMcmLocal: entregaMcmLocal ?? undefined,
  }
  event.waitUntil(
    Promise.allSettled([
      confirmacionCliente(paraCorreo),
      avisoEquipo({ ...paraCorreo, idPedido: id }),
    ]),
  )

  return { id, numero, repetido: false, totalCentimos }
})
