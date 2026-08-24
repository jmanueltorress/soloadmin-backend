import express from 'express'
import multer from 'multer'

import {
  actualizarConfiguracionAdminRenders,
  configurarEnlaceRender,
  consultarGeneracionRender,
  crearModeloRender,
  obtenerCatalogoProductosRender,
  obtenerConfiguracionRenders,
  obtenerConfiguracionAdminRenders,
  obtenerOrdenesFabricacionRender,
  obtenerModeloRender,
  obtenerModelosRender,
  obtenerVistaPublicaRender,
  descargarModeloPublico,
  probarConexionFal,
} from '../controllers/renders.controller.js'

import { autenticar } from '../middleware/autenticar.js'
import { autorizar } from '../middleware/autorizar.js'

const router = express.Router()

const soloAdministrador = async (req,res,next) => {
  try {
    const pool = (await import('../config/database.js')).default
    const [roles] = await pool.query(`SELECT 1 FROM usuario_roles ur INNER JOIN roles r ON r.id=ur.rol_id WHERE ur.usuario_id=? AND r.nombre='Administrador' AND r.activo=1 LIMIT 1`,[req.user.id])
    if(!roles.length)return res.status(403).json({success:false,message:'Esta configuración es exclusiva del Administrador.'})
    next()
  } catch (error) {
    next(error)
  }
}

const cargarReferencias = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 4,
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (req, file, callback) => {
    const permitido = [
      'image/jpeg',
      'image/png',
    ].includes(file.mimetype)

    if (!permitido) {
      return callback(
        new Error('Solo se permiten fotografías JPG o PNG.')
      )
    }

    return callback(null, true)
  },
})

router.get('/publico/:token', obtenerVistaPublicaRender)
router.get('/publico/:token/descargar', descargarModeloPublico)

router.use(autenticar)

router.get(
  '/configuracion',
  autorizar('renders.ver'),
  obtenerConfiguracionRenders
)

router.get('/configuracion/admin',soloAdministrador,obtenerConfiguracionAdminRenders)
router.put('/configuracion/admin',soloAdministrador,actualizarConfiguracionAdminRenders)
router.post('/configuracion/admin/probar-fal',soloAdministrador,probarConexionFal)

router.get(
  '/catalogos/productos',
  autorizar('renders.ver'),
  obtenerCatalogoProductosRender
)

router.get(
  '/catalogos/ordenes-fabricacion',
  autorizar('renders.ver'),
  obtenerOrdenesFabricacionRender
)

router.get(
  '/modelos',
  autorizar('renders.ver'),
  obtenerModelosRender
)

router.get(
  '/modelos/:id',
  autorizar('renders.ver'),
  obtenerModeloRender
)

router.post(
  '/modelos',
  autorizar('renders.modelos.gestionar'),
  autorizar('renders.generar'),
  cargarReferencias.array('referencias', 4),
  crearModeloRender
)

router.get(
  '/modelos/:id/generacion',
  autorizar('renders.ver'),
  consultarGeneracionRender
)

router.put(
  '/modelos/:id/compartir',
  autorizar('renders.modelos.gestionar'),
  configurarEnlaceRender
)

export default router
