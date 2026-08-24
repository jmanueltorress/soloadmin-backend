import pool from '../config/database.js'

// =====================================================
// OBTENER INVENTARIO
// Productos y materiales, incluso sin existencias
// =====================================================

export const obtenerInventario = async (req, res) => {
  try {
    const buscar = String(req.query.buscar || '').trim()
    const tipo = String(req.query.tipo || '').trim()
    const estado = String(req.query.estado || '').trim()
    const soloActivos =
      String(req.query.activos ?? '1') !== '0'

    const condiciones = []
    const parametros = []

    if (soloActivos) {
      condiciones.push('p.activo = 1')
    }

    if (buscar) {
      condiciones.push(`
        (
          p.codigo LIKE ?
          OR p.nombre LIKE ?
          OR p.descripcion LIKE ?
        )
      `)

      const termino = `%${buscar}%`
      parametros.push(termino, termino, termino)
    }

    if (['Producto', 'Material'].includes(tipo)) {
      condiciones.push('p.tipo = ?')
      parametros.push(tipo)
    }

    const expresionDisponible = `
      GREATEST(
        COALESCE(i.cantidad, 0) -
        COALESCE(i.cantidad_reservada, 0),
        0
      )
    `

    const expresionEstado = `
      CASE
        WHEN ${expresionDisponible} <= 0
          THEN 'Agotado'
        WHEN ${expresionDisponible} <= p.stock_minimo
          THEN 'Bajo'
        WHEN p.stock_maximo IS NOT NULL
          AND COALESCE(i.cantidad, 0) > p.stock_maximo
          THEN 'Exceso'
        ELSE 'Disponible'
      END
    `

    if (
      ['Agotado', 'Bajo', 'Disponible', 'Exceso']
        .includes(estado)
    ) {
      condiciones.push(`${expresionEstado} = ?`)
      parametros.push(estado)
    }

    const where = condiciones.length
      ? `WHERE ${condiciones.join(' AND ')}`
      : ''

    const [rows] = await pool.query(`
      SELECT
        p.id AS producto_id,
        p.codigo,
        p.nombre,
        p.descripcion,
        p.tipo,
        p.unidad_medida,
        p.categoria_id,
        c.nombre AS categoria,
        p.stock_minimo,
        p.stock_maximo,
        p.precio_compra,
        p.precio_venta,
        p.activo,
        i.id AS inventario_id,
        i.ubicacion_id,
        ua.almacen_id,
        a.codigo AS almacen_codigo,
        a.nombre AS almacen,
        ua.codigo AS ubicacion_codigo,
        ua.nombre AS ubicacion_nombre,
        CASE
          WHEN ua.id IS NULL THEN NULL
          ELSE CONCAT(a.nombre, ' - ', ua.nombre)
        END AS ubicacion,
        COALESCE(i.cantidad, 0) AS cantidad,
        COALESCE(i.cantidad_reservada, 0)
          AS cantidad_reservada,
        ${expresionDisponible} AS cantidad_disponible,
        ${expresionEstado} AS estado_stock,
        i.fecha_actualizacion
      FROM productos p
      LEFT JOIN categorias c
        ON c.id = p.categoria_id
      LEFT JOIN inventario i
        ON i.producto_id = p.id
      LEFT JOIN ubicaciones_almacen ua
        ON ua.id = i.ubicacion_id
      LEFT JOIN almacenes a
        ON a.id = ua.almacen_id
      ${where}
      ORDER BY
        p.tipo ASC,
        p.nombre ASC,
        a.nombre ASC,
        ua.nombre ASC
    `, parametros)

    return res.json({
      success: true,
      data: rows,
    })
  } catch (error) {
    console.error('Error al obtener inventario:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al obtener el inventario.',
    })
  }
}

// =====================================================
// OBTENER UBICACIONES ACTIVAS
// Catálogo utilizado en recepciones y ajustes
// =====================================================

