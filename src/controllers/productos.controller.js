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
  marca: limpiarTexto(body.marca, 100),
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

  if (producto.tipo === 'Material' && !producto.tipo_material_id) {
    return 'El tipo de material es obligatorio.'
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
  const prefijo = tipo === 'Producto' ? 'PT' : 'MAT'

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

// =====================================================
// OBTENER PRODUCTOS Y MATERIALES
// =====================================================

export const obtenerProductos = async (req, res) => {
  try {
    const [productos] = await pool.query(`
      SELECT
        p.id,
        p.codigo,
        p.nombre,
        p.descripcion,
        p.tipo,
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
      GROUP BY
        p.id,
        p.codigo,
        p.nombre,
        p.descripcion,
        p.tipo,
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
    `)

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

    return res.json({
      success: true,
      data: {
        ...productos[0],
        proveedores,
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
  try {
    const [rows] = await pool.query(`
      SELECT id, nombre, descripcion
      FROM categorias
      WHERE activo = 1
      ORDER BY nombre
    `)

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
  const proveedores = normalizarProveedores(req.body.proveedores)
  const errorValidacion = validarProducto(producto, proveedores)

  if (errorValidacion) {
    return res.status(400).json({
      success: false,
      message: errorValidacion,
    })
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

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
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `, [
      proveedorPrincipal?.proveedor_id || null,
      producto.categoria_id,
      codigo,
      producto.nombre,
      producto.descripcion,
      producto.tipo,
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

    await connection.commit()

    return res.status(201).json({
      success: true,
      message: 'Producto o material creado correctamente.',
      data: {
        id: resultado.insertId,
        codigo,
      },
    })
  } catch (error) {
    await connection.rollback()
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
  const proveedores = normalizarProveedores(req.body.proveedores)
  const errorValidacion = validarProducto(producto, proveedores)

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
    await connection.commit()

    return res.json({
      success: true,
      message: 'Producto o material actualizado correctamente.',
      data: {
        id,
        codigo: existentes[0].codigo,
      },
    })
  } catch (error) {
    await connection.rollback()
    console.error('Error al actualizar producto:', error)

    return res.status(500).json({
      success: false,
      message: 'Error al actualizar el producto o material.',
    })
  } finally {
    connection.release()
  }
}
