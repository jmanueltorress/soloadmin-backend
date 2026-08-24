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

const numeroNoNegativo = (valor, predeterminado = null) => {
  if (valor === '' || valor === null || valor === undefined) {
    return predeterminado
  }

  const numero = Number(valor)
  return Number.isFinite(numero) && numero >= 0
    ? numero
    : NaN
}

const normalizarProducto = (body = {}) => ({
  nombre: limpiarTexto(body.nombre, 150),
  descripcion: limpiarTexto(body.descripcion),
  tipo: body.tipo === 'Producto' ? 'Producto' : 'Material',
  area_fabricacion:
    ['Carpinteria', 'CorteLaser'].includes(body.area_fabricacion)
      ? body.area_fabricacion
      : null,
  categoria_id: validarId(body.categoria_id),
  tipo_material_id: validarId(body.tipo_material_id),
  unidad_inventario_id: validarId(body.unidad_inventario_id),
  unidad_secundaria_id: validarId(body.unidad_secundaria_id),
  formato: limpiarTexto(body.formato, 50),
  cantidad_por_presentacion:
    numeroNoNegativo(body.cantidad_por_presentacion),
  unidad_dimensiones_id: validarId(body.unidad_dimensiones_id),
  largo: numeroNoNegativo(body.largo),
  ancho: numeroNoNegativo(body.ancho),
  alto: numeroNoNegativo(body.alto),
  espesor: numeroNoNegativo(body.espesor),
  diametro: numeroNoNegativo(body.diametro),
  peso: numeroNoNegativo(body.peso),
  capacidad: numeroNoNegativo(body.capacidad),
  color: limpiarTexto(body.color, 100),
  acabado: limpiarTexto(body.acabado, 100),
  marca: body.tipo === 'Producto'
    ? 'SOLO'
    : limpiarTexto(body.marca, 100),
  modelo: limpiarTexto(body.modelo, 100),
  datos_electricos: limpiarTexto(body.datos_electricos, 255),
  datos_seguridad: limpiarTexto(body.datos_seguridad),
  compatibilidad_maquinaria:
    limpiarTexto(body.compatibilidad_maquinaria),
  destino_insumo: limpiarTexto(body.destino_insumo, 30),
  permite_fracciones: Number(Boolean(Number(body.permite_fracciones))),
  permite_pedaceria: Number(Boolean(Number(body.permite_pedaceria))),
  permite_remanentes: Number(Boolean(Number(body.permite_remanentes))),
  unidad_pedaceria_id: validarId(body.unidad_pedaceria_id),
  se_utiliza_fabricacion:
    Number(Boolean(Number(body.se_utiliza_fabricacion))),
  se_puede_vender: Number(Boolean(Number(body.se_puede_vender))),
  uso_interno: Number(Boolean(Number(body.uso_interno))),
  precio_compra: numeroNoNegativo(body.precio_compra, 0),
  precio_venta: numeroNoNegativo(body.precio_venta, 0),
  stock_minimo: numeroNoNegativo(body.stock_minimo, 0),
  stock_maximo: numeroNoNegativo(body.stock_maximo),
  activo: body.activo === undefined
    ? 1
    : Number(Boolean(Number(body.activo))),
})

const normalizarColores = (colores = []) => {
  if (!Array.isArray(colores)) return []

  const normalizados = colores.map((color) => ({
    nombre: limpiarTexto(color.nombre, 100),
    codigo_hex: limpiarTexto(color.codigo_hex, 9),
    acabado: limpiarTexto(color.acabado, 100),
    predeterminado: Number(Boolean(Number(color.predeterminado))),
    activo: color.activo === undefined
      ? 1
      : Number(Boolean(Number(color.activo))),
  }))

  const activos = normalizados.filter((color) => color.activo === 1)
  if (activos.length && !activos.some((color) => color.predeterminado === 1)) {
    activos[0].predeterminado = 1
  }

  let encontrado = false
  normalizados.forEach((color) => {
    if (color.activo === 1 && color.predeterminado === 1 && !encontrado) {
      encontrado = true
    } else {
      color.predeterminado = 0
    }
  })

  return normalizados
}

const normalizarMateriales = (materiales = []) => {
  if (!Array.isArray(materiales)) return []

  return materiales.map((material) => ({
    material_id: validarId(material.material_id),
    cantidad: Number(material.cantidad),
    desperdicio_porcentaje:
      material.desperdicio_porcentaje === '' ||
      material.desperdicio_porcentaje === null ||
      material.desperdicio_porcentaje === undefined
        ? 0
        : Number(material.desperdicio_porcentaje),
    notas: limpiarTexto(material.notas, 255),
  }))
}

const normalizarProveedores = (proveedores = []) => {
  if (!Array.isArray(proveedores)) return []

  const normalizados = proveedores.map((proveedor) => ({
    proveedor_id: validarId(proveedor.proveedor_id),
    codigo_proveedor:
      limpiarTexto(proveedor.codigo_proveedor, 50),
    precio_compra:
      numeroNoNegativo(proveedor.precio_compra, 0),
    cantidad_minima_compra:
      numeroNoNegativo(proveedor.cantidad_minima_compra, 1),
    unidad_compra_id: validarId(proveedor.unidad_compra_id),
    cantidad_por_presentacion:
      numeroNoNegativo(proveedor.cantidad_por_presentacion),
    tiempo_entrega_dias:
      numeroNoNegativo(proveedor.tiempo_entrega_dias),
    proveedor_principal:
      Number(Boolean(Number(proveedor.proveedor_principal))),
    activo: proveedor.activo === undefined
      ? 1
      : Number(Boolean(Number(proveedor.activo))),
    notas: limpiarTexto(proveedor.notas, 255),
  }))

  const activos = normalizados.filter((item) => item.activo === 1)

  if (
    activos.length > 0 &&
    !activos.some((item) => item.proveedor_principal === 1)
  ) {
    activos[0].proveedor_principal = 1
  }

  return normalizados
}

