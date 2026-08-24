import express from 'express'

import {
  obtenerAlmacenes,
  obtenerAlmacen,
  crearAlmacen,
  actualizarAlmacen,
  eliminarAlmacen,
  obtenerUbicaciones,
  crearUbicacion,
  actualizarUbicacion,
  eliminarUbicacion,
  obtenerDistribuidoresAlmacen,
} from '../controllers/almacenes.controller.js'

import { autenticar } from '../middleware/autenticar.js'
import { autorizar } from '../middleware/autorizar.js'
import { soloAdministrador } from '../middleware/soloAdministrador.js'

const router = express.Router()

router.use(autenticar)

// ============================================
// ALMACENES
// ============================================

// Obtener todos los almacenes
router.get(
  '/',
  autorizar('almacenes.ver'),
  obtenerAlmacenes
)

// Crear almacén
router.post(
  '/',
  autorizar('almacenes.crear'),
  crearAlmacen
)

router.get(
  '/catalogos/distribuidores',
  autorizar('almacenes.ver'),
  obtenerDistribuidoresAlmacen
)

// ============================================
// UBICACIONES DE UN ALMACÉN
// ============================================

// Obtener ubicaciones de un almacén
// GET /api/almacenes/:id/ubicaciones
router.get(
  '/:id/ubicaciones',
  autorizar('ubicaciones.ver'),
  obtenerUbicaciones
)

// Crear ubicación dentro de un almacén
// POST /api/almacenes/:id/ubicaciones
router.post(
  '/:id/ubicaciones',
  autorizar('ubicaciones.crear'),
  crearUbicacion
)

// ============================================
// UBICACIONES INDIVIDUALES
// ============================================

// Actualizar ubicación
// PUT /api/almacenes/ubicaciones/:id
router.put(
  '/ubicaciones/:id',
  autorizar('ubicaciones.editar'),
  actualizarUbicacion
)

// Eliminar ubicación
// DELETE /api/almacenes/ubicaciones/:id
router.delete(
  '/ubicaciones/:id',
  soloAdministrador,
  eliminarUbicacion
)

// ============================================
// ALMACÉN INDIVIDUAL
// ============================================

// Obtener un almacén
// GET /api/almacenes/:id
router.get(
  '/:id',
  autorizar('almacenes.ver'),
  obtenerAlmacen
)

// Actualizar almacén
// PUT /api/almacenes/:id
router.put(
  '/:id',
  autorizar('almacenes.editar'),
  actualizarAlmacen
)

// Eliminar almacén
// DELETE /api/almacenes/:id
router.delete(
  '/:id',
  soloAdministrador,
  eliminarAlmacen
)

export default router
