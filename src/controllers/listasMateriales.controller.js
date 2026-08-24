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

const normalizarDetalles = (detalles = []) => {
  if (!Array.isArray(detalles)) return []

  return detalles.map((detalle) => ({
    material_id: validarId(detalle.material_id),
    cantidad: Number(detalle.cantidad),
    desperdicio_porcentaje:
      detalle.desperdicio_porcentaje === '' ||
      detalle.desperdicio_porcentaje === null ||
      detalle.desperdicio_porcentaje === undefined
        ? 0
        : Number(detalle.desperdicio_porcentaje),
    notas: limpiarTexto(detalle.notas, 255),
  }))
}

const validarLista = ({ productoId, nombre, version, detalles }) => {
  if (!productoId) return 'El producto terminado es obligatorio.'
  if (!nombre) return 'El nombre de la lista es obligatorio.'
  if (!version) return 'La versión es obligatoria.'
  if (detalles.length === 0) return 'Agrega al menos un material.'

  const ids = detalles.map((detalle) => detalle.material_id)

  if (ids.some((id) => !id)) {
    return 'Todos los materiales deben ser válidos.'
  }

  if (new Set(ids).size !== ids.length) {
    return 'No se puede repetir un material en la misma lista.'
  }

  if (
    detalles.some(
      (detalle) =>
        !Number.isFinite(detalle.cantidad) ||
        detalle.cantidad <= 0
    )
  ) {
    return 'La cantidad de cada material debe ser mayor a cero.'
  }

  if (
    detalles.some(
      (detalle) =>
        !Number.isFinite(detalle.desperdicio_porcentaje) ||
        detalle.desperdicio_porcentaje < 0 ||
        detalle.desperdicio_porcentaje > 100
    )
  ) {
    return 'El desperdicio debe estar entre 0 y 100 por ciento.'
  }

  return null
}

const validarProductoYMateriales = async (
  connection,
  productoId,
  detalles
) => {
  const [productos] = await connection.query(`
    SELECT id
    FROM productos
    WHERE id = ?
      AND tipo = 'Producto'
      AND activo = 1
    LIMIT 1
  `, [productoId])

  if (productos.length === 0) {
    return {
      error:
        'La lista solo puede asignarse a un producto terminado activo.',
    }
  }

  const ids = detalles.map((detalle) => detalle.material_id)
  const marcadores = ids.map(() => '?').join(', ')

  const [materiales] = await connection.query(`
    SELECT
      p.id,
      COALESCE(um.nombre, p.unidad_medida) AS unidad_medida
    FROM productos p
    LEFT JOIN unidades_medida um
      ON um.id = p.unidad_inventario_id
    WHERE p.id IN (${marcadores})
      AND p.tipo = 'Material'
      AND p.activo = 1
  `, ids)

  if (materiales.length !== ids.length) {
    return {
      error:
        'Uno o más insumos no existen, están inactivos o no son materiales.',
    }
  }

  return {
    unidades: new Map(
      materiales.map((material) => [
        Number(material.id),
        material.unidad_medida,
      ])
    ),
  }
}

