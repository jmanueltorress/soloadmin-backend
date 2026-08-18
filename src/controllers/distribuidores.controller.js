import pool from '../config/database.js'

const limpiarTexto = (valor, maximo = null) => {
  const texto = String(valor ?? '').trim()

  if (!texto) {
    return null
  }

  return maximo ? texto.slice(0, maximo) : texto
}

const normalizarDistribuidor = (body) => ({
  codigo: limpiarTexto(body.codigo, 30),
  nombre: limpiarTexto(body.nombre, 100),
  apellido: limpiarTexto(body.apellido, 100),
  empresa: limpiarTexto(body.empresa, 150),
  email: limpiarTexto(body.email, 150)?.toLowerCase() || null,
  telefono: limpiarTexto(body.telefono, 20),
  telefono_secundario:
    limpiarTexto(body.telefono_secundario, 20),
  direccion: limpiarTexto(body.direccion, 255),
  colonia: limpiarTexto(body.colonia, 100),
  ciudad: limpiarTexto(body.ciudad, 100),
  estado: limpiarTexto(body.estado, 100),
  codigo_postal: limpiarTexto(body.codigo_postal, 10),
  rfc: limpiarTexto(body.rfc, 13)?.toUpperCase() || null,
  contacto_nombre: limpiarTexto(body.contacto_nombre, 150),
  contacto_telefono:
    limpiarTexto(body.contacto_telefono, 20),
  contacto_email:
    limpiarTexto(body.contacto_email, 150)?.toLowerCase() || null,
  modalidad_predeterminada:
    limpiarTexto(body.modalidad_predeterminada) ||
    'Consignacion',
  notas: limpiarTexto(body.notas),
  activo: body.activo === undefined
    ? 1
    : Number(Boolean(Number(body.activo))),
})

const validarDistribuidor = (distribuidor) => {
  if (!distribuidor.nombre) {
    return 'El nombre del distribuidor es obligatorio.'
  }

  if (
    !['Consignacion', 'Venta'].includes(
      distribuidor.modalidad_predeterminada
    )
  ) {
    return 'La modalidad predeterminada no es válida.'
  }

  return null
}

// =====================================================
// OBTENER DISTRIBUIDORES
// =====================================================