const validarProducto = (producto, proveedores) => {
  if (!producto.nombre) {
    return 'El nombre es obligatorio.'
  }

  if (!producto.unidad_inventario_id) {
    return 'La unidad de inventario es obligatoria.'
  }

  if (!producto.categoria_id) {
    return 'La categoría es obligatoria.'
  }

  if (producto.tipo === 'Material' && !producto.tipo_material_id) {
    return 'El tipo de material es obligatorio.'
  }

  if (producto.tipo === 'Producto' && !producto.area_fabricacion) {
    return 'El área de fabricación es obligatoria.'
  }

  if (producto.tipo === 'Producto' && proveedores.length > 0) {
    return 'Los productos fabricados no se relacionan con proveedores directos.'
  }

  if (
    producto.stock_maximo !== null &&
    producto.stock_maximo < producto.stock_minimo
  ) {
    return 'El stock máximo no puede ser menor que el stock mínimo.'
  }

  const destinos = [
    'Produccion',
    'Mantenimiento',
    'Empaque',
    'Limpieza',
    'Seguridad',
    'Uso general',
  ]

  if (
    producto.destino_insumo &&
    !destinos.includes(producto.destino_insumo)
  ) {
    return 'El destino del insumo no es válido.'
  }

  const ids = proveedores.map((item) => item.proveedor_id)

  if (ids.some((id) => !id)) {
    return 'Todos los proveedores deben ser válidos.'
  }

  if (new Set(ids).size !== ids.length) {
    return 'No se puede repetir un proveedor.'
  }

  const principales = proveedores.filter(
    (item) => item.activo === 1 && item.proveedor_principal === 1
  )

  if (principales.length > 1) {
    return 'Solo puede existir un proveedor principal.'
  }

  const valoresNumericos = [
    producto.cantidad_por_presentacion,
    producto.largo,
    producto.ancho,
    producto.alto,
    producto.espesor,
    producto.diametro,
    producto.peso,
    producto.capacidad,
    producto.precio_compra,
    producto.precio_venta,
    producto.stock_minimo,
    producto.stock_maximo,
    ...proveedores.flatMap((item) => [
      item.precio_compra,
      item.cantidad_minima_compra,
      item.cantidad_por_presentacion,
      item.tiempo_entrega_dias,
    ]),
  ]

  if (valoresNumericos.some((valor) => Number.isNaN(valor))) {
    return 'Las cantidades y precios deben ser números no negativos.'
  }

  return null
}

const validarColores = (colores) => {
  if (colores.some((color) => !color.nombre)) {
    return 'Todos los colores deben tener nombre.'
  }

  const claves = colores.map((color) =>
    `${color.nombre.toLowerCase()}|${String(color.acabado || '').toLowerCase()}`
  )

  if (new Set(claves).size !== claves.length) {
    return 'No se puede repetir el mismo color y acabado.'
  }

  if (
    colores.some(
      (color) => color.codigo_hex && !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color.codigo_hex)
    )
  ) {
    return 'El código hexadecimal de un color no es válido.'
  }

  return null
}

const validarMateriales = (materiales) => {
  const ids = materiales.map((material) => material.material_id)

  if (ids.some((id) => !id)) {
    return 'Todos los materiales seleccionados deben ser válidos.'
  }

  if (new Set(ids).size !== ids.length) {
    return 'No se puede repetir un material en la lista.'
  }

  if (
    materiales.some(
      (material) =>
        !Number.isFinite(material.cantidad) || material.cantidad <= 0
    )
  ) {
    return 'La cantidad de cada material debe ser mayor a cero.'
  }

  if (
    materiales.some(
      (material) =>
        !Number.isFinite(material.desperdicio_porcentaje) ||
        material.desperdicio_porcentaje < 0 ||
        material.desperdicio_porcentaje > 100
    )
  ) {
    return 'El desperdicio debe estar entre 0 y 100 por ciento.'
  }

  return null
}

const obtenerDatosUnidad = async (connection, unidadId) => {
  const [unidades] = await connection.query(`
    SELECT id, clave, simbolo
    FROM unidades_medida
    WHERE id = ?
      AND activo = 1
    LIMIT 1
  `, [unidadId])

  return unidades[0] || null
}

const generarCodigo = async (connection, tipo) => {
  const prefijo = tipo === 'Producto' ? 'PF' : 'MAT'

  const [secuencias] = await connection.query(`
    SELECT ultimo_numero
    FROM secuencias_productos
    WHERE prefijo = ?
    LIMIT 1
    FOR UPDATE
  `, [prefijo])

  if (secuencias.length === 0) {
    throw new Error(`No existe la secuencia ${prefijo}.`)
  }

  const siguiente = Number(secuencias[0].ultimo_numero) + 1

  await connection.query(`
    UPDATE secuencias_productos
    SET ultimo_numero = ?
    WHERE prefijo = ?
  `, [siguiente, prefijo])

  return `${prefijo}-${String(siguiente).padStart(4, '0')}`
}

