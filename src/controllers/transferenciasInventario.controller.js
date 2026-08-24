import pool from '../config/database.js'

const idValido = (valor) => {
  const id = Number(valor)
  return Number.isInteger(id) && id > 0 ? id : null
}

const texto = (valor, maximo) => {
  const limpio = String(valor ?? '').trim()
  return limpio ? limpio.slice(0, maximo) : null
}

const redondear = (valor) => Math.round(Number(valor) * 10000) / 10000

const generarFolio = async (connection) => {
  const [rows] = await connection.query(`
    SELECT ultimo_numero
    FROM secuencias_transferencias
    WHERE prefijo = 'TRF'
    LIMIT 1
    FOR UPDATE
  `)

  if (rows.length === 0) {
    throw new Error('No existe la secuencia de transferencias.')
  }

  const siguiente = Number(rows[0].ultimo_numero) + 1
  await connection.query(`
    UPDATE secuencias_transferencias
    SET ultimo_numero = ?
    WHERE prefijo = 'TRF'
  `, [siguiente])

  return `TRF-${String(siguiente).padStart(6, '0')}`
}

const normalizarDetalles = (detalles) => {
  if (!Array.isArray(detalles)) return []
  return detalles.map((detalle) => ({
    producto_id: idValido(detalle.producto_id),
    cantidad: redondear(detalle.cantidad),
  }))
}

const validarDetalles = (detalles) => {
  if (detalles.length === 0) return 'Agrega al menos un artículo a la transferencia.'
  if (detalles.some((d) => !d.producto_id)) return 'Todos los artículos deben ser válidos.'
  if (detalles.some((d) => !Number.isFinite(d.cantidad) || d.cantidad <= 0)) {
    return 'Todas las cantidades deben ser mayores que cero.'
  }
  if (new Set(detalles.map((d) => d.producto_id)).size !== detalles.length) {
    return 'No se puede repetir un artículo en la transferencia.'
  }
  return null
}