export const obtenerDistribuidores = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        d.id,
        d.codigo,
        d.nombre,
        d.apellido,
        d.empresa,
        d.email,
        d.telefono,
        d.ciudad,
        d.estado,
        d.modalidad_predeterminada,
        d.activo,
        d.fecha_creacion,
        d.fecha_actualizacion,
        COUNT(DISTINCT dp.id) AS productos_autorizados
      FROM distribuidores d
      LEFT JOIN distribuidor_productos dp
        ON dp.distribuidor_id = d.id
        AND dp.activo = 1
      GROUP BY
        d.id,
        d.codigo,
        d.nombre,
        d.apellido,
        d.empresa,
        d.email,
        d.telefono,
        d.ciudad,
        d.estado,
        d.modalidad_predeterminada,
        d.activo,
        d.fecha_creacion,
        d.fecha_actualizacion
      ORDER BY
        d.activo DESC,
        COALESCE(d.empresa, d.nombre) ASC
    `)

    return res.json({
      success: true,
      data: rows,
    })
  } catch (error) {
    console.error('Error al obtener distribuidores:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al obtener los distribuidores.',
    })
  }
}

// =====================================================
// OBTENER UN DISTRIBUIDOR
// =====================================================

export const obtenerDistribuidor = async (req, res) => {
  const id = Number(req.params.id)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: 'El distribuidor indicado no es válido.',
    })
  }

  try {
    const [distribuidores] = await pool.query(`
      SELECT
        id,
        codigo,
        nombre,
        apellido,
        empresa,
        email,
        telefono,
        telefono_secundario,
        direccion,
        colonia,
        ciudad,
        estado,
        codigo_postal,
        rfc,
        contacto_nombre,
        contacto_telefono,
        contacto_email,
        modalidad_predeterminada,
        notas,
        activo,
        fecha_creacion,
        fecha_actualizacion
      FROM distribuidores
      WHERE id = ?
      LIMIT 1
    `, [id])

    if (distribuidores.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Distribuidor no encontrado.',
      })
    }

    const [productos] = await pool.query(`
      SELECT
        dp.id,
        dp.producto_id,
        p.codigo,
        p.nombre AS producto,
        p.unidad_medida,
        dp.cantidad_minima,
        dp.cantidad_maxima,
        dp.modalidad_permitida,
        dp.precio_distribuidor,
        dp.notas,
        dp.activo
      FROM distribuidor_productos dp
      INNER JOIN productos p
        ON p.id = dp.producto_id
      WHERE dp.distribuidor_id = ?
      ORDER BY p.nombre ASC
    `, [id])

    return res.json({
      success: true,
      data: {
        ...distribuidores[0],
        productos,
      },
    })
  } catch (error) {
    console.error('Error al obtener distribuidor:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al obtener el distribuidor.',
    })
  }
}

// =====================================================
// CREAR DISTRIBUIDOR
// =====================================================

export const crearDistribuidor = async (req, res) => {
  const distribuidor = normalizarDistribuidor(req.body)
  const errorValidacion = validarDistribuidor(distribuidor)

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const codigoTemporal =
      `TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`

    const [resultado] = await connection.query(`
      INSERT INTO distribuidores (
        codigo,
        nombre,
        apellido,
        empresa,
        email,
        telefono,
        telefono_secundario,
        direccion,
        colonia,
        ciudad,
        estado,
        codigo_postal,
        rfc,
        contacto_nombre,
        contacto_telefono,
        contacto_email,
        modalidad_predeterminada,
        notas,
        activo
      )
      VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `, [
      codigoTemporal,
      distribuidor.nombre,
      distribuidor.apellido,
      distribuidor.empresa,
      distribuidor.email,
      distribuidor.telefono,
      distribuidor.telefono_secundario,
      distribuidor.direccion,
      distribuidor.colonia,
      distribuidor.ciudad,
      distribuidor.estado,
      distribuidor.codigo_postal,
      distribuidor.rfc,
      distribuidor.contacto_nombre,
      distribuidor.contacto_telefono,
      distribuidor.contacto_email,
      distribuidor.modalidad_predeterminada,
      distribuidor.notas,
      distribuidor.activo,
    ])

    const codigo =
      `DIS-${String(resultado.insertId).padStart(4, '0')}`

    await connection.query(`
      UPDATE distribuidores
      SET codigo = ?
      WHERE id = ?
    `, [
      codigo,
      resultado.insertId,
    ])

    await connection.commit()

    return res.status(201).json({
      success: true,
      message: 'Distribuidor creado correctamente.',
      data: {
        id: resultado.insertId,
        codigo,
      },
    })
  } catch (error) {
    await connection.rollback()

    console.error('Error al crear distribuidor:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al crear el distribuidor.',
    })
  } finally {
    connection.release()
  }
}

// =====================================================
// ACTUALIZAR DISTRIBUIDOR
// =====================================================

export const actualizarDistribuidor = async (req, res) => {
  const id = Number(req.params.id)
  const distribuidor = normalizarDistribuidor(req.body)
  const errorValidacion = validarDistribuidor(distribuidor)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: 'El distribuidor indicado no es válido.',
    })
  }

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  try {
    const [resultado] = await pool.query(`
      UPDATE distribuidores
      SET
        nombre = ?,
        apellido = ?,
        empresa = ?,
        email = ?,
        telefono = ?,
        telefono_secundario = ?,
        direccion = ?,
        colonia = ?,
        ciudad = ?,
        estado = ?,
        codigo_postal = ?,
        rfc = ?,
        contacto_nombre = ?,
        contacto_telefono = ?,
        contacto_email = ?,
        modalidad_predeterminada = ?,
        notas = ?,
        activo = ?
      WHERE id = ?
    `, [
      distribuidor.nombre,
      distribuidor.apellido,
      distribuidor.empresa,
      distribuidor.email,
      distribuidor.telefono,
      distribuidor.telefono_secundario,
      distribuidor.direccion,
      distribuidor.colonia,
      distribuidor.ciudad,
      distribuidor.estado,
      distribuidor.codigo_postal,
      distribuidor.rfc,
      distribuidor.contacto_nombre,
      distribuidor.contacto_telefono,
      distribuidor.contacto_email,
      distribuidor.modalidad_predeterminada,
      distribuidor.notas,
      distribuidor.activo,
      id,
    ])

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Distribuidor no encontrado.',
      })
    }

    return res.json({
      success: true,
      message: 'Distribuidor actualizado correctamente.',
    })
  } catch (error) {
    console.error('Error al actualizar distribuidor:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al actualizar el distribuidor.',
    })
  }
}

// =====================================================
// ELIMINAR DISTRIBUIDOR
// Eliminación definitiva autorizada únicamente por permiso.
// El AUTO_INCREMENT no se modifica, por lo que el ID no se reutiliza.
// =====================================================

export const eliminarDistribuidor = async (req, res) => {
  const id = Number(req.params.id)

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: 'El distribuidor indicado no es válido.',
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [distribuidores] = await connection.query(`
      SELECT id, codigo
      FROM distribuidores
      WHERE id = ?
      LIMIT 1
      FOR UPDATE
    `, [id])

    if (distribuidores.length === 0) {
      await connection.rollback()

      return res.status(404).json({
        success: false,
        message: 'Distribuidor no encontrado.',
      })
    }

    await connection.query(`
      DELETE FROM distribuidor_productos
      WHERE distribuidor_id = ?
    `, [id])

    await connection.query(`
      DELETE FROM distribuidores
      WHERE id = ?
    `, [id])

    await connection.commit()

    return res.json({
      success: true,
      message: 'Distribuidor eliminado definitivamente.',
      data: {
        id,
        codigo: distribuidores[0].codigo,
      },
    })
  } catch (error) {
    await connection.rollback()

    console.error('Error al eliminar distribuidor:', error)

    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        success: false,
        message:
          'El distribuidor tiene operaciones históricas y no puede eliminarse.',
      })
    }

    return res.status(500).json({
      success: false,
      message: 'Error al eliminar el distribuidor.',
    })
  } finally {
    connection.release()
  }
}
