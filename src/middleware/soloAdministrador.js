import pool from '../config/database.js'

export const soloAdministrador = async (req, res, next) => {
  try {
    const [roles] = await pool.query(`
      SELECT 1
      FROM usuario_roles ur
      INNER JOIN roles r ON r.id = ur.rol_id
      WHERE ur.usuario_id = ?
        AND r.nombre = 'Administrador'
        AND r.activo = 1
      LIMIT 1
    `, [req.user.id])

    if (roles.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Sólo un administrador puede dar de baja o restaurar registros.',
      })
    }

    next()
  } catch (error) {
    console.error('Error al validar rol Administrador:', error)
    return res.status(500).json({
      success: false,
      message: 'No se pudo validar el permiso administrativo.',
    })
  }
}
