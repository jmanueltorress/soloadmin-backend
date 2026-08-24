import pool from '../config/database.js'

const texto = (valor, maximo = null) => {
  const limpio = String(valor ?? '').trim()
  if (!limpio) return null
  return maximo ? limpio.slice(0, maximo) : limpio
}

const idValido = (valor) => {
  const id = Number(valor)
  return Number.isInteger(id) && id > 0 ? id : null
}

const normalizarAlmacen = (body = {}) => {
  const tipoAlmacen = body.tipo_almacen === 'Externo'
    ? 'Externo'
    : 'Interno'

  return {
    nombre: texto(body.nombre, 100),
    descripcion: texto(body.descripcion, 255),
    tipo_almacen: tipoAlmacen,
    distribuidor_id: tipoAlmacen === 'Externo'
      ? idValido(body.distribuidor_id)
      : null,
    modalidad_externa:
      tipoAlmacen === 'Externo' &&
      ['Consignacion', 'Venta'].includes(body.modalidad_externa)
        ? body.modalidad_externa
        : null,
    responsable: texto(body.responsable, 150),
    telefono: texto(body.telefono, 20),
    email: texto(body.email, 150),
    direccion: texto(body.direccion, 255),
    colonia: texto(body.colonia, 100),
    codigo_postal: texto(body.codigo_postal, 10),
    ciudad: texto(body.ciudad, 100),
    municipio: texto(body.municipio, 100),
    estado: texto(body.estado, 100),
    referencias: texto(body.referencias, 500),
    activo: body.activo === undefined
      ? 1
      : Number(Boolean(Number(body.activo))),
  }
}

const validarAlmacen = (almacen) => {
  if (!almacen.nombre) return 'El nombre del almacén es obligatorio.'

  if (almacen.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(almacen.email)) {
    return 'El correo electrónico del almacén no es válido.'
  }

  if (almacen.tipo_almacen === 'Externo') {
    if (!almacen.distribuidor_id) {
      return 'Un almacén externo debe relacionarse con un distribuidor.'
    }
    if (!almacen.modalidad_externa) {
      return 'Debe indicar si el almacén externo es de Consignación o Venta.'
    }
  }

  return null
}

const generarCodigoAlmacen = async (connection) => {
  const [secuencias] = await connection.query(`
    SELECT ultimo_numero
    FROM secuencias_almacenes
    WHERE prefijo = 'ALM'
    LIMIT 1
    FOR UPDATE
  `)

  if (secuencias.length === 0) {
    throw new Error('No existe la secuencia automática de almacenes.')
  }

  const siguiente = Number(secuencias[0].ultimo_numero) + 1

  await connection.query(`
    UPDATE secuencias_almacenes
    SET ultimo_numero = ?
    WHERE prefijo = 'ALM'
  `, [siguiente])

  return `ALM-${String(siguiente).padStart(3, '0')}`
}

const generarFolioTransferencia = async (connection) => {
  const [rows] = await connection.query(`
    SELECT ultimo_numero FROM secuencias_transferencias
    WHERE prefijo = 'TRF' LIMIT 1 FOR UPDATE
  `)
  if (!rows.length) throw new Error('No existe la secuencia de transferencias.')
  const siguiente = Number(rows[0].ultimo_numero) + 1
  await connection.query(`
    UPDATE secuencias_transferencias SET ultimo_numero = ? WHERE prefijo = 'TRF'
  `, [siguiente])
  return `TRF-${String(siguiente).padStart(6, '0')}`
}

// =====================================================
// CATÁLOGO DE DISTRIBUIDORES PARA ALMACENES EXTERNOS
// =====================================================

