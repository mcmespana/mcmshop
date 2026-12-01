import { avisoEquipo, confirmacionCliente } from '../../utils/correo'
import { crearPedidoCompleto, type SolicitudPedido } from '../../utils/pedido'
import { verificarNotificacion } from '../../utils/redsys'
import { EVENTOS } from '../../../shared/utils/eventos'

interface PagoGuardado {
  solicitud: SolicitudPedido
  totalCentimos: number
  pedidoHoldedId?: string
  /** Número del tique, en ventas de evento: lo pregunta la pantalla de vuelta del banco. */
  numero?: string | null
  rechazado?: boolean
}

/**
 * Notificación de Redsys: servidor a servidor, y la ÚNICA fuente fiable de que
 * algo se ha pagado. La vuelta del navegador a la URL de OK no vale, porque el
 * cliente puede cerrar la pestaña o escribir esa URL a mano.
 *
 * Aquí es donde se crea el pedido en Holded, ya cobrado.
 *
 * Redsys reintenta si no recibe un 200, así que este endpoint tiene que ser
 * idempotente: si el pedido ya se creó, se responde 200 y no se crea otro.
 */
export default defineEventHandler(async (event) => {
  const cuerpo = await readBody<Record<string, string>>(event).catch(() => ({}))

  const respuesta = verificarNotificacion(cuerpo)
  if (!respuesta) {
    // Firma mal: o es un intento de colar un pago falso, o hay un problema de
    // configuración. En ningún caso se crea nada.
    console.error('[redsys] Notificación con firma no válida. Ignorada.')
    throw createError({ statusCode: 400, statusMessage: 'Firma no válida.' })
  }

  const almacen = useStorage('pagos')
  const guardado = await almacen.getItem<PagoGuardado>(respuesta.numeroPedido)

  if (!guardado) {
    console.error(`[redsys] Pago ${respuesta.numeroPedido} sin datos guardados.`)
    // 200 igualmente: reintentar no va a hacer aparecer los datos.
    return { recibido: true }
  }

  if (!respuesta.autorizada) {
    console.warn(
      `[redsys] Pago ${respuesta.numeroPedido} rechazado (código ${respuesta.codigoRespuesta}).`,
    )
    // Se marca en vez de borrar: la pantalla de vuelta del banco pregunta por
    // este pago y tiene que poder decir "no ha pasado" en vez de esperar sin fin.
    await almacen.setItem(respuesta.numeroPedido, { ...guardado, rechazado: true })
    return { recibido: true, autorizada: false }
  }

  if (guardado.rechazado) return { recibido: true, autorizada: false }

  // Ya creado en un reintento anterior: no se duplica.
  if (guardado.pedidoHoldedId) {
    return { recibido: true, autorizada: true, id: guardado.pedidoHoldedId }
  }

  // El importe cobrado tiene que ser el que se preparó. Si no cuadra, se registra
  // y NO se crea el pedido a ciegas: es mejor una llamada del equipo que un
  // documento con un importe que nadie sabe de dónde sale.
  if (respuesta.importeCentimos !== guardado.totalCentimos) {
    console.error(
      `[redsys] Importe distinto en ${respuesta.numeroPedido}: ` +
        `cobrado ${respuesta.importeCentimos}, esperado ${guardado.totalCentimos}.`,
    )
    return { recibido: true, autorizada: true, discrepancia: true }
  }

  const { id, totalCentimos, lineasCorreo, numero, entregaMcmLocal } = await crearPedidoCompleto(
    { ...guardado.solicitud, referenciaPago: respuesta.codigoAutorizacion ?? undefined },
    'tarjeta',
  )

  await almacen.setItem(respuesta.numeroPedido, { ...guardado, pedidoHoldedId: id, numero })

  const paraCorreo = {
    cliente: {
      nombre: guardado.solicitud.cliente.nombre,
      email: guardado.solicitud.cliente.email,
    },
    lineas: lineasCorreo,
    totalCentimos,
    modo: guardado.solicitud.modo,
    formaDePago: 'tarjeta' as const,
    transporte: guardado.solicitud.transporte,
    notas: guardado.solicitud.notas,
    // Se mira la existencia y no si sigue activo: un pago de las 23:59 del último
    // día puede notificarse ya pasada la medianoche.
    evento: EVENTOS.find((e) => e.id === guardado.solicitud.evento)?.nombre,
    entregaMcmLocal: entregaMcmLocal ?? undefined,
  }
  event.waitUntil(
    Promise.allSettled([
      confirmacionCliente(paraCorreo),
      avisoEquipo({ ...paraCorreo, idPedido: id }),
    ]),
  )

  return { recibido: true, autorizada: true, id }
})