const sincronizarProveedores = async (
  connection,
  productoId,
  proveedores
) => {
  await connection.query(`
    UPDATE producto_proveedores
    SET
      activo = 0,
      proveedor_principal = 0
    WHERE producto_id = ?
  `, [productoId])

  for (const proveedor of proveedores) {
    await connection.query(`
      INSERT INTO producto_proveedores (
        producto_id,
        proveedor_id,
        codigo_proveedor,
        precio_compra,
        cantidad_minima_compra,
        unidad_compra_id,
        cantidad_por_presentacion,
        tiempo_entrega_dias,
        proveedor_principal,
        activo,
        notas
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        codigo_proveedor = VALUES(codigo_proveedor),
        precio_compra = VALUES(precio_compra),
        cantidad_minima_compra = VALUES(cantidad_minima_compra),
        unidad_compra_id = VALUES(unidad_compra_id),
        cantidad_por_presentacion = VALUES(cantidad_por_presentacion),
        tiempo_entrega_dias = VALUES(tiempo_entrega_dias),
        proveedor_principal = VALUES(proveedor_principal),
        activo = VALUES(activo),
        notas = VALUES(notas)
    `, [
      productoId,
      proveedor.proveedor_id,
      proveedor.codigo_proveedor,
      proveedor.precio_compra,
      proveedor.cantidad_minima_compra,
      proveedor.unidad_compra_id,
      proveedor.cantidad_por_presentacion,
      proveedor.tiempo_entrega_dias,
      proveedor.proveedor_principal,
      proveedor.activo,
      proveedor.notas,
    ])
  }
}

const validarCategoria = async (connection, producto) => {
  const [categorias] = await connection.query(`
    SELECT id, tipo_aplicable, area
    FROM categorias
    WHERE id = ?
      AND activo = 1
    LIMIT 1
  `, [producto.categoria_id])

  if (categorias.length === 0) {
    return 'La categoría no existe o está inactiva.'
  }

  const categoria = categorias[0]
  if (categoria.tipo_aplicable !== producto.tipo) {
    return producto.tipo === 'Material'
      ? 'La categoría seleccionada no corresponde a materiales e insumos.'
      : 'La categoría seleccionada no corresponde a productos fabricados.'
  }

  const areaEsperada = producto.tipo === 'Material'
    ? 'Materiales'
    : producto.area_fabricacion

  if (categoria.area !== areaEsperada) {
    return 'La categoría no corresponde al área seleccionada.'
  }

  return null
}