export const obtenerDistribuidoresAlmacen = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        id,
        codigo,
        nombre,
        apellido,
        empresa,
        COALESCE(
          empresa,
          CONCAT_WS(' ', nombre, apellido)
        ) AS nombre_mostrar,
        modalidad_predeterminada,
        ciudad,
        estado
      FROM distribuidores
      WHERE activo = 1
      ORDER BY nombre_mostrar
    `)

    return res.json({ success: true, data: rows })
  } catch (error) {
    console.error('Error al obtener distribuidores para almacenes:', error)
    return res.status(500).json({
      success: false,
      message: 'No se pudo obtener el catálogo de distribuidores.',
    })
  }
}

// =====================================================
// OBTENER TODOS LOS ALMACENES
// =====================================================

export const obtenerAlmacenes = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        a.*,
        COALESCE(
          d.empresa,
          CONCAT_WS(' ', d.nombre, d.apellido)
        ) AS distribuidor,
        COUNT(DISTINCT u.id) AS total_ubicaciones,
        COUNT(DISTINCT i.producto_id) AS total_articulos,
        COALESCE(SUM(i.cantidad), 0) AS existencia_total
      FROM almacenes a
      LEFT JOIN distribuidores d
        ON d.id = a.distribuidor_id
      LEFT JOIN ubicaciones_almacen u
        ON u.almacen_id = a.id
        AND u.activo = 1
      LEFT JOIN inventario i
        ON i.ubicacion_id = u.id
      WHERE a.es_sistema = 0 AND a.eliminado = 0
      GROUP BY a.id
      ORDER BY a.tipo_almacen, a.nombre
    `)

    res.json({
      success: true,
      data: rows,
    })

  } catch (error) {

    console.error('Error al obtener almacenes:', error)

    res.status(500).json({
      success: false,
      message: 'Error al obtener los almacenes.',
    })
  }
}


// =====================================================
// OBTENER UN ALMACÉN
// =====================================================

export const obtenerAlmacen = async (req, res) => {
  const { id } = req.params

  try {

    const [almacenes] = await pool.query(`
      SELECT
        a.*,
        COALESCE(
          d.empresa,
          CONCAT_WS(' ', d.nombre, d.apellido)
        ) AS distribuidor,
        d.modalidad_predeterminada AS distribuidor_modalidad_predeterminada
      FROM almacenes a
      LEFT JOIN distribuidores d
        ON d.id = a.distribuidor_id
      WHERE a.id = ?
      LIMIT 1
    `, [id])

    if (almacenes.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Almacén no encontrado.',
      })
    }

    res.json({
      success: true,
      data: almacenes[0],
    })

  } catch (error) {

    console.error('Error al obtener almacén:', error)

    res.status(500).json({
      success: false,
      message: 'Error al obtener el almacén.',
    })
  }
}


// =====================================================
// CREAR ALMACÉN
// =====================================================