export const obtenerTransferenciasInventario = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        t.id,
        t.folio,
        t.usuario_id,
        CONCAT_WS(' ', u.nombre, u.apellido) AS usuario,
        t.ubicacion_origen_id,
        CONCAT(ao.nombre, ' - ', uo.nombre) AS origen,
        t.ubicacion_destino_id,
        CASE
          WHEN ad.es_sistema = 1 THEN 'Sin almacén / Pendiente de asignación'
          ELSE CONCAT(ad.nombre, ' - ', ud.nombre)
        END AS destino,
        t.motivo,
        t.referencia,
        t.estado,
        t.fecha_transferencia,
        COUNT(td.id) AS total_articulos,
        COALESCE(SUM(td.cantidad), 0) AS cantidad_total
      FROM transferencias_inventario t
      INNER JOIN usuarios u ON u.id = t.usuario_id
      INNER JOIN ubicaciones_almacen uo ON uo.id = t.ubicacion_origen_id
      INNER JOIN almacenes ao ON ao.id = uo.almacen_id
      INNER JOIN ubicaciones_almacen ud ON ud.id = t.ubicacion_destino_id
      INNER JOIN almacenes ad ON ad.id = ud.almacen_id
      LEFT JOIN transferencia_inventario_detalles td
        ON td.transferencia_id = t.id
      GROUP BY t.id
      ORDER BY t.fecha_transferencia DESC, t.id DESC
    `)

    return res.json({ success: true, data: rows })
  } catch (error) {
    console.error('Error al obtener transferencias:', error)
    return res.status(500).json({
      success: false,
      message: 'No se pudieron obtener las transferencias de inventario.',
    })
  }
}

export const obtenerTransferenciaInventario = async (req, res) => {
  const id = idValido(req.params.id)
  if (!id) return res.status(400).json({ success: false, message: 'La transferencia no es válida.' })

  try {
    const [transferencias] = await pool.query(`
      SELECT
        t.*,
        CONCAT_WS(' ', u.nombre, u.apellido) AS usuario,
        CONCAT(ao.nombre, ' - ', uo.nombre) AS origen,
        CASE
          WHEN ad.es_sistema = 1 THEN 'Sin almacén / Pendiente de asignación'
          ELSE CONCAT(ad.nombre, ' - ', ud.nombre)
        END AS destino
      FROM transferencias_inventario t
      INNER JOIN usuarios u ON u.id = t.usuario_id
      INNER JOIN ubicaciones_almacen uo ON uo.id = t.ubicacion_origen_id
      INNER JOIN almacenes ao ON ao.id = uo.almacen_id
      INNER JOIN ubicaciones_almacen ud ON ud.id = t.ubicacion_destino_id
      INNER JOIN almacenes ad ON ad.id = ud.almacen_id
      WHERE t.id = ?
      LIMIT 1
    `, [id])

    if (transferencias.length === 0) {
      return res.status(404).json({ success: false, message: 'Transferencia no encontrada.' })
    }

    const [detalles] = await pool.query(`
      SELECT
        td.id,
        td.producto_id,
        p.codigo,
        p.nombre AS producto,
        p.tipo,
        p.unidad_medida,
        td.cantidad
      FROM transferencia_inventario_detalles td
      INNER JOIN productos p ON p.id = td.producto_id
      WHERE td.transferencia_id = ?
      ORDER BY p.nombre
    `, [id])

    return res.json({
      success: true,
      data: { ...transferencias[0], detalles },
    })
  } catch (error) {
    console.error('Error al obtener transferencia:', error)
    return res.status(500).json({ success: false, message: 'No se pudo obtener la transferencia.' })
  }
}

export const crearTransferenciaInventario = async (req, res) => {
  const origenId = idValido(req.body.ubicacion_origen_id)
  const destinoId = idValido(req.body.ubicacion_destino_id)
  const motivo = texto(req.body.motivo, 255)
  const referencia = texto(req.body.referencia, 100)
  const detalles = normalizarDetalles(req.body.detalles)
  const errorDetalles = validarDetalles(detalles)

  if (!origenId || !destinoId) {
    return res.status(400).json({ success: false, message: 'Selecciona las ubicaciones de origen y destino.' })
  }
  if (origenId === destinoId) {
    return res.status(400).json({ success: false, message: 'El origen y el destino deben ser diferentes.' })
  }
  if (!motivo) {
    return res.status(400).json({ success: false, message: 'El motivo de la transferencia es obligatorio.' })
  }
  if (errorDetalles) {
    return res.status(400).json({ success: false, message: errorDetalles })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [ubicaciones] = await connection.query(`
      SELECT
        u.id,
        u.nombre AS ubicacion,
        a.id AS almacen_id,
        a.nombre AS almacen,
        a.tipo_almacen,
        a.modalidad_externa,
        a.es_sistema
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a ON a.id = u.almacen_id
      WHERE u.id IN (?, ?)
        AND u.eliminado = 0
        AND a.eliminado = 0
        AND u.activo = 1
        AND a.activo = 1
      ORDER BY u.id
      FOR UPDATE
    `, [origenId, destinoId])

    if (ubicaciones.length !== 2) {
      await connection.rollback()
      return res.status(400).json({ success: false, message: 'El origen o el destino no están disponibles.' })
    }

    const origen = ubicaciones.find((u) => Number(u.id) === origenId)
    const destino = ubicaciones.find((u) => Number(u.id) === destinoId)

    if (destino.tipo_almacen === 'Externo' && destino.modalidad_externa === 'Venta') {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: 'Un almacén externo de Venta no recibe inventario de SOLO. Registra la entrega desde Logística.',
      })
    }

    const folio = await generarFolio(connection)
    const [transferencia] = await connection.query(`
      INSERT INTO transferencias_inventario (
        folio, usuario_id, ubicacion_origen_id, ubicacion_destino_id,
        motivo, referencia, estado
      ) VALUES (?, ?, ?, ?, ?, ?, 'Completada')
    `, [folio, req.user.id, origenId, destinoId, motivo, referencia])

    const transferenciaId = transferencia.insertId

    for (const detalle of detalles) {
      const [productos] = await connection.query(`
        SELECT id, codigo, nombre, unidad_medida, activo
        FROM productos
        WHERE id = ?
        LIMIT 1
      `, [detalle.producto_id])

      if (productos.length === 0 || Number(productos[0].activo) !== 1) {
        throw new Error(`El artículo ${detalle.producto_id} no existe o está inactivo.`)
      }

      const [inventarioOrigen] = await connection.query(`
        SELECT id, cantidad, cantidad_reservada
        FROM inventario
        WHERE producto_id = ? AND ubicacion_id = ?
        LIMIT 1
        FOR UPDATE
      `, [detalle.producto_id, origenId])

      if (inventarioOrigen.length === 0) {
        throw new Error(`${productos[0].codigo}: no existe inventario en la ubicación de origen.`)
      }

      const fisica = Number(inventarioOrigen[0].cantidad)
      const reservada = Number(inventarioOrigen[0].cantidad_reservada)
      const disponible = redondear(fisica - reservada)

      if (detalle.cantidad > disponible) {
        throw new Error(
          `${productos[0].codigo}: disponible ${disponible} ${productos[0].unidad_medida}; solicitado ${detalle.cantidad}.`
        )
      }

      const nuevaCantidadOrigen = redondear(fisica - detalle.cantidad)
      await connection.query(`
        UPDATE inventario SET cantidad = ? WHERE id = ?
      `, [nuevaCantidadOrigen, inventarioOrigen[0].id])

      const [inventarioDestino] = await connection.query(`
        SELECT id, cantidad
        FROM inventario
        WHERE producto_id = ? AND ubicacion_id = ?
        LIMIT 1
        FOR UPDATE
      `, [detalle.producto_id, destinoId])

      const destinoTexto = `${destino.almacen} - ${destino.ubicacion}`.slice(0, 100)
      if (inventarioDestino.length === 0) {
        await connection.query(`
          INSERT INTO inventario (
            producto_id, ubicacion_id, cantidad, cantidad_reservada, ubicacion
          ) VALUES (?, ?, ?, 0, ?)
        `, [detalle.producto_id, destinoId, detalle.cantidad, destinoTexto])
      } else {
        await connection.query(`
          UPDATE inventario
          SET cantidad = ?, ubicacion = ?
          WHERE id = ?
        `, [
          redondear(Number(inventarioDestino[0].cantidad) + detalle.cantidad),
          destinoTexto,
          inventarioDestino[0].id,
        ])
      }

      await connection.query(`
        INSERT INTO transferencia_inventario_detalles (
          transferencia_id, producto_id, cantidad
        ) VALUES (?, ?, ?)
      `, [transferenciaId, detalle.producto_id, detalle.cantidad])

      await connection.query(`
        INSERT INTO movimientos_inventario (
          producto_id, usuario_id, orden_fabricacion_id, orden_compra_id,
          transferencia_id, ubicacion_id, tipo, cantidad, motivo, referencia
        ) VALUES (?, ?, NULL, NULL, ?, ?, 'Salida', ?, ?, ?)
      `, [
        detalle.producto_id, req.user.id, transferenciaId, origenId,
        -detalle.cantidad, `Transferencia ${folio}: ${motivo}`, folio,
      ])

      await connection.query(`
        INSERT INTO movimientos_inventario (
          producto_id, usuario_id, orden_fabricacion_id, orden_compra_id,
          transferencia_id, ubicacion_id, tipo, cantidad, motivo, referencia
        ) VALUES (?, ?, NULL, NULL, ?, ?, 'Entrada', ?, ?, ?)
      `, [
        detalle.producto_id, req.user.id, transferenciaId, destinoId,
        detalle.cantidad, `Transferencia ${folio}: ${motivo}`, folio,
      ])
    }

    await connection.commit()
    return res.status(201).json({
      success: true,
      message: 'Transferencia de inventario completada correctamente.',
      data: { id: transferenciaId, folio },
    })
  } catch (error) {
    await connection.rollback()
    console.error('Error al transferir inventario:', error)
    return res.status(400).json({
      success: false,
      message: error.message || 'No se pudo completar la transferencia.',
    })
  } finally {
    connection.release()
  }
}
