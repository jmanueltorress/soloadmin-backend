import express from 'express'
import cors from 'cors'
import comprasRoutes from './routes/compras.routes.js'
import almacenesRoutes from './routes/almacenes.routes.js'
import inventarioRoutes from './routes/inventario.routes.js'
import distribuidoresRoutes from './routes/distribuidores.routes.js'
import productosRoutes from './routes/productos.routes.js'
import authRoutes from './routes/auth.routes.js'
import listasMaterialesRoutes from './routes/listasMateriales.routes.js'
import rendersRoutes from './routes/renders.routes.js'
import proveedoresRoutes from './routes/proveedores.routes.js'
const app = express()

app.use(cors())
app.use(express.json())
app.use('/uploads', express.static('uploads'))

// ============================================
// API
// ============================================

app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'API SYSOLO funcionando',
  })
})
// ============================================
// AUTENTICACIÓN
// ============================================

app.use('/api/auth', authRoutes)
// ============================================
// COMPRAS
// ============================================

app.use('/api/compras', comprasRoutes)

// ============================================
// ALMACENES
// ============================================

app.use('/api/almacenes', almacenesRoutes)

// ============================================
// INVENTARIO
// ============================================

app.use('/api/inventario', inventarioRoutes)

// ============================================
// DISTRIBUIDORES
// ============================================

app.use('/api/distribuidores', distribuidoresRoutes)

// ============================================
// PRODUCTOS Y MATERIALES
// ============================================

app.use('/api/productos', productosRoutes)

// ============================================
// PROVEEDORES
// ============================================

app.use('/api/proveedores', proveedoresRoutes)

// ============================================
// LISTAS DE MATERIALES
// ============================================

app.use('/api/listas-materiales', listasMaterialesRoutes)

// ============================================
// RENDERS PORTAL
// ============================================

app.use('/api/renders', rendersRoutes)

// ============================================
// ERRORES DE CARGA DE ARCHIVOS
// ============================================

app.use((error, req, res, next) => {
  if (error?.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message:
        error.code === 'LIMIT_FILE_SIZE'
          ? 'Cada fotografía debe pesar máximo 10 MB.'
          : 'No se pudieron cargar las fotografías.',
    })
  }

  if (
    error?.message ===
    'Solo se permiten fotografías JPG o PNG.'
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    })
  }

  return next(error)
})

export default app