export const crearAlmacen = async (req, res) => {
  const almacen = normalizarAlmacen(req.body)
  const errorValidacion = validarAlmacen(almacen)

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    if (almacen.tipo_almacen === 'Externo') {
      const [distribuidores] = await connection.query(`
        SELECT id
        FROM distribuidores
        WHERE id = ? AND activo = 1
        LIMIT 1
      `, [almacen.distribuidor_id])

      if (distribuidores.length === 0) {
        await connection.rollback()
        return res.status(400).json({
          success: false,
          message: 'El distribuidor seleccionado no existe o está inactivo.',
        })
      }
    }

    const codigo = await generarCodigoAlmacen(connection)

    const [resultado] = await connection.query(`
      INSERT INTO almacenes (
        nombre,
        codigo,
        descripcion,
        tipo_almacen,
        distribuidor_id,
        modalidad_externa,
        responsable,
        telefono,
        email,
        direccion,
        colonia,
        codigo_postal,
        ciudad,
        municipio,
        estado,
        referencias,
        activo
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      almacen.nombre,
      codigo,
      almacen.descripcion,
      almacen.tipo_almacen,
      almacen.distribuidor_id,
      almacen.modalidad_externa,
      almacen.responsable,
      almacen.telefono,
      almacen.email,
      almacen.direccion,
      almacen.colonia,
      almacen.codigo_postal,
      almacen.ciudad,
      almacen.municipio,
      almacen.estado,
      almacen.referencias,
      almacen.activo,
    ])

    await connection.commit()

    return res.status(201).json({
      success: true,
      message: 'Almacén creado correctamente.',
      data: {
        id: resultado.insertId,
        codigo,
      },
    })
  } catch (error) {
    await connection.rollback()
    console.error('Error al crear almacén:', error)

    return res.status(500).json({
      success: false,
      message: 'No se pudo crear el almacén.',
      error: error.message,
    })
  } finally {
    connection.release()
  }
}


// =====================================================
// ACTUALIZAR ALMACÉN
// =====================================================

export const actualizarAlmacen = async (req, res) => {

  const { id } = req.params

  try {

    const almacenActualizado = normalizarAlmacen(req.body)
    const errorValidacion = validarAlmacen(almacenActualizado)


    // ================================================
    // VALIDACIONES
    // ================================================

    if (errorValidacion) {
      return res.status(400).json({
        success: false,
        message: errorValidacion,
      })
    }


    // ================================================
    // VERIFICAR ALMACÉN
    // ================================================

    const [almacen] = await pool.query(`
      SELECT
        id,
        es_sistema
      FROM almacenes
      WHERE id = ?
      LIMIT 1
    `, [id])


    if (almacen.length === 0) {

      return res.status(404).json({
        success: false,
        message: 'Almacén no encontrado.',
      })
    }

    if (Number(almacen[0].es_sistema) === 1) {
      return res.status(400).json({
        success: false,
        message: 'El almacén virtual del sistema no puede modificarse.',
      })
    }

    if (almacenActualizado.tipo_almacen === 'Externo') {
      const [distribuidores] = await pool.query(`
        SELECT id
        FROM distribuidores
        WHERE id = ? AND activo = 1
        LIMIT 1
      `, [almacenActualizado.distribuidor_id])

      if (distribuidores.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'El distribuidor seleccionado no existe o está inactivo.',
        })
      }
    }


    // ================================================
    // ACTUALIZAR
    // ================================================

    await pool.query(`
      UPDATE almacenes
      SET
        nombre = ?,
        descripcion = ?,
        tipo_almacen = ?,
        distribuidor_id = ?,
        modalidad_externa = ?,
        responsable = ?,
        telefono = ?,
        email = ?,
        direccion = ?,
        colonia = ?,
        codigo_postal = ?,
        ciudad = ?,
        municipio = ?,
        estado = ?,
        referencias = ?,
        activo = ?
      WHERE id = ?
    `, [
      almacenActualizado.nombre,
      almacenActualizado.descripcion,
      almacenActualizado.tipo_almacen,
      almacenActualizado.distribuidor_id,
      almacenActualizado.modalidad_externa,
      almacenActualizado.responsable,
      almacenActualizado.telefono,
      almacenActualizado.email,
      almacenActualizado.direccion,
      almacenActualizado.colonia,
      almacenActualizado.codigo_postal,
      almacenActualizado.ciudad,
      almacenActualizado.municipio,
      almacenActualizado.estado,
      almacenActualizado.referencias,
      almacenActualizado.activo,
      id,
    ])


    res.json({
      success: true,
      message: 'Almacén actualizado correctamente.',
    })

  } catch (error) {

    console.error('Error al actualizar almacén:', error)

    res.status(500).json({
      success: false,
      message: 'No se pudo actualizar el almacén.',
      error: error.message,
    })
  }
}


// =====================================================
// ELIMINAR ALMACÉN
// =====================================================

export const eliminarAlmacen = async (req, res) => {

  const { id } = req.params

  const connection = await pool.getConnection()

  try {

    // ================================================
    // INICIAR TRANSACCIÓN
    // ================================================

    await connection.beginTransaction()


    // ================================================
    // VERIFICAR ALMACÉN
    // ================================================

    const motivo = texto(req.body?.motivo, 500)
    if (!motivo) {
      await connection.rollback()
      return res.status(400).json({ success: false, message: 'Debes indicar un motivo para la baja.' })
    }

    const [almacenes] = await connection.query(`
      SELECT
        id,
        nombre,
        es_sistema
      FROM almacenes
      WHERE id = ?
      LIMIT 1
    `, [
      id,
    ])


    if (almacenes.length === 0) {

      await connection.rollback()

      return res.status(404).json({
        success: false,
        message: 'Almacén no encontrado.',
      })
    }

    if (Number(almacenes[0].es_sistema) === 1) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: 'El almacén virtual del sistema no puede eliminarse.',
      })
    }


    const [destinos] = await connection.query(`
      SELECT u.id
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a ON a.id = u.almacen_id
      WHERE a.es_sistema = 1 AND u.activo = 1 AND u.eliminado = 0
      LIMIT 1 FOR UPDATE
    `)
    if (!destinos.length) throw new Error('No existe la ubicación virtual Sin almacén.')
    const destinoId = Number(destinos[0].id)

    const [ubicaciones] = await connection.query(`
      SELECT id, nombre
      FROM ubicaciones_almacen
      WHERE almacen_id = ? AND eliminado = 0
      ORDER BY id FOR UPDATE
    `, [id])

    const idsUbicaciones = ubicaciones.map((u) => Number(u.id))
    let totalTransferido = 0
    let totalArticulos = 0

    if (idsUbicaciones.length) {
      const marcadores = idsUbicaciones.map(() => '?').join(',')
      const [reservas] = await connection.query(`
        SELECT i.ubicacion_id, u.nombre AS ubicacion,
               COUNT(*) AS articulos, SUM(i.cantidad_reservada) AS total_reservado
        FROM inventario i
        INNER JOIN ubicaciones_almacen u ON u.id = i.ubicacion_id
        WHERE i.ubicacion_id IN (${marcadores}) AND i.cantidad_reservada > 0
        GROUP BY i.ubicacion_id, u.nombre
      `, idsUbicaciones)

      if (reservas.length) {
        await connection.rollback()
        return res.status(409).json({
          success: false,
          code: 'DEPENDENCIAS_ACTIVAS',
          message: 'No se puede completar la baja automática porque existen materiales reservados.',
          data: { dependencias: reservas.map((r) => ({
            tipo: 'bloqueante', modulo: 'Producción',
            registro: r.ubicacion,
            razon: `${r.articulos} artículo(s) conservan ${r.total_reservado} unidades reservadas. Libera o consume primero la reserva.`,
            ruta: `/inventario?ubicacion_id=${r.ubicacion_id}`,
            ruta_texto: 'Producción → Orden de fabricación → Materiales reservados',
          })) },
        })
      }

      for (const ubicacion of ubicaciones) {
        const [existencias] = await connection.query(`
          SELECT id, producto_id, cantidad
          FROM inventario
          WHERE ubicacion_id = ? AND cantidad > 0
          ORDER BY id FOR UPDATE
        `, [ubicacion.id])

        if (existencias.length) {
          const folio = await generarFolioTransferencia(connection)
          const motivoTransferencia = `Baja asistida del almacén ${almacenes[0].nombre}`.slice(0, 255)
          const [transferencia] = await connection.query(`
            INSERT INTO transferencias_inventario (
              folio, usuario_id, ubicacion_origen_id, ubicacion_destino_id,
              motivo, referencia, estado
            ) VALUES (?, ?, ?, ?, ?, ?, 'Completada')
          `, [folio, req.user.id, ubicacion.id, destinoId, motivoTransferencia, `ALMACEN-${id}`])

          for (const existencia of existencias) {
            const cantidad = Number(existencia.cantidad)
            await connection.query('UPDATE inventario SET cantidad = 0 WHERE id = ?', [existencia.id])
            await connection.query(`
              INSERT INTO inventario (producto_id, ubicacion_id, cantidad, cantidad_reservada, ubicacion)
              VALUES (?, ?, ?, 0, 'Sin almacén / Pendiente de asignación')
              ON DUPLICATE KEY UPDATE cantidad = cantidad + VALUES(cantidad),
                ubicacion = VALUES(ubicacion)
            `, [existencia.producto_id, destinoId, cantidad])
            await connection.query(`
              INSERT INTO transferencia_inventario_detalles (transferencia_id, producto_id, cantidad)
              VALUES (?, ?, ?)
            `, [transferencia.insertId, existencia.producto_id, cantidad])
            await connection.query(`
              INSERT INTO movimientos_inventario (
                producto_id, usuario_id, transferencia_id, ubicacion_id,
                tipo, cantidad, motivo, referencia
              ) VALUES (?, ?, ?, ?, 'Salida', ?, ?, ?),
                       (?, ?, ?, ?, 'Entrada', ?, ?, ?)
            `, [
              existencia.producto_id, req.user.id, transferencia.insertId, ubicacion.id,
              -cantidad, motivoTransferencia, folio,
              existencia.producto_id, req.user.id, transferencia.insertId, destinoId,
              cantidad, motivoTransferencia, folio,
            ])
            totalTransferido += cantidad
            totalArticulos += 1
          }
        }
      }

      await connection.query(`
        UPDATE ubicaciones_almacen
        SET activo = 0, eliminado = 1, eliminado_por = ?,
            fecha_eliminacion = CURRENT_TIMESTAMP, motivo_eliminacion = ?
        WHERE almacen_id = ? AND eliminado = 0
      `, [req.user.id, `Baja automática junto con almacén: ${motivo}`.slice(0, 500), id])
    }


    // ================================================
    // ELIMINAR ALMACÉN
    // ================================================

    await connection.query(`
      UPDATE almacenes
      SET activo = 0, eliminado = 1, eliminado_por = ?,
          fecha_eliminacion = CURRENT_TIMESTAMP, motivo_eliminacion = ?
      WHERE id = ?
    `, [
      req.user.id,
      motivo,
      id,
    ])


    // ================================================
    // CONFIRMAR TRANSACCIÓN
    // ================================================

    await connection.commit()


    res.json({
      success: true,
      message: totalTransferido > 0
        ? 'Almacén dado de baja; sus existencias se trasladaron a Sin almacén.'
        : 'Almacén y ubicaciones dados de baja sin eliminar su historial.',
      data: {
        id: Number(id),
        ubicaciones_desvinculadas: ubicaciones.length,
        articulos_transferidos: totalArticulos,
        cantidad_transferida: totalTransferido,
      },
    })

  } catch (error) {

    await connection.rollback()

    console.error('Error al eliminar almacén:', error)

    res.status(500).json({
      success: false,
      message: 'No se pudo eliminar el almacén.',
      error: error.message,
    })

  } finally {

    connection.release()
  }
}


// =====================================================
// OBTENER UBICACIONES DE UN ALMACÉN
// =====================================================

export const obtenerUbicaciones = async (req, res) => {

  const { id } = req.params

  try {

    const [rows] = await pool.query(`
      SELECT
        u.id,
        u.almacen_id,
        a.nombre AS almacen,
        u.nombre,
        u.codigo,
        u.descripcion,
        u.activo
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a
        ON a.id = u.almacen_id
      WHERE u.almacen_id = ?
        AND u.eliminado = 0
      ORDER BY u.id ASC
    `, [
      id,
    ])


    res.json({
      success: true,
      data: rows,
    })

  } catch (error) {

    console.error('Error al obtener ubicaciones:', error)

    res.status(500).json({
      success: false,
      message: 'No se pudieron obtener las ubicaciones.',
    })
  }
}


// =====================================================
// CREAR UBICACIÓN
// =====================================================

export const crearUbicacion = async (req, res) => {
  const { id } = req.params

  try {
    const {
      nombre,
      codigo,
      descripcion,
      activo,
    } = req.body

    // ================================================
    // VALIDAR NOMBRE
    // ================================================

    if (!nombre || !nombre.trim()) {
      return res.status(400).json({
        success: false,
        message: 'El nombre de la ubicación es obligatorio.',
      })
    }

    // ================================================
    // VALIDAR CÓDIGO
    // ================================================

    if (!codigo || !codigo.trim()) {
      return res.status(400).json({
        success: false,
        message: 'El código de la ubicación es obligatorio.',
      })
    }

    const codigoLimpio = codigo.trim().toUpperCase()

    // ================================================
    // VERIFICAR ALMACÉN
    // ================================================

    const [almacen] = await pool.query(`
      SELECT
        id,
        nombre,
        activo,
        es_sistema
      FROM almacenes
      WHERE id = ?
      LIMIT 1
    `, [id])

    if (almacen.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Almacén no encontrado.',
      })
    }

    // ================================================
    // VERIFICAR QUE EL ALMACÉN ESTÉ ACTIVO
    // ================================================

    if (Number(almacen[0].activo) !== 1) {
      return res.status(400).json({
        success: false,
        message: 'No se pueden crear ubicaciones en un almacén inactivo.',
      })
    }

    if (Number(almacen[0].es_sistema) === 1) {
      return res.status(400).json({
        success: false,
        message: 'No se pueden agregar ubicaciones al almacén virtual del sistema.',
      })
    }

    // ================================================
    // VERIFICAR CÓDIGO DUPLICADO
    // DENTRO DEL MISMO ALMACÉN
    // ================================================

    const [codigoExistente] = await pool.query(`
      SELECT
        id,
        nombre
      FROM ubicaciones_almacen
      WHERE almacen_id = ?
        AND codigo = ?
      LIMIT 1
    `, [
      id,
      codigoLimpio,
    ])

    if (codigoExistente.length > 0) {
      return res.status(400).json({
        success: false,
        message:
          `El código "${codigoLimpio}" ya existe en el almacén "${almacen[0].nombre}".`,
      })
    }

    // ================================================
    // INSERTAR UBICACIÓN
    // ================================================

    const [resultado] = await pool.query(`
      INSERT INTO ubicaciones_almacen (
        almacen_id,
        nombre,
        codigo,
        descripcion,
        activo
      )
      VALUES (?, ?, ?, ?, ?)
    `, [
      id,
      nombre.trim(),
      codigoLimpio,
      descripcion?.trim() || null,
      activo !== undefined ? Number(activo) : 1,
    ])

    // ================================================
    // RESPUESTA
    // ================================================

    res.status(201).json({
      success: true,
      message: 'Ubicación creada correctamente.',
      data: {
        id: resultado.insertId,
        almacen_id: Number(id),
        nombre: nombre.trim(),
        codigo: codigoLimpio,
      },
    })

  } catch (error) {

    console.error('Error al crear ubicación:', error)

    // ================================================
    // DUPLICADO MYSQL
    // ================================================

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message:
          'El código de la ubicación ya existe dentro de este almacén.',
      })
    }

    res.status(500).json({
      success: false,
      message: 'No se pudo crear la ubicación.',
      error: error.message,
    })
  }
}

// =====================================================
// ACTUALIZAR UBICACIÓN
// =====================================================

export const actualizarUbicacion = async (req, res) => {
  const { id } = req.params

  try {

    const {
      nombre,
      codigo,
      descripcion,
      activo,
    } = req.body

    // ================================================
    // VALIDAR NOMBRE
    // ================================================

    if (!nombre || !nombre.trim()) {
      return res.status(400).json({
        success: false,
        message: 'El nombre de la ubicación es obligatorio.',
      })
    }

    // ================================================
    // VALIDAR CÓDIGO
    // ================================================

    if (!codigo || !codigo.trim()) {
      return res.status(400).json({
        success: false,
        message: 'El código de la ubicación es obligatorio.',
      })
    }

    const codigoLimpio = codigo.trim().toUpperCase()

    // ================================================
    // OBTENER UBICACIÓN
    // ================================================

    const [ubicacion] = await pool.query(`
      SELECT
        u.id,
        u.almacen_id,
        a.es_sistema
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a
        ON a.id = u.almacen_id
      WHERE u.id = ? AND u.eliminado = 0
      LIMIT 1
    `, [id])

    if (ubicacion.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Ubicación no encontrada.',
      })
    }

    if (Number(ubicacion[0].es_sistema) === 1) {
      return res.status(400).json({
        success: false,
        message: 'La ubicación virtual del sistema no puede modificarse.',
      })
    }

    const almacenId = ubicacion[0].almacen_id

    // ================================================
    // VERIFICAR CÓDIGO DUPLICADO
    // EN EL MISMO ALMACÉN
    // ================================================

    const [codigoExistente] = await pool.query(`
      SELECT id
      FROM ubicaciones_almacen
      WHERE almacen_id = ?
        AND codigo = ?
        AND id <> ?
      LIMIT 1
    `, [
      almacenId,
      codigoLimpio,
      id,
    ])

    if (codigoExistente.length > 0) {
      return res.status(400).json({
        success: false,
        message:
          `El código "${codigoLimpio}" ya pertenece a otra ubicación de este almacén.`,
      })
    }

    // ================================================
    // ACTUALIZAR
    // ================================================

    await pool.query(`
      UPDATE ubicaciones_almacen
      SET
        nombre = ?,
        codigo = ?,
        descripcion = ?,
        activo = ?
      WHERE id = ?
    `, [
      nombre.trim(),
      codigoLimpio,
      descripcion?.trim() || null,
      activo !== undefined ? Number(activo) : 1,
      id,
    ])

    res.json({
      success: true,
      message: 'Ubicación actualizada correctamente.',
    })

  } catch (error) {

    console.error('Error al actualizar ubicación:', error)

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message:
          'El código de la ubicación ya existe dentro de este almacén.',
      })
    }

    res.status(500).json({
      success: false,
      message: 'No se pudo actualizar la ubicación.',
      error: error.message,
    })
  }
}


// =====================================================
// ELIMINAR UBICACIÓN
// =====================================================

export const eliminarUbicacion = async (req, res) => {

  const { id } = req.params

  try {
    const motivo = texto(req.body?.motivo, 500)
    if (!motivo) return res.status(400).json({ success: false, message: 'Debes indicar un motivo para la baja.' })

    // ================================================
    // VERIFICAR UBICACIÓN
    // ================================================

    const [ubicacion] = await pool.query(`
      SELECT
        u.id,
        a.es_sistema
      FROM ubicaciones_almacen u
      INNER JOIN almacenes a
        ON a.id = u.almacen_id
      WHERE u.id = ?
      LIMIT 1
    `, [
      id,
    ])


    if (ubicacion.length === 0) {

      return res.status(404).json({
        success: false,
        message: 'Ubicación no encontrada.',
      })
    }

    if (Number(ubicacion[0].es_sistema) === 1) {
      return res.status(400).json({
        success: false,
        message: 'La ubicación virtual del sistema no puede eliminarse.',
      })
    }


    // ================================================
    // VERIFICAR INVENTARIO
    // ================================================

    const [inventario] = await pool.query(`
      SELECT
        id, cantidad, cantidad_reservada
      FROM inventario
      WHERE ubicacion_id = ?
        AND (cantidad <> 0 OR cantidad_reservada <> 0)
      LIMIT 1
    `, [
      id,
    ])


    if (inventario.length > 0) {

      return res.status(409).json({
        success: false,
        code: 'DEPENDENCIAS_ACTIVAS',
        message: 'No se puede dar de baja la ubicación porque conserva existencias o reservas.',
        data: { dependencias: [{
          tipo: 'bloqueante', modulo: 'Inventario', registro: `Ubicación ${id}`,
          razon: 'Mueve primero las existencias disponibles a Sin almacén y libera las reservas.',
          ruta: `/inventario?ubicacion_id=${id}`,
          ruta_texto: 'Inventario → Existencias por ubicación → Transferir a Sin almacén',
        }] },
      })
    }


    // ================================================
    // ELIMINAR UBICACIÓN
    // ================================================

    await pool.query(`
      UPDATE ubicaciones_almacen
      SET activo = 0, eliminado = 1, eliminado_por = ?,
          fecha_eliminacion = CURRENT_TIMESTAMP, motivo_eliminacion = ?
      WHERE id = ?
    `, [
      req.user.id,
      motivo,
      id,
    ])


    res.json({
      success: true,
      message: 'Ubicación dada de baja sin eliminar su historial.',
      data: {
        id: Number(id),
      },
    })

  } catch (error) {

    console.error('Error al eliminar ubicación:', error)

    res.status(500).json({
      success: false,
      message: 'No se pudo eliminar la ubicación.',
      error: error.message,
    })
  }
}
