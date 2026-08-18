import express from 'express'

import {
  obtenerInventario,
  obtenerUbicacionesInventario,
  obtenerMovimientosInventario,
  ajustarInventario,
} from '../controllers/inventario.controller.js'

import {
  autenticar,
} from '../middleware/autenticar.js'

import {
  autorizar,
} from '../middleware/autorizar.js'

const router = express.Router()

// Todas las rutas de Inventario requieren autenticación.
router.use(autenticar)

// Catálogo de almacenes y ubicaciones activas.
router.get(
  '/ubicaciones',
  autorizar('inventario.ver'),
  obtenerUbicacionesInventario
)

// Consultar la trazabilidad de entradas, salidas y ajustes.
router.get(
  '/movimientos',
  autorizar('inventario.movimientos.ver'),
  obtenerMovimientosInventario
)

// Incrementar o disminuir existencias manualmente.
router.post(
  '/ajustes',
  autorizar('inventario.ajustar'),
  ajustarInventario
)

// Obtener materiales y productos con sus existencias.
router.get(
  '/',
  autorizar('inventario.ver'),
  obtenerInventario
)

export default router
