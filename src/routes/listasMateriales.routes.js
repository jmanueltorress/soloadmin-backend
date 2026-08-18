import express from 'express'

import {
  actualizarListaMateriales,
  crearListaMateriales,
  obtenerCatalogosListas,
  obtenerListaMateriales,
  obtenerListasMateriales,
} from '../controllers/listasMateriales.controller.js'

import { autenticar } from '../middleware/autenticar.js'
import { autorizar } from '../middleware/autorizar.js'

const router = express.Router()

router.use(autenticar)

router.get(
  '/catalogos',
  autorizar('productos.ver'),
  obtenerCatalogosListas
)

router.get(
  '/',
  autorizar('productos.ver'),
  obtenerListasMateriales
)

router.get(
  '/:id',
  autorizar('productos.ver'),
  obtenerListaMateriales
)

router.post(
  '/',
  autorizar('productos.editar'),
  crearListaMateriales
)

router.put(
  '/:id',
  autorizar('productos.editar'),
  actualizarListaMateriales
)

export default router
