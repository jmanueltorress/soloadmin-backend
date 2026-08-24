import express from 'express'

import {
  actualizarProveedor,
  cambiarEstadoProveedor,
  crearProveedor,
  obtenerProveedor,
  obtenerProveedores,
} from '../controllers/proveedores.controller.js'

import { autenticar } from '../middleware/autenticar.js'
import { autorizar } from '../middleware/autorizar.js'

const router = express.Router()

router.use(autenticar)

router.get(
  '/',
  autorizar('proveedores.ver'),
  obtenerProveedores
)

router.get(
  '/:id',
  autorizar('proveedores.ver'),
  obtenerProveedor
)

router.post(
  '/',
  autorizar('proveedores.crear'),
  crearProveedor
)

router.put(
  '/:id',
  autorizar('proveedores.editar'),
  actualizarProveedor
)

router.patch(
  '/:id/estado',
  autorizar('proveedores.estado'),
  cambiarEstadoProveedor
)

export default router
