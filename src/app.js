import express from 'express'
import cors from 'cors'
import comprasRoutes from './routes/compras.routes.js'
import almacenesRoutes from './routes/almacenes.routes.js'
import inventarioRoutes from './routes/inventario.routes.js'
import distribuidoresRoutes from './routes/distribuidores.routes.js'
import productosRoutes from './routes/productos.routes.js'
import authRoutes from './routes/auth.routes.js'
import listasMaterialesRoutes from './routes/listasMateriales.routes.js'
const app = express()

app.use(cors())
app.use(express.json())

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
// LISTAS DE MATERIALES
// ============================================

app.use('/api/listas-materiales', listasMaterialesRoutes)

export default app
