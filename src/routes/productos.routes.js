import express from 'express'

import {
  actualizarProducto,
  actualizarMaterial,
  actualizarProductoFabricado,
  crearProducto,
  crearMaterial,
  crearProductoFabricado,
  obtenerCategorias,
  obtenerProducto,
  obtenerProductos,
  obtenerMateriales,
  obtenerProductosFabricados,
  obtenerProveedoresCatalogo,
  obtenerTiposMateriales,
  obtenerUnidades,
  eliminarProducto,
} from '../controllers/productos.controller.js'

import {
  autenticar,
} from '../middleware/autenticar.js'

import {
  autorizar,
} from '../middleware/autorizar.js'
import { soloAdministrador } from '../middleware/soloAdministrador.js'

const router = express.Router()

router.use(autenticar)

router.get(
  '/catalogos/categorias',
  autorizar('productos.ver'),
  obtenerCategorias
)

router.get(
  '/catalogos/tipos-materiales',
  autorizar('productos.ver'),
  obtenerTiposMateriales
)

router.get(
  '/catalogos/unidades',
  autorizar('productos.ver'),
  obtenerUnidades
)

router.get(
  '/catalogos/proveedores',
  autorizar('productos.ver'),
  obtenerProveedoresCatalogo
)

router.get(
  '/',
  autorizar('productos.ver'),
  obtenerProductos
)

router.get(
  '/materiales',
  autorizar('productos.ver'),
  obtenerMateriales
)

router.get(
  '/fabricados',
  autorizar('productos.ver'),
  obtenerProductosFabricados
)

router.post(
  '/materiales',
  autorizar('productos.crear'),
  crearMaterial
)

router.post(
  '/fabricados',
  autorizar('productos.crear'),
  crearProductoFabricado
)

router.put(
  '/materiales/:id',
  autorizar('productos.editar'),
  actualizarMaterial
)

router.put(
  '/fabricados/:id',
  autorizar('productos.editar'),
  actualizarProductoFabricado
)

router.get(
  '/:id',
  autorizar('productos.ver'),
  obtenerProducto
)

router.post(
  '/',
  autorizar('productos.crear'),
  crearProducto
)

router.put(
  '/:id',
  autorizar('productos.editar'),
  actualizarProducto
)

router.delete(
  '/:id',
  soloAdministrador,
  eliminarProducto
)

export default router
