import express from 'express'

import {
  actualizarProducto,
  crearProducto,
  obtenerCategorias,
  obtenerProducto,
  obtenerProductos,
  obtenerProveedoresCatalogo,
  obtenerTiposMateriales,
  obtenerUnidades,
} from '../controllers/productos.controller.js'

import {
  autenticar,
} from '../middleware/autenticar.js'

import {
  autorizar,
} from '../middleware/autorizar.js'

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

export default router
