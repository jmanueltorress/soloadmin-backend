import pool from '../config/database.js'

const validarId = (valor) => {
  const id = Number(valor)
  return Number.isInteger(id) && id > 0 ? id : null
}

const limpiarTexto = (valor, maximo = null) => {
  const texto = String(valor ?? '').trim()
  if (!texto) return null
  return maximo ? texto.slice(0, maximo) : texto
}

const normalizarProveedor = (body = {}) => ({
  tipo_persona: body.tipo_persona === 'Fisica' ? 'Fisica' : 'Moral',
  nombre: limpiarTexto(body.nombre, 100),
  apellido: limpiarTexto(body.apellido, 100),
  empresa: limpiarTexto(body.empresa, 150),
  razon_social: limpiarTexto(body.razon_social, 200),
  email: limpiarTexto(body.email, 150)?.toLowerCase() || null,
  telefono: limpiarTexto(body.telefono, 20),
  telefono_secundario: limpiarTexto(body.telefono_secundario, 20),
  direccion: limpiarTexto(body.direccion, 255),
  colonia: limpiarTexto(body.colonia, 100),
  ciudad: limpiarTexto(body.ciudad, 100),
  estado: limpiarTexto(body.estado, 100),
  codigo_postal: limpiarTexto(body.codigo_postal, 10),
  rfc: limpiarTexto(body.rfc, 13)?.toUpperCase() || null,
  contacto_nombre: limpiarTexto(body.contacto_nombre, 150),
  contacto_telefono: limpiarTexto(body.contacto_telefono, 20),
  contacto_email:
    limpiarTexto(body.contacto_email, 150)?.toLowerCase() || null,
  notas: limpiarTexto(body.notas),
  activo: body.activo === undefined
    ? 1
    : Number(Boolean(Number(body.activo))),
})

const correoValido = (correo) => (
  !correo || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
)

const validarProveedor = (proveedor) => {
  if (
    proveedor.tipo_persona === 'Fisica' &&
    !proveedor.nombre
  ) {
    return 'El nombre del proveedor es obligatorio.'
  }

  if (
    proveedor.tipo_persona === 'Moral' &&
    !proveedor.empresa &&
    !proveedor.razon_social
  ) {
    return 'La empresa o razón social es obligatoria.'
  }

  if (!correoValido(proveedor.email)) {
    return 'El correo principal no es válido.'
  }

  if (!correoValido(proveedor.contacto_email)) {
    return 'El correo del contacto no es válido.'
  }

  return null
}

const validarDuplicados = async (connection, proveedor, excluirId = null) => {
  const condiciones = []
  const parametros = []

  if (proveedor.rfc) {
    condiciones.push('UPPER(rfc) = ?')
    parametros.push(proveedor.rfc)
  }

  if (proveedor.email) {
    condiciones.push('LOWER(email) = ?')
    parametros.push(proveedor.email)
  }

  if (condiciones.length === 0) return null

  let excluir = ''
  if (excluirId) {
    excluir = 'AND id <> ?'
    parametros.push(excluirId)
  }

  const [rows] = await connection.query(`
    SELECT id, rfc, email
    FROM proveedores
    WHERE (${condiciones.join(' OR ')})
      ${excluir}
    LIMIT 1
  `, parametros)

  if (rows.length === 0) return null

  if (
    proveedor.rfc &&
    String(rows[0].rfc || '').toUpperCase() === proveedor.rfc
  ) {
    return 'Ya existe un proveedor con ese RFC.'
  }

  return 'Ya existe un proveedor con ese correo electrónico.'
}

// =====================================================
// LISTADO
// =====================================================

