import express from 'express'

import {
  actualizarDistribuidor,
  crearDistribuidor,
  eliminarDistribuidor,
  obtenerDistribuidor,
  obtenerDistribuidores,
} from '../controllers/distribuidores.controller.js'

import {
  autenticar,
} from '../middleware/autenticar.js'

import {
  autorizar,
} from '../middleware/autorizar.js'

const router = express.Router()

router.use(autenticar)

router.get(
  '/',
  autorizar('distribuidores.ver'),
  obtenerDistribuidores
)

router.get(
  '/:id',
  autorizar('distribuidores.ver'),
  obtenerDistribuidor
)

router.post(
  '/',
  autorizar('distribuidores.crear'),
  crearDistribuidor
)

router.put(
  '/:id',
  autorizar('distribuidores.editar'),
  actualizarDistribuidor
)

router.delete(
  '/:id',
  autorizar('distribuidores.eliminar'),
  eliminarDistribuidor
)

export default router