const sincronizarColores = async (connection, productoId, colores) => {
  await connection.query(`
    DELETE FROM producto_colores
    WHERE producto_id = ?
  `, [productoId])

  for (const color of colores) {
    await connection.query(`
      INSERT INTO producto_colores (
        producto_id,
        nombre,
        codigo_hex,
        acabado,
        predeterminado,
        activo
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      productoId,
      color.nombre,
      color.codigo_hex,
      color.acabado,
      color.predeterminado,
      color.activo,
    ])
  }
}

const obtenerUnidadesMateriales = async (connection, materiales) => {
  if (materiales.length === 0) return new Map()

  const ids = materiales.map((material) => material.material_id)
  const marcadores = ids.map(() => '?').join(', ')
  const [rows] = await connection.query(`
    SELECT
      p.id,
      COALESCE(um.nombre, p.unidad_medida) AS unidad_medida
    FROM productos AS p
    LEFT JOIN unidades_medida AS um
      ON um.id = p.unidad_inventario_id
    WHERE p.id IN (${marcadores})
      AND p.tipo = 'Material'
      AND p.activo = 1
  `, ids)

  if (rows.length !== ids.length) {
    throw new Error('MATERIALES_INVALIDOS')
  }

  return new Map(rows.map((row) => [Number(row.id), row.unidad_medida]))
}

const insertarDetallesLista = async (
  connection,
  listaId,
  materiales,
  unidades
) => {
  for (const material of materiales) {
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
      material.material_id,
      material.cantidad,
      unidades.get(material.material_id),
      material.desperdicio_porcentaje,
      material.notas,
    ])
  }
}

const obtenerSiguienteVersion = async (connection, productoId) => {
  const [rows] = await connection.query(`
    SELECT COALESCE(
      MAX(CAST(SUBSTRING_INDEX(version, '.', 1) AS UNSIGNED)),
      0
    ) AS ultima_version
    FROM listas_materiales
    WHERE producto_id = ?
  `, [productoId])

  return `${Number(rows[0].ultima_version) + 1}.0`
}

const sincronizarListaMateriales = async (
  connection,
  productoId,
  productoNombre,
  materiales,
  esCreacion
) => {
  const unidades = await obtenerUnidadesMateriales(connection, materiales)

  const [listas] = await connection.query(`
    SELECT id, version, bloqueada
    FROM listas_materiales
    WHERE producto_id = ?
      AND activo = 1
    ORDER BY id DESC
    LIMIT 1
    FOR UPDATE
  `, [productoId])

  if (esCreacion || listas.length === 0) {
    const version = await obtenerSiguienteVersion(connection, productoId)
    const [resultado] = await connection.query(`
      INSERT INTO listas_materiales (
        producto_id,
        nombre,
        version,
        activo,
        bloqueada
      )
      VALUES (?, ?, ?, 1, 0)
    `, [productoId, `Materiales de ${productoNombre}`, version])

    await insertarDetallesLista(
      connection,
      resultado.insertId,
      materiales,
      unidades
    )
    return resultado.insertId
  }

  const actual = listas[0]
  if (Number(actual.bloqueada) === 1) {
    await connection.query(`
      UPDATE listas_materiales
      SET activo = 0
      WHERE producto_id = ?
    `, [productoId])

    const version = await obtenerSiguienteVersion(connection, productoId)
    const [resultado] = await connection.query(`
      INSERT INTO listas_materiales (
        producto_id,
        nombre,
        version,
        activo,
        bloqueada
      )
      VALUES (?, ?, ?, 1, 0)
    `, [
      productoId,
      `Materiales de ${productoNombre}`,
      version,
    ])

    await insertarDetallesLista(
      connection,
      resultado.insertId,
      materiales,
      unidades
    )
    return resultado.insertId
  }

  await connection.query(`
    UPDATE listas_materiales
    SET nombre = ?
    WHERE id = ?
  `, [`Materiales de ${productoNombre}`, actual.id])

  await connection.query(`
    DELETE FROM lista_materiales_detalles
    WHERE lista_material_id = ?
  `, [actual.id])

  await insertarDetallesLista(
    connection,
    actual.id,
    materiales,
    unidades
  )
  return actual.id
}

// =====================================================
// OBTENER PRODUCTOS Y MATERIALES
// =====================================================

export const obtenerProductos = async (req, res) => {
  const tipoSolicitado = req.tipoProductoForzado || req.query.tipo
  const tipo = ['Material', 'Producto'].includes(tipoSolicitado)
    ? tipoSolicitado
    : null

  try {
    const [productos] = await pool.query(`
      SELECT
        p.id,
        p.codigo,
        p.nombre,
        p.descripcion,
        p.tipo,
        p.area_fabricacion,
        p.categoria_id,
        c.nombre AS categoria,
        p.tipo_material_id,
        tm.nombre AS tipo_material,
        p.unidad_medida,
        p.unidad_inventario_id,
        ui.nombre AS unidad_inventario,
        ui.simbolo AS unidad_inventario_simbolo,
        p.formato,
        p.color,
        p.acabado,
        p.marca,
        p.modelo,
        p.precio_compra,
        p.precio_venta,
        p.stock_minimo,
        p.stock_maximo,
        p.destino_insumo,
        p.permite_fracciones,
        p.permite_pedaceria,
        p.permite_remanentes,
        p.se_utiliza_fabricacion,
        p.se_puede_vender,
        p.uso_interno,
        p.activo,
        p.fecha_creacion,
        p.fecha_actualizacion,
        (
          SELECT rm.id
          FROM render_modelos_estandar rm
          WHERE rm.producto_id = p.id
            AND rm.orden_fabricacion_id IS NULL
            AND rm.archivo_glb IS NOT NULL
            AND rm.activo = 1
          ORDER BY rm.id DESC
          LIMIT 1
        ) AS render_aprobado_id,
        (
          SELECT COUNT(DISTINCT lm.producto_id)
          FROM lista_materiales_detalles lmd_v
          INNER JOIN listas_materiales lm
            ON lm.id = lmd_v.lista_material_id
            AND lm.activo = 1
          INNER JOIN productos pf
            ON pf.id = lm.producto_id
            AND pf.activo = 1
          WHERE lmd_v.material_id = p.id
        ) AS total_productos_vinculados,
        COUNT(DISTINCT pp.id) AS total_proveedores,
        MAX(
          CASE
            WHEN pp.proveedor_principal = 1
              AND pp.activo = 1
            THEN COALESCE(pr.empresa, pr.nombre)
            ELSE NULL
          END
        ) AS proveedor_principal
      FROM productos p
      LEFT JOIN categorias c
        ON c.id = p.categoria_id
      LEFT JOIN tipos_materiales tm
        ON tm.id = p.tipo_material_id
      LEFT JOIN unidades_medida ui
        ON ui.id = p.unidad_inventario_id
      LEFT JOIN producto_proveedores pp
        ON pp.producto_id = p.id
        AND pp.activo = 1
      LEFT JOIN proveedores pr
        ON pr.id = pp.proveedor_id
      WHERE p.eliminado = 0
        AND (? IS NULL OR p.tipo = ?)
      GROUP BY
        p.id,
        p.codigo,
        p.nombre,
        p.descripcion,
        p.tipo,
        p.area_fabricacion,
        p.categoria_id,
        c.nombre,
        p.tipo_material_id,
        tm.nombre,
        p.unidad_medida,
        p.unidad_inventario_id,
        ui.nombre,
        ui.simbolo,
        p.formato,
        p.color,
        p.acabado,
        p.marca,
        p.modelo,
        p.precio_compra,
        p.precio_venta,
        p.stock_minimo,
        p.stock_maximo,
        p.destino_insumo,
        p.permite_fracciones,
        p.permite_pedaceria,
        p.permite_remanentes,
        p.se_utiliza_fabricacion,
        p.se_puede_vender,
        p.uso_interno,
        p.activo,
        p.fecha_creacion,
        p.fecha_actualizacion
      ORDER BY
        p.activo DESC,
        p.nombre ASC
    `, [tipo, tipo])

    return res.json({
      success: true,
      data: productos,
    })
  } catch (error) {
    console.error('Error al obtener productos:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al obtener los productos y materiales.',
    })
  }
}

// =====================================================
// OBTENER UN PRODUCTO O MATERIAL
// =====================================================

export const obtenerProducto = async (req, res) => {
  const id = validarId(req.params.id)

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'El producto indicado no es válido.',
    })
  }

  try {
    const [productos] = await pool.query(`
      SELECT
        p.*,
        c.nombre AS categoria,
        tm.nombre AS tipo_material,
        tm.descripcion AS tipo_material_descripcion,
        ui.nombre AS unidad_inventario,
        ui.simbolo AS unidad_inventario_simbolo,
        us.nombre AS unidad_secundaria,
        us.simbolo AS unidad_secundaria_simbolo,
        ud.nombre AS unidad_dimensiones,
        ud.simbolo AS unidad_dimensiones_simbolo,
        up.nombre AS unidad_pedaceria,
        up.simbolo AS unidad_pedaceria_simbolo
      FROM productos p
      LEFT JOIN categorias c
        ON c.id = p.categoria_id
      LEFT JOIN tipos_materiales tm
        ON tm.id = p.tipo_material_id
      LEFT JOIN unidades_medida ui
        ON ui.id = p.unidad_inventario_id
      LEFT JOIN unidades_medida us
        ON us.id = p.unidad_secundaria_id
      LEFT JOIN unidades_medida ud
        ON ud.id = p.unidad_dimensiones_id
      LEFT JOIN unidades_medida up
        ON up.id = p.unidad_pedaceria_id
      WHERE p.id = ?
      LIMIT 1
    `, [id])

    if (productos.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Producto o material no encontrado.',
      })
    }

    const [proveedores] = await pool.query(`
      SELECT
        pp.id,
        pp.proveedor_id,
        COALESCE(pr.empresa, pr.nombre) AS proveedor,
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
        pp.notas
      FROM producto_proveedores pp
      INNER JOIN proveedores pr
        ON pr.id = pp.proveedor_id
      LEFT JOIN unidades_medida um
        ON um.id = pp.unidad_compra_id
      WHERE pp.producto_id = ?
        AND pp.activo = 1
      ORDER BY
        pp.proveedor_principal DESC,
        proveedor ASC
    `, [id])

    const [colores] = await pool.query(`
      SELECT
        id,
        nombre,
        codigo_hex,
        acabado,
        predeterminado,
        activo
      FROM producto_colores
      WHERE producto_id = ?
      ORDER BY predeterminado DESC, activo DESC, nombre ASC
    `, [id])

    const [listas] = await pool.query(`
      SELECT
        id,
        nombre,
        version,
        activo,
        bloqueada,
        fecha_creacion,
        fecha_actualizacion
      FROM listas_materiales
      WHERE producto_id = ?
      ORDER BY activo DESC, id DESC
    `, [id])

    let materiales = []
    const listaActiva = listas.find((lista) => Number(lista.activo) === 1)
    if (listaActiva) {
      const [detalles] = await pool.query(`
        SELECT
          lmd.id,
          lmd.material_id,
          p.codigo,
          p.nombre AS material,
          p.marca,
          lmd.cantidad,
          lmd.unidad_medida,
          lmd.desperdicio_porcentaje,
          lmd.notas
        FROM lista_materiales_detalles AS lmd
        INNER JOIN productos AS p
          ON p.id = lmd.material_id
        WHERE lmd.lista_material_id = ?
        ORDER BY p.nombre ASC
      `, [listaActiva.id])
      materiales = detalles
    }

    let productosVinculados = []
    if (productos[0].tipo === 'Material') {
      const [vinculados] = await pool.query(`
        SELECT DISTINCT
          pf.id,
          pf.codigo,
          pf.nombre,
          pf.modelo,
          pf.area_fabricacion,
          lm.id AS lista_material_id,
          lm.nombre AS lista_materiales,
          lm.version,
          lmd.cantidad,
          lmd.unidad_medida,
          lmd.desperdicio_porcentaje
        FROM lista_materiales_detalles lmd
        INNER JOIN listas_materiales lm
          ON lm.id = lmd.lista_material_id
          AND lm.activo = 1
        INNER JOIN productos pf
          ON pf.id = lm.producto_id
          AND pf.tipo = 'Producto'
        WHERE lmd.material_id = ?
        ORDER BY pf.nombre, lm.version DESC
      `, [id])
      productosVinculados = vinculados
    }

    return res.json({
      success: true,
      data: {
        ...productos[0],
        proveedores,
        colores,
        listas_materiales: listas,
        lista_material_id: listaActiva?.id || null,
        materiales,
        productos_vinculados: productosVinculados,
      },
    })
  } catch (error) {
    console.error('Error al obtener producto:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al obtener el producto o material.',
    })
  }
}

// =====================================================
// CATÁLOGOS
// =====================================================

export const obtenerCategorias = async (req, res) => {
  const tipo = ['Material', 'Producto'].includes(req.query.tipo)
    ? req.query.tipo
    : null

  try {
    const [rows] = await pool.query(`
      SELECT id, nombre, descripcion, tipo_aplicable, area
      FROM categorias
      WHERE activo = 1
        AND (? IS NULL OR tipo_aplicable = ?)
      ORDER BY nombre
    `, [tipo, tipo])

    return res.json({ success: true, data: rows })
  } catch (error) {
    console.error('Error al obtener categorías:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener las categorías.',
    })
  }
}

export const obtenerTiposMateriales = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        tm.*,
        ui.nombre AS unidad_inventario,
        ui.simbolo AS unidad_inventario_simbolo,
        us.nombre AS unidad_secundaria,
        us.simbolo AS unidad_secundaria_simbolo,
        up.nombre AS unidad_pedaceria,
        up.simbolo AS unidad_pedaceria_simbolo
      FROM tipos_materiales tm
      LEFT JOIN unidades_medida ui
        ON ui.id = tm.unidad_inventario_id
      LEFT JOIN unidades_medida us
        ON us.id = tm.unidad_secundaria_id
      LEFT JOIN unidades_medida up
        ON up.id = tm.unidad_pedaceria_id
      WHERE tm.activo = 1
      ORDER BY tm.nombre
    `)

    return res.json({ success: true, data: rows })
  } catch (error) {
    console.error('Error al obtener tipos de materiales:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener los tipos de materiales.',
    })
  }
}