export const obtenerProveedores = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        pr.id,
        pr.tipo_persona,
        pr.nombre,
        pr.apellido,
        pr.empresa,
        pr.razon_social,
        COALESCE(
          NULLIF(pr.empresa, ''),
          NULLIF(pr.razon_social, ''),
          TRIM(CONCAT_WS(' ', pr.nombre, pr.apellido))
        ) AS nombre_mostrar,
        pr.email,
        pr.telefono,
        pr.ciudad,
        pr.estado,
        pr.rfc,
        pr.contacto_nombre,
        pr.activo,
        pr.fecha_creacion,
        pr.fecha_actualizacion,
        (
          SELECT COUNT(*)
          FROM producto_proveedores AS pp
          INNER JOIN productos AS p
            ON p.id = pp.producto_id
          WHERE pp.proveedor_id = pr.id
            AND pp.activo = 1
            AND p.tipo = 'Material'
            AND p.activo = 1
        ) AS materiales_activos,
        (
          SELECT COUNT(*)
          FROM ordenes_compra AS oc
          WHERE oc.proveedor_id = pr.id
        ) AS total_ordenes,
        (
          SELECT MAX(oc.fecha_orden)
          FROM ordenes_compra AS oc
          WHERE oc.proveedor_id = pr.id
        ) AS ultima_compra,
        (
          SELECT COALESCE(SUM(oc.total), 0)
          FROM ordenes_compra AS oc
          WHERE oc.proveedor_id = pr.id
            AND oc.estado NOT IN ('Rechazada', 'Cancelada')
        ) AS total_comprado
      FROM proveedores AS pr
      ORDER BY
        pr.activo DESC,
        nombre_mostrar ASC
    `)

    return res.json({ success: true, data: rows })
  } catch (error) {
    console.error('Error al obtener proveedores:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener los proveedores.',
    })
  }
}

// =====================================================
// DETALLE
// =====================================================

export const obtenerProveedor = async (req, res) => {
  const id = validarId(req.params.id)

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'El proveedor indicado no es válido.',
    })
  }

  try {
    const [proveedores] = await pool.query(`
      SELECT
        pr.*,
        COALESCE(
          NULLIF(pr.empresa, ''),
          NULLIF(pr.razon_social, ''),
          TRIM(CONCAT_WS(' ', pr.nombre, pr.apellido))
        ) AS nombre_mostrar
      FROM proveedores AS pr
      WHERE pr.id = ?
      LIMIT 1
    `, [id])

    if (proveedores.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Proveedor no encontrado.',
      })
    }

    const [materiales, ordenes] = await Promise.all([
      pool.query(`
        SELECT
          pp.id AS relacion_id,
          pp.producto_id,
          p.codigo,
          p.nombre AS material,
          p.marca,
          p.modelo,
          c.nombre AS categoria,
          tm.nombre AS tipo_material,
          pp.codigo_proveedor,
          pp.precio_compra,
          pp.cantidad_minima_compra,
          pp.unidad_compra_id,
          um.nombre AS unidad_compra,
          um.simbolo AS unidad_compra_simbolo,
          pp.cantidad_por_presentacion,
          pp.tiempo_entrega_dias,
          pp.proveedor_principal,
          pp.activo,
          pp.notas,
          pp.fecha_actualizacion
        FROM producto_proveedores AS pp
        INNER JOIN productos AS p
          ON p.id = pp.producto_id
        LEFT JOIN categorias AS c
          ON c.id = p.categoria_id
        LEFT JOIN tipos_materiales AS tm
          ON tm.id = p.tipo_material_id
        LEFT JOIN unidades_medida AS um
          ON um.id = pp.unidad_compra_id
        WHERE pp.proveedor_id = ?
          AND p.tipo = 'Material'
        ORDER BY pp.activo DESC, p.nombre ASC
      `, [id]),
      pool.query(`
        SELECT
          oc.id,
          oc.folio,
          oc.fecha_orden,
          oc.fecha_entrega_estimada,
          oc.total,
          oc.estado
        FROM ordenes_compra AS oc
        WHERE oc.proveedor_id = ?
        ORDER BY oc.fecha_orden DESC, oc.id DESC
        LIMIT 20
      `, [id]),
    ])

    return res.json({
      success: true,
      data: {
        ...proveedores[0],
        materiales: materiales[0],
        ordenes_recientes: ordenes[0],
      },
    })
  } catch (error) {
    console.error('Error al obtener proveedor:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener el proveedor.',
    })
  }
}

// =====================================================
// CREAR
// =====================================================

export const crearProveedor = async (req, res) => {
  const proveedor = normalizarProveedor(req.body)
  const errorValidacion = validarProveedor(proveedor)

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    const duplicado = await validarDuplicados(connection, proveedor)
    if (duplicado) {
      return res.status(409).json({ success: false, message: duplicado })
    }

    const [resultado] = await connection.query(`
      INSERT INTO proveedores (
        tipo_persona,
        nombre,
        apellido,
        empresa,
        razon_social,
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
        notas,
        activo
      )
      VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `, [
      proveedor.tipo_persona,
      proveedor.nombre,
      proveedor.apellido,
      proveedor.empresa,
      proveedor.razon_social,
      proveedor.email,
      proveedor.telefono,
      proveedor.telefono_secundario,
      proveedor.direccion,
      proveedor.colonia,
      proveedor.ciudad,
      proveedor.estado,
      proveedor.codigo_postal,
      proveedor.rfc,
      proveedor.contacto_nombre,
      proveedor.contacto_telefono,
      proveedor.contacto_email,
      proveedor.notas,
      proveedor.activo,
    ])

    return res.status(201).json({
      success: true,
      message: 'Proveedor creado correctamente.',
      data: { id: resultado.insertId },
    })
  } catch (error) {
    console.error('Error al crear proveedor:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al crear el proveedor.',
    })
  } finally {
    connection.release()
  }
}

// =====================================================
// ACTUALIZAR
// =====================================================

export const actualizarProveedor = async (req, res) => {
  const id = validarId(req.params.id)
  const proveedor = normalizarProveedor(req.body)
  const errorValidacion = validarProveedor(proveedor)

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'El proveedor indicado no es válido.',
    })
  }

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    const [existentes] = await connection.query(`
      SELECT id
      FROM proveedores
      WHERE id = ?
      LIMIT 1
    `, [id])

    if (existentes.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Proveedor no encontrado.',
      })
    }

    const duplicado = await validarDuplicados(connection, proveedor, id)
    if (duplicado) {
      return res.status(409).json({ success: false, message: duplicado })
    }

    await connection.query(`
      UPDATE proveedores
      SET
        tipo_persona = ?,
        nombre = ?,
        apellido = ?,
        empresa = ?,
        razon_social = ?,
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
        notas = ?
      WHERE id = ?
    `, [
      proveedor.tipo_persona,
      proveedor.nombre,
      proveedor.apellido,
      proveedor.empresa,
      proveedor.razon_social,
      proveedor.email,
      proveedor.telefono,
      proveedor.telefono_secundario,
      proveedor.direccion,
      proveedor.colonia,
      proveedor.ciudad,
      proveedor.estado,
      proveedor.codigo_postal,
      proveedor.rfc,
      proveedor.contacto_nombre,
      proveedor.contacto_telefono,
      proveedor.contacto_email,
      proveedor.notas,
      id,
    ])

    return res.json({
      success: true,
      message: 'Proveedor actualizado correctamente.',
      data: { id },
    })
  } catch (error) {
    console.error('Error al actualizar proveedor:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al actualizar el proveedor.',
    })
  } finally {
    connection.release()
  }
}

// =====================================================
// CAMBIAR ESTADO
// =====================================================

export const cambiarEstadoProveedor = async (req, res) => {
  const id = validarId(req.params.id)
  const activo = Number(Boolean(Number(req.body.activo)))

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'El proveedor indicado no es válido.',
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [resultado] = await connection.query(`
      UPDATE proveedores
      SET activo = ?
      WHERE id = ?
    `, [activo, id])

    if (resultado.affectedRows === 0) {
      await connection.rollback()
      return res.status(404).json({
        success: false,
        message: 'Proveedor no encontrado.',
      })
    }

    if (!activo) {
      await connection.query(`
        UPDATE producto_proveedores
        SET
          activo = 0,
          proveedor_principal = 0
        WHERE proveedor_id = ?
      `, [id])
    }

    await connection.commit()

    return res.json({
      success: true,
      message: activo
        ? 'Proveedor activado correctamente.'
        : 'Proveedor desactivado correctamente.',
      data: { id, activo },
    })
  } catch (error) {
    await connection.rollback()
    console.error('Error al cambiar estado del proveedor:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al cambiar el estado del proveedor.',
    })
  } finally {
    connection.release()
  }
}