const guardarDetalles = async (
  connection,
  listaId,
  detalles,
  unidades
) => {
  await connection.query(`
    DELETE FROM lista_materiales_detalles
    WHERE lista_material_id = ?
  `, [listaId])

  for (const detalle of detalles) {
    await connection.query(`
      INSERT INTO lista_materiales_detalles (
        lista_material_id,
        material_id,
        cantidad,
        unidad_medida,
        desperdicio_porcentaje,
        notas
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      listaId,
      detalle.material_id,
      detalle.cantidad,
      unidades.get(detalle.material_id),
      detalle.desperdicio_porcentaje,
      detalle.notas,
    ])
  }
}

export const obtenerCatalogosListas = async (req, res) => {
  try {
    const [productos, materiales] = await Promise.all([
      pool.query(`
        SELECT id, codigo, nombre
        FROM productos
        WHERE tipo = 'Producto'
          AND activo = 1
        ORDER BY nombre
      `),
      pool.query(`
        SELECT
          p.id,
          p.codigo,
          p.nombre,
          COALESCE(um.nombre, p.unidad_medida) AS unidad_medida,
          COALESCE(um.simbolo, p.unidad_medida) AS unidad_simbolo
        FROM productos p
        LEFT JOIN unidades_medida um
          ON um.id = p.unidad_inventario_id
        WHERE p.tipo = 'Material'
          AND p.activo = 1
        ORDER BY p.nombre
      `),
    ])

    return res.json({
      success: true,
      data: {
        productos: productos[0],
        materiales: materiales[0],
      },
    })
  } catch (error) {
    console.error('Error al obtener catálogos de listas:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener los catálogos de materiales.',
    })
  }
}

export const obtenerListasMateriales = async (req, res) => {
  const productoId = req.query.producto_id
    ? validarId(req.query.producto_id)
    : null

  try {
    const parametros = []
    let filtro = ''

    if (productoId) {
      filtro = 'WHERE lm.producto_id = ?'
      parametros.push(productoId)
    }

    const [listas] = await pool.query(`
      SELECT
        lm.id,
        lm.producto_id,
        p.codigo AS producto_codigo,
        p.nombre AS producto,
        lm.nombre,
        lm.version,
        lm.activo,
        lm.fecha_creacion,
        lm.fecha_actualizacion,
        COUNT(lmd.id) AS total_materiales
      FROM listas_materiales lm
      INNER JOIN productos p
        ON p.id = lm.producto_id
      LEFT JOIN lista_materiales_detalles lmd
        ON lmd.lista_material_id = lm.id
      ${filtro}
      GROUP BY
        lm.id,
        lm.producto_id,
        p.codigo,
        p.nombre,
        lm.nombre,
        lm.version,
        lm.activo,
        lm.fecha_creacion,
        lm.fecha_actualizacion
      ORDER BY p.nombre, lm.activo DESC, lm.version DESC
    `, parametros)

    return res.json({ success: true, data: listas })
  } catch (error) {
    console.error('Error al obtener listas de materiales:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener las listas de materiales.',
    })
  }
}

export const obtenerListaMateriales = async (req, res) => {
  const id = validarId(req.params.id)

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'La lista indicada no es válida.',
    })
  }

  try {
    const [listas] = await pool.query(`
      SELECT
        lm.*,
        p.codigo AS producto_codigo,
        p.nombre AS producto
      FROM listas_materiales lm
      INNER JOIN productos p
        ON p.id = lm.producto_id
      WHERE lm.id = ?
      LIMIT 1
    `, [id])

    if (listas.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Lista de materiales no encontrada.',
      })
    }

    const [detalles] = await pool.query(`
      SELECT
        lmd.id,
        lmd.material_id,
        p.codigo AS material_codigo,
        p.nombre AS material,
        lmd.cantidad,
        lmd.unidad_medida,
        lmd.desperdicio_porcentaje,
        lmd.notas
      FROM lista_materiales_detalles lmd
      INNER JOIN productos p
        ON p.id = lmd.material_id
      WHERE lmd.lista_material_id = ?
      ORDER BY p.nombre
    `, [id])

    return res.json({
      success: true,
      data: {
        ...listas[0],
        detalles,
      },
    })
  } catch (error) {
    console.error('Error al obtener lista de materiales:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener la lista de materiales.',
    })
  }
}

export const crearListaMateriales = async (req, res) => {
  const productoId = validarId(req.body.producto_id)
  const nombre = limpiarTexto(req.body.nombre, 150)
  const version = limpiarTexto(req.body.version, 20)
  const activo = req.body.activo === undefined
    ? 1
    : Number(Boolean(Number(req.body.activo)))
  const detalles = normalizarDetalles(req.body.detalles)
  const errorValidacion = validarLista({
    productoId,
    nombre,
    version,
    detalles,
  })

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const validacion = await validarProductoYMateriales(
      connection,
      productoId,
      detalles
    )

    if (validacion.error) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: validacion.error,
      })
    }

    if (activo === 1) {
      await connection.query(`
        UPDATE listas_materiales
        SET activo = 0
        WHERE producto_id = ?
      `, [productoId])
    }

    const [resultado] = await connection.query(`
      INSERT INTO listas_materiales (
        producto_id,
        nombre,
        version,
        activo
      )
      VALUES (?, ?, ?, ?)
    `, [productoId, nombre, version, activo])

    await guardarDetalles(
      connection,
      resultado.insertId,
      detalles,
      validacion.unidades
    )

    await connection.commit()

    return res.status(201).json({
      success: true,
      message: 'Lista de materiales creada correctamente.',
      data: { id: resultado.insertId },
    })
  } catch (error) {
    await connection.rollback()

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Ya existe esa versión para el producto.',
      })
    }

    console.error('Error al crear lista de materiales:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al crear la lista de materiales.',
    })
  } finally {
    connection.release()
  }
}

export const actualizarListaMateriales = async (req, res) => {
  const id = validarId(req.params.id)
  const productoId = validarId(req.body.producto_id)
  const nombre = limpiarTexto(req.body.nombre, 150)
  const version = limpiarTexto(req.body.version, 20)
  const activo = Number(Boolean(Number(req.body.activo)))
  const detalles = normalizarDetalles(req.body.detalles)
  const errorValidacion = validarLista({
    productoId,
    nombre,
    version,
    detalles,
  })

  if (!id || errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion || 'La lista indicada no es válida.',
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [existentes] = await connection.query(`
      SELECT id, producto_id, bloqueada
      FROM listas_materiales
      WHERE id = ?
      LIMIT 1
      FOR UPDATE
    `, [id])

    if (existentes.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        success: false,
        message: 'Lista de materiales no encontrada.',
      })
    }

    if (Number(existentes[0].producto_id) !== productoId) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message:
          'El producto terminado de una lista existente no puede cambiarse.',
      })
    }

    if (Number(existentes[0].bloqueada) === 1) {
      await connection.rollback()
      return res.status(409).json({
        success: false,
        message:
          'Esta versión ya fue utilizada por Producción. Crea una nueva versión para modificar sus materiales.',
      })
    }

    const validacion = await validarProductoYMateriales(
      connection,
      productoId,
      detalles
    )

    if (validacion.error) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: validacion.error,
      })
    }

    if (activo === 1) {
      await connection.query(`
        UPDATE listas_materiales
        SET activo = 0
        WHERE producto_id = ?
          AND id <> ?
      `, [productoId, id])
    }

    await connection.query(`
      UPDATE listas_materiales
      SET
        nombre = ?,
        version = ?,
        activo = ?
      WHERE id = ?
    `, [nombre, version, activo, id])

    await guardarDetalles(
      connection,
      id,
      detalles,
      validacion.unidades
    )

    await connection.commit()

    return res.json({
      success: true,
      message: 'Lista de materiales actualizada correctamente.',
      data: { id },
    })
  } catch (error) {
    await connection.rollback()

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Ya existe esa versión para el producto.',
      })
    }

    console.error('Error al actualizar lista de materiales:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al actualizar la lista de materiales.',
    })
  } finally {
    connection.release()
  }
}