export const obtenerUnidades = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        id,
        clave,
        nombre,
        simbolo,
        magnitud,
        permite_decimales
      FROM unidades_medida
      WHERE activo = 1
      ORDER BY magnitud, nombre
    `)

    return res.json({ success: true, data: rows })
  } catch (error) {
    console.error('Error al obtener unidades:', error)
    return res.status(500).json({
      success: false,
      message: 'Error al obtener las unidades de medida.',
    })
  }
}

export const obtenerProveedoresCatalogo = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        id,
        COALESCE(empresa, nombre) AS nombre,
        empresa,
        CONCAT_WS(' ', nombre, apellido) AS contacto,
        email,
        telefono
      FROM proveedores
      WHERE activo = 1
      ORDER BY COALESCE(empresa, nombre)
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
// CREAR PRODUCTO O MATERIAL
// =====================================================

export const crearProducto = async (req, res) => {
  const producto = normalizarProducto(req.body)
  const proveedores = producto.tipo === 'Material'
    ? normalizarProveedores(req.body.proveedores)
    : []
  const colores = producto.tipo === 'Producto'
    ? normalizarColores(req.body.colores)
    : []
  const materiales = producto.tipo === 'Producto'
    ? normalizarMateriales(req.body.materiales)
    : []
  const errorValidacion =
    validarProducto(producto, proveedores) ||
    validarColores(colores) ||
    validarMateriales(materiales) ||
    (producto.tipo === 'Producto' && materiales.length === 0
      ? 'Agrega al menos un material o insumo al producto fabricado.'
      : null)

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const errorCategoria = await validarCategoria(connection, producto)
    if (errorCategoria) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: errorCategoria,
      })
    }

    const unidad = await obtenerDatosUnidad(
      connection,
      producto.unidad_inventario_id
    )

    if (!unidad) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: 'La unidad de inventario no existe o está inactiva.',
      })
    }

    const codigo = await generarCodigo(connection, producto.tipo)
    const proveedorPrincipal = proveedores.find(
      (item) => item.activo === 1 && item.proveedor_principal === 1
    )

    const [resultado] = await connection.query(`
      INSERT INTO productos (
        proveedor_id,
        categoria_id,
        codigo,
        nombre,
        descripcion,
        tipo,
        area_fabricacion,
        tipo_material_id,
        unidad_medida,
        unidad_inventario_id,
        unidad_secundaria_id,
        formato,
        cantidad_por_presentacion,
        unidad_dimensiones_id,
        largo,
        ancho,
        alto,
        espesor,
        diametro,
        peso,
        capacidad,
        color,
        acabado,
        marca,
        modelo,
        datos_electricos,
        datos_seguridad,
        compatibilidad_maquinaria,
        destino_insumo,
        permite_fracciones,
        permite_pedaceria,
        permite_remanentes,
        unidad_pedaceria_id,
        se_utiliza_fabricacion,
        se_puede_vender,
        uso_interno,
        precio_compra,
        precio_venta,
        stock_minimo,
        stock_maximo,
        activo
      )
      VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `, [
      proveedorPrincipal?.proveedor_id || null,
      producto.categoria_id,
      codigo,
      producto.nombre,
      producto.descripcion,
      producto.tipo,
      producto.tipo === 'Producto'
        ? producto.area_fabricacion
        : null,
      producto.tipo === 'Material'
        ? producto.tipo_material_id
        : null,
      unidad.clave,
      producto.unidad_inventario_id,
      producto.unidad_secundaria_id,
      producto.formato,
      producto.cantidad_por_presentacion,
      producto.unidad_dimensiones_id,
      producto.largo,
      producto.ancho,
      producto.alto,
      producto.espesor,
      producto.diametro,
      producto.peso,
      producto.capacidad,
      producto.color,
      producto.acabado,
      producto.marca,
      producto.modelo,
      producto.datos_electricos,
      producto.datos_seguridad,
      producto.compatibilidad_maquinaria,
      producto.tipo === 'Material'
        ? producto.destino_insumo
        : null,
      producto.permite_fracciones,
      producto.permite_pedaceria,
      producto.permite_remanentes,
      producto.unidad_pedaceria_id,
      producto.se_utiliza_fabricacion,
      producto.se_puede_vender,
      producto.uso_interno,
      producto.precio_compra,
      producto.precio_venta,
      producto.stock_minimo,
      producto.stock_maximo,
      producto.activo,
    ])

    await sincronizarProveedores(
      connection,
      resultado.insertId,
      proveedores
    )

    let listaMaterialId = null
    if (producto.tipo === 'Producto') {
      await sincronizarColores(
        connection,
        resultado.insertId,
        colores
      )
      listaMaterialId = await sincronizarListaMateriales(
        connection,
        resultado.insertId,
        producto.nombre,
        materiales,
        true
      )
    }

    await connection.commit()

    return res.status(201).json({
      success: true,
      message: 'Producto o material creado correctamente.',
      data: {
        id: resultado.insertId,
        codigo,
        lista_material_id: listaMaterialId,
      },
    })
  } catch (error) {
    await connection.rollback()

    if (error.message === 'MATERIALES_INVALIDOS') {
      return res.status(400).json({
        success: false,
        message:
          'Uno o más insumos no existen, están inactivos o no son materiales.',
      })
    }
    console.error('Error al crear producto:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al crear el producto o material.',
    })
  } finally {
    connection.release()
  }
}

// =====================================================
// ACTUALIZAR PRODUCTO O MATERIAL
// Código y clasificación no son modificables.
// =====================================================

export const actualizarProducto = async (req, res) => {
  const id = validarId(req.params.id)
  const producto = normalizarProducto(req.body)
  const proveedores = producto.tipo === 'Material'
    ? normalizarProveedores(req.body.proveedores)
    : []
  const colores = producto.tipo === 'Producto'
    ? normalizarColores(req.body.colores)
    : []
  const materiales = producto.tipo === 'Producto'
    ? normalizarMateriales(req.body.materiales)
    : []
  const errorValidacion =
    validarProducto(producto, proveedores) ||
    validarColores(colores) ||
    validarMateriales(materiales) ||
    (producto.tipo === 'Producto' && materiales.length === 0
      ? 'Agrega al menos un material o insumo al producto fabricado.'
      : null)

  if (!id) {
    return res.status(400).json({
      success: false,
      message: 'El producto indicado no es válido.',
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
    await connection.beginTransaction()

    const [existentes] = await connection.query(`
      SELECT id, codigo, tipo
      FROM productos
      WHERE id = ?
      LIMIT 1
      FOR UPDATE
    `, [id])

    if (existentes.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        success: false,
        message: 'Producto o material no encontrado.',
      })
    }

    if (existentes[0].tipo !== producto.tipo) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message:
          'La clasificación Material/Producto terminado no puede modificarse.',
      })
    }

    const errorCategoria = await validarCategoria(connection, producto)
    if (errorCategoria) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: errorCategoria,
      })
    }

    const unidad = await obtenerDatosUnidad(
      connection,
      producto.unidad_inventario_id
    )

    if (!unidad) {
      await connection.rollback()
      return res.status(400).json({
        success: false,
        message: 'La unidad de inventario no existe o está inactiva.',
      })
    }

    const proveedorPrincipal = proveedores.find(
      (item) => item.activo === 1 && item.proveedor_principal === 1
    )

    await connection.query(`
      UPDATE productos
      SET
        proveedor_id = ?,
        categoria_id = ?,
        nombre = ?,
        descripcion = ?,
        area_fabricacion = ?,
        tipo_material_id = ?,
        unidad_medida = ?,
        unidad_inventario_id = ?,
        unidad_secundaria_id = ?,
        formato = ?,
        cantidad_por_presentacion = ?,
        unidad_dimensiones_id = ?,
        largo = ?,
        ancho = ?,
        alto = ?,
        espesor = ?,
        diametro = ?,
        peso = ?,
        capacidad = ?,
        color = ?,
        acabado = ?,
        marca = ?,
        modelo = ?,
        datos_electricos = ?,
        datos_seguridad = ?,
        compatibilidad_maquinaria = ?,
        destino_insumo = ?,
        permite_fracciones = ?,
        permite_pedaceria = ?,
        permite_remanentes = ?,
        unidad_pedaceria_id = ?,
        se_utiliza_fabricacion = ?,
        se_puede_vender = ?,
        uso_interno = ?,
        precio_compra = ?,
        precio_venta = ?,
        stock_minimo = ?,
        stock_maximo = ?,
        activo = ?
      WHERE id = ?
    `, [
      proveedorPrincipal?.proveedor_id || null,
      producto.categoria_id,
      producto.nombre,
      producto.descripcion,
      producto.tipo === 'Producto'
        ? producto.area_fabricacion
        : null,
      producto.tipo === 'Material'
        ? producto.tipo_material_id
        : null,
      unidad.clave,
      producto.unidad_inventario_id,
      producto.unidad_secundaria_id,
      producto.formato,
      producto.cantidad_por_presentacion,
      producto.unidad_dimensiones_id,
      producto.largo,
      producto.ancho,
      producto.alto,
      producto.espesor,
      producto.diametro,
      producto.peso,
      producto.capacidad,
      producto.color,
      producto.acabado,
      producto.marca,
      producto.modelo,
      producto.datos_electricos,
      producto.datos_seguridad,
      producto.compatibilidad_maquinaria,
      producto.tipo === 'Material'
        ? producto.destino_insumo
        : null,
      producto.permite_fracciones,
      producto.permite_pedaceria,
      producto.permite_remanentes,
      producto.unidad_pedaceria_id,
      producto.se_utiliza_fabricacion,
      producto.se_puede_vender,
      producto.uso_interno,
      producto.precio_compra,
      producto.precio_venta,
      producto.stock_minimo,
      producto.stock_maximo,
      producto.activo,
      id,
    ])

    await sincronizarProveedores(connection, id, proveedores)

    let listaMaterialId = null
    if (producto.tipo === 'Producto') {
      await sincronizarColores(connection, id, colores)
      listaMaterialId = await sincronizarListaMateriales(
        connection,
        id,
        producto.nombre,
        materiales,
        false
      )
    }
    await connection.commit()

    return res.json({
      success: true,
      message: 'Producto o material actualizado correctamente.',
      data: {
        id,
        codigo: existentes[0].codigo,
        lista_material_id: listaMaterialId,
      },
    })
  } catch (error) {
    await connection.rollback()

    if (error.message === 'MATERIALES_INVALIDOS') {
      return res.status(400).json({
        success: false,
        message:
          'Uno o más insumos no existen, están inactivos o no son materiales.',
      })
    }
    console.error('Error al actualizar producto:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al actualizar el producto o material.',
    })
  } finally {
    connection.release()
  }
}

// =====================================================
// ENDPOINTS ESPECIALIZADOS
// Mantienen el endpoint general por compatibilidad.
// =====================================================

export const obtenerMateriales = (req, res) => {
  req.tipoProductoForzado = 'Material'
  return obtenerProductos(req, res)
}

export const obtenerProductosFabricados = (req, res) => {
  req.tipoProductoForzado = 'Producto'
  return obtenerProductos(req, res)
}

export const crearMaterial = (req, res) => {
  req.body = { ...req.body, tipo: 'Material', area_fabricacion: null }
  return crearProducto(req, res)
}

export const crearProductoFabricado = (req, res) => {
  req.body = { ...req.body, tipo: 'Producto', marca: 'SOLO' }
  return crearProducto(req, res)
}

export const actualizarMaterial = (req, res) => {
  req.body = { ...req.body, tipo: 'Material', area_fabricacion: null }
  return actualizarProducto(req, res)
}

export const actualizarProductoFabricado = (req, res) => {
  req.body = { ...req.body, tipo: 'Producto', marca: 'SOLO' }
  return actualizarProducto(req, res)
}

// Baja lógica administrativa. Conserva el ID y todas las referencias históricas.
export const eliminarProducto = async (req, res) => {
  const id = validarId(req.params.id)
  const motivo = limpiarTexto(req.body?.motivo, 500)

  if (!id || !motivo) {
    return res.status(400).json({ success: false, message: 'Debes indicar un motivo para la baja.' })
  }

  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [productos] = await connection.query(`
      SELECT id, codigo, nombre, tipo, eliminado
      FROM productos WHERE id = ? LIMIT 1 FOR UPDATE
    `, [id])

    if (!productos.length) {
      await connection.rollback()
      return res.status(404).json({ success: false, message: 'Producto o material no encontrado.' })
    }
    if (Number(productos[0].eliminado) === 1) {
      await connection.rollback()
      return res.status(409).json({ success: false, message: 'El registro ya fue dado de baja.' })
    }

    const dependencias = []
    const [listas] = await connection.query(`
      SELECT pf.id, pf.codigo, pf.nombre, lm.id AS lista_id
      FROM lista_materiales_detalles lmd
      INNER JOIN listas_materiales lm ON lm.id = lmd.lista_material_id AND lm.activo = 1
      INNER JOIN productos pf ON pf.id = lm.producto_id
      WHERE lmd.material_id = ? AND pf.eliminado = 0
    `, [id])
    listas.forEach((x) => dependencias.push({
      tipo: 'bloqueante', modulo: 'Productos fabricados', registro: `${x.codigo} · ${x.nombre}`,
      razon: 'El material forma parte de una lista de materiales activa.',
      ruta: `/productos/fabricados?editar=${x.id}&seccion=materiales`,
      ruta_texto: `Productos → Productos fabricados → ${x.codigo} → Materiales`,
    }))

    const [inventario] = await connection.query(`
      SELECT COALESCE(SUM(cantidad),0) cantidad, COALESCE(SUM(cantidad_reservada),0) reservada
      FROM inventario WHERE producto_id = ?
    `, [id])
    if (Number(inventario[0].cantidad) !== 0 || Number(inventario[0].reservada) !== 0) {
      dependencias.push({
        tipo: 'bloqueante', modulo: 'Inventario', registro: productos[0].codigo,
        razon: `Conserva ${inventario[0].cantidad} en existencia y ${inventario[0].reservada} reservado.`,
        ruta: `/inventario?producto_id=${id}`,
        ruta_texto: 'Inventario → Existencias → producto → Transferir/Ajustar',
      })
    }

    const [compras] = await connection.query(`
      SELECT DISTINCT oc.id, oc.folio
      FROM orden_compra_detalles ocd
      INNER JOIN ordenes_compra oc ON oc.id = ocd.orden_compra_id
      WHERE ocd.producto_id = ? AND oc.estado = 'Borrador'
    `, [id])
    compras.forEach((x) => dependencias.push({
      tipo: 'bloqueante', modulo: 'Compras', registro: x.folio,
      razon: 'El material está incluido en una orden de compra editable.',
      ruta: `/compras/${x.id}/editar`,
      ruta_texto: `Compras → ${x.folio} → Detalles`,
    }))

    if (dependencias.length) {
      await connection.rollback()
      return res.status(409).json({
        success: false,
        code: 'DEPENDENCIAS_ACTIVAS',
        message: 'No se puede dar de baja todavía. Resuelve primero las dependencias activas indicadas.',
        data: { dependencias },
      })
    }

    await connection.query(`
      UPDATE productos SET activo = 0, eliminado = 1, eliminado_por = ?,
        fecha_eliminacion = CURRENT_TIMESTAMP, motivo_eliminacion = ? WHERE id = ?
    `, [req.user.id, motivo, id])
    await connection.query('UPDATE producto_proveedores SET activo = 0 WHERE producto_id = ?', [id])
    await connection.commit()
    return res.json({ success: true, message: `${productos[0].tipo === 'Material' ? 'Material' : 'Producto'} dado de baja sin eliminar su historial.`, data: { id } })
  } catch (error) {
    await connection.rollback()
    console.error('Error al dar de baja producto:', error)
    return res.status(500).json({ success: false, message: 'No se pudo dar de baja el registro.', error: error.message })
  } finally {
    connection.release()
  }
}