export const obtenerUbicacionesInventario = async (
  req,
  res
) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        u.id AS ubicacion_id,
        u.codigo AS ubicacion_codigo,
        u.nombre AS ubicacion,
        a.id AS almacen_id,
        a.codigo AS almacen_codigo,
        a.nombre AS almacen,
        a.es_sistema,
        CASE
          WHEN a.es_sistema = 1
            THEN 'Sin almacén / Pendiente de asignación'
          ELSE CONCAT(a.nombre, ' - ', u.nombre)
        END AS nombre_completo
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a
        ON a.id = u.almacen_id
      WHERE u.activo = 1
        AND u.eliminado = 0
        AND a.eliminado = 0
        AND a.activo = 1
      ORDER BY
        a.es_sistema DESC,
        a.nombre ASC,
        u.nombre ASC
    `)

    return res.json({
      success: true,
      data: rows,
    })
  } catch (error) {
    console.error(
      'Error al obtener ubicaciones de inventario:',
      error
    )

    return res.status(500).json({
      success: false,
      message:
        'Error al obtener las ubicaciones de inventario.',
    })
  }
}

// =====================================================
// OBTENER MOVIMIENTOS DE INVENTARIO
// Entradas, salidas, ajustes y devoluciones
// =====================================================

export const obtenerMovimientosInventario = async (
  req,
  res
) => {
  try {
    const buscar = String(req.query.buscar || '').trim()
    const tipo = String(req.query.tipo || '').trim()
    const productoId = Number(req.query.producto_id || 0)
    const desde = String(req.query.desde || '').trim()
    const hasta = String(req.query.hasta || '').trim()

    const condiciones = []
    const parametros = []

    if (buscar) {
      condiciones.push(`
        (
          p.codigo LIKE ?
          OR p.nombre LIKE ?
          OR mi.referencia LIKE ?
          OR mi.motivo LIKE ?
        )
      `)

      const termino = `%${buscar}%`
      parametros.push(
        termino,
        termino,
        termino,
        termino
      )
    }

    if (
      ['Entrada', 'Salida', 'Ajuste', 'Devolucion']
        .includes(tipo)
    ) {
      condiciones.push('mi.tipo = ?')
      parametros.push(tipo)
    }

    if (Number.isInteger(productoId) && productoId > 0) {
      condiciones.push('mi.producto_id = ?')
      parametros.push(productoId)
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(desde)) {
      condiciones.push('mi.fecha_movimiento >= ?')
      parametros.push(`${desde} 00:00:00`)
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
      condiciones.push('mi.fecha_movimiento < DATE_ADD(?, INTERVAL 1 DAY)')
      parametros.push(hasta)
    }

    const where = condiciones.length
      ? `WHERE ${condiciones.join(' AND ')}`
      : ''

    const [rows] = await pool.query(`
      SELECT
        mi.id,
        mi.producto_id,
        p.codigo,
        p.nombre AS producto,
        p.tipo AS tipo_producto,
        p.unidad_medida,
        mi.usuario_id,
        CONCAT_WS(
          ' ',
          u.nombre,
          u.apellido
        ) AS usuario_nombre,
        mi.orden_fabricacion_id,
        mi.orden_compra_id,
        oc.folio AS orden_compra_folio,
        mi.transferencia_id,
        ti.folio AS transferencia_folio,
        mi.ubicacion_id,
        ua.almacen_id,
        a.nombre AS almacen,
        ua.nombre AS ubicacion,
        mi.tipo,
        mi.cantidad,
        mi.motivo,
        mi.referencia,
        mi.fecha_movimiento
      FROM movimientos_inventario mi
      INNER JOIN productos p
        ON p.id = mi.producto_id
      INNER JOIN usuarios u
        ON u.id = mi.usuario_id
      LEFT JOIN ordenes_compra oc
        ON oc.id = mi.orden_compra_id
      LEFT JOIN transferencias_inventario ti
        ON ti.id = mi.transferencia_id
      LEFT JOIN ubicaciones_almacen ua
        ON ua.id = mi.ubicacion_id
      LEFT JOIN almacenes a
        ON a.id = ua.almacen_id
      ${where}
      ORDER BY
        mi.fecha_movimiento DESC,
        mi.id DESC
    `, parametros)

    return res.json({
      success: true,
      data: rows,
    })
  } catch (error) {
    console.error(
      'Error al obtener movimientos de inventario:',
      error
    )

    return res.status(500).json({
      success: false,
      message:
        'Error al obtener los movimientos de inventario.',
    })
  }
}

// =====================================================
// REGISTRAR AJUSTE MANUAL DE INVENTARIO
// Incrementa o disminuye la existencia física
// =====================================================

export const ajustarInventario = async (req, res) => {
  const productoId = Number(req.body.producto_id)
  const ubicacionId = Number(req.body.ubicacion_id)
  const operacion = String(req.body.operacion || '').trim()
  const cantidad = Number(req.body.cantidad)
  const motivo = String(req.body.motivo || '').trim()
  const referencia = String(
    req.body.referencia || 'Ajuste manual'
  ).trim()

  if (!Number.isInteger(productoId) || productoId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Debe seleccionar un producto o material.',
    })
  }

  if (!Number.isInteger(ubicacionId) || ubicacionId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Debe seleccionar una ubicación.',
    })
  }

  if (!['Incrementar', 'Disminuir'].includes(operacion)) {
    return res.status(400).json({
      success: false,
      message:
        'La operación debe ser Incrementar o Disminuir.',
    })
  }

  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    return res.status(400).json({
      success: false,
      message: 'La cantidad debe ser mayor que cero.',
    })
  }

  if (!motivo) {
    return res.status(400).json({
      success: false,
      message: 'El motivo del ajuste es obligatorio.',
    })
  }

  if (motivo.length > 255) {
    return res.status(400).json({
      success: false,
      message:
        'El motivo no puede superar los 255 caracteres.',
    })
  }

  if (referencia.length > 100) {
    return res.status(400).json({
      success: false,
      message:
        'La referencia no puede superar los 100 caracteres.',
    })
  }

  const cantidadAjuste =
    operacion === 'Incrementar'
      ? cantidad
      : -cantidad

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [productos] = await connection.query(`
      SELECT
        id,
        codigo,
        nombre,
        unidad_medida,
        activo
      FROM productos
      WHERE id = ?
      LIMIT 1
      FOR UPDATE
    `, [productoId])

    if (productos.length === 0) {
      await connection.rollback()

      return res.status(404).json({
        success: false,
        message: 'Producto o material no encontrado.',
      })
    }

    const producto = productos[0]

    if (Number(producto.activo) !== 1) {
      await connection.rollback()

      return res.status(400).json({
        success: false,
        message:
          'No se puede ajustar un producto inactivo.',
      })
    }

    const [ubicaciones] = await connection.query(`
      SELECT
        u.id,
        u.codigo,
        u.nombre,
        u.almacen_id,
        a.nombre AS almacen
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a
        ON a.id = u.almacen_id
      WHERE u.id = ?
        AND u.activo = 1
        AND a.activo = 1
      LIMIT 1
      FOR UPDATE
    `, [ubicacionId])

    if (ubicaciones.length === 0) {
      await connection.rollback()

      return res.status(400).json({
        success: false,
        message: 'La ubicación seleccionada no está disponible.',
      })
    }

    const ubicacion = ubicaciones[0]
    const ubicacionTexto =
      `${ubicacion.almacen} - ${ubicacion.nombre}`

    const [registrosInventario] =
      await connection.query(`
        SELECT
          id,
          cantidad,
          cantidad_reservada
        FROM inventario
        WHERE producto_id = ?
          AND ubicacion_id = ?
        LIMIT 1
        FOR UPDATE
      `, [productoId, ubicacionId])

    const cantidadAnterior = Number(
      registrosInventario[0]?.cantidad || 0
    )

    const cantidadReservada = Number(
      registrosInventario[0]?.cantidad_reservada || 0
    )

    const cantidadNueva = Math.round(
      (cantidadAnterior + cantidadAjuste) * 100
    ) / 100

    if (
      registrosInventario.length === 0 &&
      operacion === 'Disminuir'
    ) {
      await connection.rollback()

      return res.status(400).json({
        success: false,
        message:
          'No existe inventario del artículo en la ubicación seleccionada.',
      })
    }

    if (cantidadNueva < 0) {
      await connection.rollback()

      return res.status(400).json({
        success: false,
        message:
          'El ajuste produciría una existencia negativa.',
      })
    }

    if (cantidadNueva < cantidadReservada) {
      await connection.rollback()

      return res.status(400).json({
        success: false,
        message:
          'La existencia no puede quedar por debajo de la cantidad reservada.',
      })
    }

    if (registrosInventario.length === 0) {
      await connection.query(`
        INSERT INTO inventario (
          producto_id,
          ubicacion_id,
          cantidad,
          cantidad_reservada,
          ubicacion
        )
        VALUES (?, ?, ?, 0, ?)
      `, [
        productoId,
        ubicacionId,
        cantidadNueva,
        ubicacionTexto,
      ])
    } else {
      await connection.query(`
        UPDATE inventario
        SET cantidad = ?
        WHERE id = ?
      `, [
        cantidadNueva,
        registrosInventario[0].id,
      ])
    }

    const [movimiento] = await connection.query(`
      INSERT INTO movimientos_inventario (
        producto_id,
        usuario_id,
        orden_fabricacion_id,
        orden_compra_id,
        ubicacion_id,
        tipo,
        cantidad,
        motivo,
        referencia
      )
      VALUES (?, ?, NULL, NULL, ?, 'Ajuste', ?, ?, ?)
    `, [
      productoId,
      req.user.id,
      ubicacionId,
      cantidadAjuste,
      motivo,
      referencia || 'Ajuste manual',
    ])

    await connection.commit()

    return res.status(201).json({
      success: true,
      message: 'Inventario ajustado correctamente.',
      data: {
        movimiento_id: movimiento.insertId,
        producto_id: producto.id,
        codigo: producto.codigo,
        producto: producto.nombre,
        ubicacion_id: ubicacionId,
        ubicacion: ubicacionTexto,
        unidad_medida: producto.unidad_medida,
        operacion,
        cantidad_ajuste: cantidadAjuste,
        cantidad_anterior: cantidadAnterior,
        cantidad_nueva: cantidadNueva,
        cantidad_reservada: cantidadReservada,
      },
    })
  } catch (error) {
    await connection.rollback()

    console.error('Error al ajustar inventario:', error)

    return res.status(500).json({
      success: false,
      message: 'Error interno al ajustar el inventario.',
    })
  } finally {
    connection.release()
  }
}
