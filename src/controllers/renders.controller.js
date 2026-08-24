import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fal } from '@fal-ai/client'
import pool from '../config/database.js'

const ENDPOINT_ESTANDAR = 'fal-ai/hunyuan3d/v2/multi-view'
const ENDPOINT_TEXTO = 'fal-ai/hunyuan3d-v3/text-to-3d'
const ENDPOINT_IMAGEN = 'fal-ai/hunyuan3d-v3/image-to-3d'
const uploadsRoot = path.resolve(process.cwd(), 'uploads')
const idValido = (v) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null
const texto = (v, n) => String(v ?? '').trim().slice(0, n || Infinity) || null
const limite = (v, base) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : base
const limiteGlobal = () => limite(process.env.RENDERS_DAILY_LIMIT, 10)
const limiteUsuario = () => limite(process.env.RENDERS_DAILY_USER_LIMIT, 3)
const limiteEspecificacionesGlobal = () => limite(
  process.env.RENDERS_SPECS_DAILY_LIMIT || process.env.RENDERS_TEXT_DAILY_LIMIT,
  2
)
const limiteEspecificacionesUsuario = () => limite(
  process.env.RENDERS_SPECS_DAILY_USER_LIMIT || process.env.RENDERS_TEXT_DAILY_USER_LIMIT,
  1
)
const fechaLocal = () => {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const valor = (tipo) => partes.find((parte) => parte.type === tipo)?.value
  return `${valor('year')}-${valor('month')}-${valor('day')}`
}
const urlLocal = (req, ruta) => ruta ? `${req.protocol}://${req.get('host')}${ruta}` : null

const cifradoKey = () => {
  const secreto = process.env.RENDERS_ENCRYPTION_KEY || process.env.JWT_SECRET
  return secreto ? crypto.createHash('sha256').update(String(secreto)).digest() : null
}
const cifrar = (valor) => {
  const key = cifradoKey()
  if (!key) throw Object.assign(new Error('Configura RENDERS_ENCRYPTION_KEY en el .env del backend.'), { status: 503 })
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const contenido = Buffer.concat([cipher.update(valor, 'utf8'), cipher.final()])
  return { api_key_cifrada: contenido.toString('base64'), api_key_iv: iv.toString('base64'), api_key_tag: cipher.getAuthTag().toString('base64') }
}
const descifrar = (c) => {
  if (!c?.api_key_cifrada) return null
  const key = cifradoKey()
  if (!key) throw Object.assign(new Error('No se puede descifrar la API key. Configura RENDERS_ENCRYPTION_KEY.'), { status: 503 })
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(c.api_key_iv, 'base64'))
  d.setAuthTag(Buffer.from(c.api_key_tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(c.api_key_cifrada, 'base64')), d.final()]).toString('utf8')
}
const obtenerAjustes = async (db) => {
  const [rows] = await db.query(`SELECT * FROM render_portal_configuracion WHERE id=1 LIMIT 1`)
  return rows[0] || null
}
const credencialFal = async (db) => descifrar(await obtenerAjustes(db)) || process.env.FAL_KEY || null
const numeroAjuste = (ajustes, campo, respaldo) => {
  const valor = Number(ajustes?.[campo])
  return Number.isInteger(valor) && valor > 0 ? valor : respaldo
}

const materiales = async (db, productoId) => {
  if (!productoId) return []
  const [rows] = await db.query(`
    SELECT p.id, p.codigo, p.nombre, d.cantidad, d.unidad_medida,
           d.desperdicio_porcentaje, d.notas
    FROM listas_materiales l
    INNER JOIN lista_materiales_detalles d ON d.lista_material_id = l.id
    INNER JOIN productos p ON p.id = d.material_id
    WHERE l.id = (
      SELECT id FROM listas_materiales
      WHERE producto_id = ? AND activo = 1 ORDER BY id DESC LIMIT 1
    ) ORDER BY p.nombre
  `, [productoId])
  return rows
}

const modeloBase = async (db, id) => {
  const [rows] = await db.query(`
    SELECT m.*,
      COALESCE(p.codigo, ofa.folio) AS producto_codigo,
      COALESCE(p.nombre, ofa.nombre_personalizado) AS producto,
      COALESCE(p.descripcion, ofa.descripcion_personalizada) AS producto_descripcion,
      p.modelo AS producto_modelo,
      COALESCE(p.largo, ofa.largo) AS largo,
      COALESCE(p.ancho, ofa.ancho) AS ancho,
      COALESCE(p.alto, ofa.alto) AS alto,
      p.espesor,
      COALESCE(u.nombre, ofa.unidad_dimensiones) AS unidad_dimensiones,
      COALESCE(u.simbolo, ofa.unidad_dimensiones) AS unidad_dimensiones_simbolo,
      CONCAT_WS(' ', c.nombre, c.apellido) AS creado_por_nombre,
      CONCAT_WS(' ', a.nombre, a.apellido) AS aprobado_por_nombre,
      ofa.folio AS orden_fabricacion_folio,
      ofa.estado AS orden_fabricacion_estado,
      ofa.cantidad_planeada AS orden_fabricacion_cantidad,
      ofa.origen AS orden_fabricacion_origen,
      ofa.materiales_descripcion
    FROM render_modelos_estandar m
    LEFT JOIN productos p ON p.id = m.producto_id
    LEFT JOIN unidades_medida u ON u.id = p.unidad_dimensiones_id
    INNER JOIN usuarios c ON c.id = m.creado_por
    LEFT JOIN usuarios a ON a.id = m.aprobado_por
    LEFT JOIN ordenes_fabricacion ofa ON ofa.id = m.orden_fabricacion_id
    WHERE m.id = ? LIMIT 1
  `, [id])
  return rows[0] || null
}

const completar = async (req, db, m) => ({
  ...m,
  archivo_glb_url: urlLocal(req, m.archivo_glb),
  miniatura_url: urlLocal(req, m.miniatura),
  enlace_publico_url: m.enlace_publico_activo && m.enlace_publico_token
    ? `${String(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')}/renders/preview/${m.enlace_publico_token}` : null,
  generacion_bloqueada: Boolean(m.archivo_glb) || ['Generando', 'Disponible', 'PendienteRevision', 'Aprobado'].includes(m.estado),
  materiales: await materiales(db, m.producto_id),
})

const mapaArchivos = (req) => {
  let vistas = []
  try { vistas = JSON.parse(req.body.vistas || '[]') } catch { return null }
  const archivos = Array.isArray(req.files) ? req.files : []
  if (archivos.length !== vistas.length) return null
  const mapa = new Map()
  archivos.forEach((archivo, i) => mapa.set(vistas[i], archivo))
  return mapa
}
const dataUri = (a) => `data:${a.mimetype};base64,${a.buffer.toString('base64')}`

const reservarCredito = async (db, usuarioId, tipo, ajustes) => {
  const fecha = fechaLocal()
  const maximoGlobal = tipo === 'Especificaciones' ? numeroAjuste(ajustes,'limite_especificaciones_global',limiteEspecificacionesGlobal()) : numeroAjuste(ajustes,'limite_estandar_global',limiteGlobal())
  const maximoUsuario = tipo === 'Especificaciones' ? numeroAjuste(ajustes,'limite_especificaciones_usuario',limiteEspecificacionesUsuario()) : numeroAjuste(ajustes,'limite_estandar_usuario',limiteUsuario())
  const [lock] = await db.query(`SELECT GET_LOCK('renders_creditos_dia', 5) AS ok`)
  if (!lock[0]?.ok) throw Object.assign(new Error('No se pudo reservar la generación.'), { status: 409 })
  try {
    const [total] = await db.query(`SELECT COALESCE(SUM(solicitudes),0) total FROM render_consumo_diario WHERE fecha=? AND tipo=?`, [fecha,tipo])
    const [propio] = await db.query(`SELECT solicitudes FROM render_consumo_diario WHERE fecha=? AND usuario_id=? AND tipo=?`, [fecha,usuarioId,tipo])
    if (Number(total[0].total) >= maximoGlobal) throw Object.assign(new Error(`Se alcanzó el límite general de ${maximoGlobal} generaciones de ${tipo.toLowerCase()} de hoy.`), { status: 429 })
    if (Number(propio[0]?.solicitudes || 0) >= maximoUsuario) throw Object.assign(new Error(`Alcanzaste tu límite de ${maximoUsuario} generaciones de ${tipo.toLowerCase()} de hoy.`), { status: 429 })
    await db.query(`INSERT INTO render_consumo_diario(fecha,usuario_id,tipo,solicitudes) VALUES(?,?,?,1) ON DUPLICATE KEY UPDATE solicitudes=solicitudes+1`, [fecha,usuarioId,tipo])
    return fecha
  } finally { await db.query(`SELECT RELEASE_LOCK('renders_creditos_dia')`) }
}

const iniciar = async (db, m, usuarioId, refs) => {
  const ajustes = await obtenerAjustes(db)
  if (ajustes && !ajustes.generacion_activa) throw Object.assign(new Error('La generación de renders está desactivada por el administrador.'), { status: 503 })
  const apiKey = await credencialFal(db)
  if (!apiKey) throw Object.assign(new Error('Configura la API key de fal.ai desde Renders > Configuración.'), { status: 503 })
  const frontal = refs?.get('Frontal'), posterior = refs?.get('Posterior'), izquierda = refs?.get('LateralIzquierda'), derecha = refs?.get('LateralDerecha')
  const esEstandar = !m.orden_fabricacion_id
  if (esEstandar && (!frontal || !posterior || !izquierda)) throw Object.assign(new Error('Agrega las vistas frontal, posterior y lateral izquierda.'), { status: 400 })
  const usaImagenes = !esEstandar && Boolean(frontal)
  const tipoConsumo = esEstandar ? 'Estandar' : 'Especificaciones'
  const endpoint = esEstandar ? ENDPOINT_ESTANDAR : (usaImagenes ? ENDPOINT_IMAGEN : ENDPOINT_TEXTO)
  const fecha = await reservarCredito(db, usuarioId, tipoConsumo, ajustes)
  fal.config({ credentials: apiKey })
  try {
    const input = esEstandar ? {
      front_image_url:dataUri(frontal),back_image_url:dataUri(posterior),left_image_url:dataUri(izquierda),textured_mesh:true,octree_resolution:256,num_inference_steps:50,guidance_scale:7.5,
    } : usaImagenes ? {
      input_image_url:dataUri(frontal),...(posterior?{back_image_url:dataUri(posterior)}:{}),...(izquierda?{left_image_url:dataUri(izquierda)}:{}),...(derecha?{right_image_url:dataUri(derecha)}:{}),generate_type:'Normal',face_count:500000,
    } : { prompt:String(m.instrucciones_ia||'').slice(0,1024),generate_type:'Normal',face_count:500000 }
    const tarea = await fal.queue.submit(endpoint,{input})
    const modo = esEstandar?'EstandarFotos':(usaImagenes?'EspecificacionesImagenes':'EspecificacionesTexto')
    await db.query(`UPDATE render_modelos_estandar SET estado='Generando',modo_generacion=?,proveedor_ia='fal.ai Hunyuan3D',endpoint_ia=?,tarea_ia_id=?,progreso_ia=5,error_ia=NULL WHERE id=? AND archivo_glb IS NULL`,[modo,endpoint,tarea.request_id,m.id])
    return tarea.request_id
  } catch (error) {
    await db.query(`UPDATE render_consumo_diario SET solicitudes=GREATEST(solicitudes-1,0) WHERE fecha=? AND usuario_id=? AND tipo=?`,[fecha,usuarioId,tipoConsumo])
    throw error
  }
}

const sincronizar = async (db, m) => {
  const apiKey = await credencialFal(db)
  if (!apiKey) throw new Error('La API key de fal.ai no está configurada.')
  fal.config({ credentials: apiKey })
  const endpoint=m.endpoint_ia||ENDPOINT_ESTANDAR
  const estado = await fal.queue.status(endpoint,{requestId:m.tarea_ia_id,logs:false})
  if (estado.status === 'IN_QUEUE') return db.query(`UPDATE render_modelos_estandar SET progreso_ia=10 WHERE id=?`, [m.id])
  if (estado.status === 'IN_PROGRESS') return db.query(`UPDATE render_modelos_estandar SET progreso_ia=55 WHERE id=?`, [m.id])
  if (estado.status !== 'COMPLETED') return
  const resultado = await fal.queue.result(endpoint,{requestId:m.tarea_ia_id})
  const remoto = resultado?.data?.model_mesh?.url||resultado?.data?.model_glb?.url||resultado?.data?.model_urls?.glb?.url
  const miniaturaRemota=resultado?.data?.thumbnail?.url
  if (!remoto) throw new Error('Hunyuan3D terminó sin entregar el GLB.')
  const relativa = `/uploads/renders/modelos/${m.id}/generados/modelo.glb`
  const fisica = path.join(uploadsRoot, 'renders', 'modelos', String(m.id), 'generados', 'modelo.glb')
  const respuesta = await fetch(remoto)
  if (!respuesta.ok) throw new Error('No se pudo descargar el GLB generado.')
  await fs.mkdir(path.dirname(fisica), { recursive: true })
  await fs.writeFile(fisica, Buffer.from(await respuesta.arrayBuffer()))
  let miniatura=null
  if(miniaturaRemota){const mr=await fetch(miniaturaRemota);if(mr.ok){miniatura=`/uploads/renders/modelos/${m.id}/generados/miniatura.png`;await fs.writeFile(path.join(path.dirname(fisica),'miniatura.png'),Buffer.from(await mr.arrayBuffer()))}}
  await db.query(`UPDATE render_modelos_estandar SET estado='Disponible',progreso_ia=100,archivo_glb=?,miniatura=?,error_ia=NULL WHERE id=?`,[relativa,miniatura,m.id])
}

export const obtenerConfiguracionRenders = async (req, res) => {
  const fecha = fechaLocal()
  const ajustes = await obtenerAjustes(pool)
  const [usos] = await pool.query(`SELECT tipo,SUM(solicitudes) usadas FROM render_consumo_diario WHERE fecha=? GROUP BY tipo`,[fecha])
  const [propios] = await pool.query(`SELECT tipo,solicitudes usadas FROM render_consumo_diario WHERE fecha=? AND usuario_id=?`,[fecha,req.user.id])
  const usado=t=>Number(usos.find(x=>x.tipo===t)?.usadas||0),propio=t=>Number(propios.find(x=>x.tipo===t)?.usadas||0)
  res.json({success:true,data:{proveedor_ia:'fal.ai · Hunyuan3D',ia_configurada:Boolean(ajustes?.api_key_cifrada||process.env.FAL_KEY),generacion_activa:ajustes?.generacion_activa!==0,enlaces_publicos_activos:ajustes?.enlaces_publicos_activos!==0,descarga_glb_activa:ajustes?.descarga_glb_activa!==0,ficha_pdf_activa:ajustes?.ficha_pdf_activa!==0,limites:{estandar:{diario_global:numeroAjuste(ajustes,'limite_estandar_global',limiteGlobal()),usado_global:usado('Estandar'),diario_usuario:numeroAjuste(ajustes,'limite_estandar_usuario',limiteUsuario()),usado_usuario:propio('Estandar')},especificaciones:{diario_global:numeroAjuste(ajustes,'limite_especificaciones_global',limiteEspecificacionesGlobal()),usado_global:usado('Especificaciones'),diario_usuario:numeroAjuste(ajustes,'limite_especificaciones_usuario',limiteEspecificacionesUsuario()),usado_usuario:propio('Especificaciones')}}}})
}

export const obtenerConfiguracionAdminRenders = async (req, res) => {
  const a = await obtenerAjustes(pool)
  res.json({success:true,data:{generacion_activa:a?.generacion_activa!==0,api_key_configurada:Boolean(a?.api_key_cifrada||process.env.FAL_KEY),api_key_origen:a?.api_key_cifrada?'Portal':(process.env.FAL_KEY?'Entorno':null),api_key_mascara:a?.api_key_cifrada?'••••••••••••':(process.env.FAL_KEY?'Configurada en .env':''),limite_estandar_global:numeroAjuste(a,'limite_estandar_global',limiteGlobal()),limite_estandar_usuario:numeroAjuste(a,'limite_estandar_usuario',limiteUsuario()),limite_especificaciones_global:numeroAjuste(a,'limite_especificaciones_global',limiteEspecificacionesGlobal()),limite_especificaciones_usuario:numeroAjuste(a,'limite_especificaciones_usuario',limiteEspecificacionesUsuario()),prompt_base:a?.prompt_base||'',enlaces_publicos_activos:a?.enlaces_publicos_activos!==0,descarga_glb_activa:a?.descarga_glb_activa!==0,ficha_pdf_activa:a?.ficha_pdf_activa!==0,fecha_actualizacion:a?.fecha_actualizacion||null}})
}

export const actualizarConfiguracionAdminRenders = async (req, res) => {
  const valores={generacion_activa:req.body.generacion_activa===false?0:1,limite_estandar_global:Math.min(1000,Math.max(1,Number(req.body.limite_estandar_global)||10)),limite_estandar_usuario:Math.min(1000,Math.max(1,Number(req.body.limite_estandar_usuario)||3)),limite_especificaciones_global:Math.min(1000,Math.max(1,Number(req.body.limite_especificaciones_global)||2)),limite_especificaciones_usuario:Math.min(1000,Math.max(1,Number(req.body.limite_especificaciones_usuario)||1)),prompt_base:texto(req.body.prompt_base,2000),enlaces_publicos_activos:req.body.enlaces_publicos_activos===false?0:1,descarga_glb_activa:req.body.descarga_glb_activa===false?0:1,ficha_pdf_activa:req.body.ficha_pdf_activa===false?0:1}
  if(valores.limite_estandar_usuario>valores.limite_estandar_global||valores.limite_especificaciones_usuario>valores.limite_especificaciones_global)return res.status(400).json({success:false,message:'El límite por usuario no puede superar el límite global.'})
  const apiKey=texto(req.body.api_key,500),eliminar=req.body.eliminar_api_key===true
  let secreto=apiKey?cifrar(apiKey):{}
  if(eliminar)secreto={api_key_cifrada:null,api_key_iv:null,api_key_tag:null}
  const combinado={...(await obtenerAjustes(pool)),...valores,...secreto}
  await pool.query(`INSERT INTO render_portal_configuracion(id,generacion_activa,api_key_cifrada,api_key_iv,api_key_tag,limite_estandar_global,limite_estandar_usuario,limite_especificaciones_global,limite_especificaciones_usuario,prompt_base,enlaces_publicos_activos,descarga_glb_activa,ficha_pdf_activa,actualizado_por) VALUES(1,?,?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE generacion_activa=VALUES(generacion_activa),api_key_cifrada=VALUES(api_key_cifrada),api_key_iv=VALUES(api_key_iv),api_key_tag=VALUES(api_key_tag),limite_estandar_global=VALUES(limite_estandar_global),limite_estandar_usuario=VALUES(limite_estandar_usuario),limite_especificaciones_global=VALUES(limite_especificaciones_global),limite_especificaciones_usuario=VALUES(limite_especificaciones_usuario),prompt_base=VALUES(prompt_base),enlaces_publicos_activos=VALUES(enlaces_publicos_activos),descarga_glb_activa=VALUES(descarga_glb_activa),ficha_pdf_activa=VALUES(ficha_pdf_activa),actualizado_por=VALUES(actualizado_por)`,[combinado.generacion_activa,combinado.api_key_cifrada||null,combinado.api_key_iv||null,combinado.api_key_tag||null,combinado.limite_estandar_global,combinado.limite_estandar_usuario,combinado.limite_especificaciones_global,combinado.limite_especificaciones_usuario,combinado.prompt_base,combinado.enlaces_publicos_activos,combinado.descarga_glb_activa,combinado.ficha_pdf_activa,req.user.id])
  await pool.query(`INSERT INTO render_configuracion_auditoria(usuario_id,accion,detalle) VALUES(?,?,?)`,[req.user.id,eliminar?'Eliminar API key':(apiKey?'Actualizar configuración y API key':'Actualizar configuración'),JSON.stringify({...valores,api_key:apiKey?'reemplazada':undefined})])
  res.json({success:true,message:'Configuración de Renders actualizada correctamente.'})
}

export const probarConexionFal = async (req,res) => {
  const apiKey=texto(req.body.api_key,500)||await credencialFal(pool)
  if(!apiKey)return res.status(400).json({success:false,message:'Agrega una API key para probarla.'})
  const partes=apiKey.split(':')
  if(partes.length!==2||partes[0].trim().length<8||partes[1].trim().length<16||/\s/.test(apiKey)){
    return res.status(400).json({
      success:false,
      code:'FAL_KEY_FORMATO_INVALIDO',
      message:'La API key no tiene el formato esperado de fal.ai (KEY_ID:KEY_SECRET).',
      data:{estado:'invalida',verificada:false,consume_creditos:false},
    })
  }

  const controlador=new AbortController()
  const temporizador=setTimeout(()=>controlador.abort(),10000)
  try{
    // Consultar el estado de un identificador inexistente no envía prompts,
    // no crea tareas y no consume créditos. Un 404 es deliberadamente
    // inconcluyente: nunca debe interpretarse como credencial aceptada.
    const respuesta=await fetch(
      `https://queue.fal.run/${ENDPOINT_TEXTO}/requests/soloadmin-connection-test/status`,
      {headers:{Authorization:`Key ${apiKey}`},signal:controlador.signal}
    )
    const cuerpo=await respuesta.text().catch(()=>'')

    if([401,403].includes(respuesta.status)){
      return res.status(400).json({
        success:false,
        code:'FAL_KEY_RECHAZADA',
        message:'fal.ai rechazó la API key. Revisa el identificador y el secreto.',
        data:{estado:'invalida',verificada:false,consume_creditos:false},
      })
    }

    if(respuesta.status===402||/insufficient|credit|balance|payment/i.test(cuerpo)){
      return res.json({
        success:true,
        message:'Credencial reconocida por fal.ai, pero la cuenta no tiene créditos disponibles.',
        data:{estado:'valida_sin_creditos',verificada:true,consume_creditos:false},
      })
    }

    if(respuesta.ok){
      return res.json({
        success:true,
        message:'Conexión autenticada con fal.ai. La prueba no consumió créditos.',
        data:{estado:'verificada',verificada:true,consume_creditos:false},
      })
    }

    return res.json({
      success:true,
      message:'La clave tiene un formato válido, pero fal.ai no ofrece una confirmación concluyente sin generar contenido. Se verificará en la primera generación.',
      data:{estado:'no_concluyente',verificada:false,consume_creditos:false,http_status:respuesta.status},
    })
  }catch(error){
    return res.status(503).json({
      success:false,
      code:'FAL_NO_DISPONIBLE',
      message:error.name==='AbortError'?'fal.ai tardó demasiado en responder. La clave no fue verificada.':'No se pudo contactar a fal.ai. La clave no fue verificada.',
      data:{estado:'sin_conexion',verificada:false,consume_creditos:false},
    })
  }finally{clearTimeout(temporizador)}
}

export const obtenerCatalogoProductosRender = async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT p.id,p.codigo,p.nombre,p.modelo,p.largo,p.ancho,p.alto,p.espesor,u.nombre unidad_dimensiones,u.simbolo unidad_dimensiones_simbolo FROM productos p LEFT JOIN unidades_medida u ON u.id=p.unidad_dimensiones_id WHERE p.tipo='Producto' AND p.activo=1 ORDER BY p.nombre`)
    res.json({ success: true, data: await Promise.all(rows.map(async p => ({ ...p, materiales: await materiales(pool, p.id) }))) })
  } catch (e) { console.error(e); res.status(500).json({ success:false, message:'No se pudieron obtener los productos.' }) }
}

export const obtenerOrdenesFabricacionRender = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT ofa.id, ofa.folio, ofa.producto_id, ofa.cantidad_planeada,
             ofa.estado, COALESCE(p.codigo, ofa.folio) AS producto_codigo,
             COALESCE(p.nombre, ofa.nombre_personalizado) AS producto,
             COALESCE(p.descripcion, ofa.descripcion_personalizada) AS descripcion,
             COALESCE(p.largo, ofa.largo) AS largo,
             COALESCE(p.ancho, ofa.ancho) AS ancho,
             COALESCE(p.alto, ofa.alto) AS alto,
             COALESCE(u.simbolo, ofa.unidad_dimensiones) AS unidad_dimensiones,
             ofa.materiales_descripcion,
             ofa.observaciones,
             ofa.origen,
             rm.id AS render_id, rm.estado AS render_estado, rm.archivo_glb AS render_archivo_glb
      FROM ordenes_fabricacion ofa
      LEFT JOIN productos p ON p.id = ofa.producto_id
      LEFT JOIN unidades_medida u ON u.id = p.unidad_dimensiones_id
      LEFT JOIN render_modelos_estandar rm ON rm.orden_fabricacion_id = ofa.id
      WHERE ofa.estado <> 'Cancelada'
      ORDER BY ofa.id DESC
    `)
    const frontend=String(process.env.FRONTEND_URL||'http://localhost:5173').replace(/\/$/,'')
    res.json({ success: true, data: rows.map(orden=>({...orden,render_vista_url:orden.render_archivo_glb?`${frontend}/renders?modelo=${orden.render_id}`:null})) })
  } catch (e) { console.error(e); res.status(500).json({ success:false, message:'No se pudieron obtener las órdenes de fabricación.' }) }
}

export const obtenerModelosRender = async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT m.id,m.producto_id,m.orden_fabricacion_id,m.version,m.modo_generacion,m.estado,m.progreso_ia,m.error_ia,m.archivo_glb,m.miniatura,m.enlace_publico_activo,m.fecha_creacion,COALESCE(p.codigo,ofa.folio) producto_codigo,COALESCE(p.nombre,ofa.nombre_personalizado) producto,ofa.folio orden_fabricacion_folio,ofa.origen orden_fabricacion_origen FROM render_modelos_estandar m LEFT JOIN productos p ON p.id=m.producto_id LEFT JOIN ordenes_fabricacion ofa ON ofa.id=m.orden_fabricacion_id WHERE m.activo=1 ORDER BY m.id DESC`)
    res.json({ success:true, data: rows.map(m => ({ ...m, archivo_glb_url:urlLocal(req,m.archivo_glb), miniatura_url:urlLocal(req,m.miniatura), generacion_bloqueada:Boolean(m.archivo_glb)||['Generando','Disponible','PendienteRevision','Aprobado'].includes(m.estado) })) })
  } catch (e) { console.error(e); res.status(500).json({ success:false, message:'No se pudieron obtener los modelos.' }) }
}

export const obtenerModeloRender = async (req, res) => {
  const id=idValido(req.params.id); if(!id) return res.status(400).json({success:false,message:'Modelo no válido.'})
  const m=await modeloBase(pool,id); if(!m) return res.status(404).json({success:false,message:'Modelo no encontrado.'})
  res.json({success:true,data:await completar(req,pool,m)})
}

export const crearModeloRender = async (req, res) => {
  const esPersonalizado=req.body.tipo_generacion==='Especificaciones'
  let productoId=idValido(req.body.producto_id)
  const ordenSolicitada=idValido(req.body.orden_fabricacion_id), refs=mapaArchivos(req), db=await pool.getConnection()
  if(!refs){db.release();return res.status(400).json({success:false,message:'Las fotografías enviadas no son válidas.'})}
  try {
    await db.beginTransaction()
    let ordenId=null
    if(esPersonalizado){
      if(!ordenSolicitada)throw Object.assign(new Error('Selecciona una orden de fabricación existente.'),{status:400})
      const [ordenes]=await db.query(`SELECT ofa.*,COALESCE(p.nombre,ofa.nombre_personalizado) producto,COALESCE(p.descripcion,ofa.descripcion_personalizada) descripcion,COALESCE(p.ancho,ofa.ancho) ancho_final,COALESCE(p.alto,ofa.alto) alto_final,COALESCE(p.largo,ofa.largo) largo_final,COALESCE(u.simbolo,ofa.unidad_dimensiones) unidad_final FROM ordenes_fabricacion ofa LEFT JOIN productos p ON p.id=ofa.producto_id LEFT JOIN unidades_medida u ON u.id=p.unidad_dimensiones_id WHERE ofa.id=? AND ofa.estado<>'Cancelada' LIMIT 1 FOR UPDATE`,[ordenSolicitada])
      const orden=ordenes[0]
      if(!orden)throw Object.assign(new Error('La orden de fabricación no existe o está cancelada.'),{status:404})
      const [ocupada]=await db.query(`SELECT id FROM render_modelos_estandar WHERE orden_fabricacion_id=? LIMIT 1`,[ordenSolicitada])
      if(ocupada.length)throw Object.assign(new Error('La orden de fabricación ya tiene un render relacionado.'),{status:409})
      productoId=orden.producto_id||null
      ordenId=orden.id
      const materialesOrden=productoId?(await materiales(db,productoId)).map(m=>`${m.nombre}: ${m.cantidad} ${m.unidad_medida}`).join(', '):(orden.materiales_descripcion||'por definir')
      req.body.instrucciones_ia=[`Orden de fabricación ${orden.folio}.`,`Producto: ${orden.producto||'diseño personalizado'}.`,`Descripción: ${orden.descripcion||orden.observaciones||'sin descripción adicional'}.`,`Cantidad: ${orden.cantidad_planeada}.`,`Medidas: ancho ${orden.ancho_final||'no definido'}, alto ${orden.alto_final||'no definido'}, profundidad ${orden.largo_final||'no definida'} ${orden.unidad_final||''}.`,`Materiales: ${materialesOrden}.`,texto(req.body.instrucciones_adicionales,1000),`Generate an isolated, complete furniture product with realistic proportions and no room background.`].filter(Boolean).join(' ')
    }else{
      if(!productoId)throw Object.assign(new Error('Selecciona un producto terminado.'),{status:400})
      const [p]=await db.query(`SELECT id FROM productos WHERE id=? AND tipo='Producto' AND activo=1`,[productoId]);if(!p.length)throw Object.assign(new Error('Producto terminado no encontrado.'),{status:404})
      const [existente]=await db.query(`SELECT id FROM render_modelos_estandar WHERE producto_id=? AND orden_fabricacion_id IS NULL AND version=? LIMIT 1`,[productoId,texto(req.body.version,20)||'1.0']);if(existente.length)throw Object.assign(new Error('Ya existe esa versión estándar del producto.'),{status:409})
    }
    const ajustes=await obtenerAjustes(db)
    req.body.instrucciones_ia=[ajustes?.prompt_base,texto(req.body.instrucciones_ia)].filter(Boolean).join(' ')
    const [r]=await db.query(`INSERT INTO render_modelos_estandar(producto_id,orden_fabricacion_id,version,instrucciones_ia,creado_por) VALUES(?,?,?,?,?)`,[productoId,ordenId,texto(req.body.version,20)||'1.0',texto(req.body.instrucciones_ia),req.user.id])
    const m=await modeloBase(db,r.insertId), tarea=await iniciar(db,m,req.user.id,refs)
    await db.commit(); res.status(202).json({success:true,message:'Modelo registrado y enviado a generación.',data:{id:m.id,tarea_id:tarea,estado:'Generando'}})
  } catch(e) { await db.rollback(); console.error(e); res.status(e.code==='ER_DUP_ENTRY'?409:(e.status||500)).json({success:false,message:e.code==='ER_DUP_ENTRY'?'Ya existe esa versión del producto.':e.message}) } finally {db.release()}
}

export const consultarGeneracionRender = async (req,res) => {
  const id=idValido(req.params.id),db=await pool.getConnection();if(!id){db.release();return res.status(400).json({success:false,message:'Modelo no válido.'})}
  try {let m=await modeloBase(db,id);if(!m)return res.status(404).json({success:false,message:'Modelo no encontrado.'});if(m.estado==='Generando'&&m.tarea_ia_id){try{await sincronizar(db,m)}catch(e){await db.query(`UPDATE render_modelos_estandar SET estado='Error',error_ia=? WHERE id=?`,[texto(e.message),id])}m=await modeloBase(db,id)}res.json({success:true,data:await completar(req,db,m)})}finally{db.release()}
}

export const configurarEnlaceRender = async (req,res) => {const id=idValido(req.params.id),activo=req.body.activo===true,descarga=activo&&req.body.permitir_descarga===true,token=activo?crypto.randomBytes(32).toString('hex'):null;const ajustes=await obtenerAjustes(pool);if(activo&&ajustes?.enlaces_publicos_activos===0)return res.status(403).json({success:false,message:'Los enlaces públicos están desactivados.'});const [r]=await pool.query(`UPDATE render_modelos_estandar SET enlace_publico_token=?,enlace_publico_activo=?,descarga_publica_activa=?,enlace_publico_expira=? WHERE id=? AND archivo_glb IS NOT NULL`,[token,activo?1:0,descarga?1:0,activo?texto(req.body.expira):null,id]);if(!r.affectedRows)return res.status(400).json({success:false,message:'El modelo 3D todavía no está disponible.'});res.json({success:true,message:activo?'Enlace público creado.':'Enlace revocado.',data:{token}})}

const publico=async token=>{const [r]=await pool.query(`SELECT m.*,COALESCE(p.codigo,ofa.folio) producto_codigo,COALESCE(p.nombre,ofa.nombre_personalizado) producto,COALESCE(p.descripcion,ofa.descripcion_personalizada) producto_descripcion,COALESCE(p.largo,ofa.largo) largo,COALESCE(p.ancho,ofa.ancho) ancho,COALESCE(p.alto,ofa.alto) alto,p.espesor,COALESCE(u.nombre,ofa.unidad_dimensiones) unidad_dimensiones,COALESCE(u.simbolo,ofa.unidad_dimensiones) unidad_dimensiones_simbolo,ofa.folio orden_fabricacion_folio,ofa.cantidad_planeada orden_fabricacion_cantidad,ofa.materiales_descripcion FROM render_modelos_estandar m LEFT JOIN productos p ON p.id=m.producto_id LEFT JOIN unidades_medida u ON u.id=p.unidad_dimensiones_id LEFT JOIN ordenes_fabricacion ofa ON ofa.id=m.orden_fabricacion_id WHERE m.enlace_publico_token=? AND m.enlace_publico_activo=1 AND m.archivo_glb IS NOT NULL AND (m.enlace_publico_expira IS NULL OR m.enlace_publico_expira>NOW()) LIMIT 1`,[token]);return r[0]||null}
export const obtenerVistaPublicaRender=async(req,res)=>{const m=await publico(req.params.token),ajustes=await obtenerAjustes(pool);if(!m)return res.status(404).json({success:false,message:'El enlace no existe, fue revocado o venció.'});delete m.enlace_publico_token;res.json({success:true,data:{...m,descarga_publica_activa:Boolean(m.descarga_publica_activa&&ajustes?.descarga_glb_activa!==0),archivo_glb_url:urlLocal(req,m.archivo_glb),materiales:await materiales(pool,m.producto_id)}})}
export const descargarModeloPublico=async(req,res)=>{const m=await publico(req.params.token),ajustes=await obtenerAjustes(pool);if(ajustes?.descarga_glb_activa===0||!m||!m.descarga_publica_activa)return res.status(403).json({success:false,message:'La descarga no está habilitada.'});res.download(path.join(uploadsRoot,m.archivo_glb.replace(/^\/uploads\//,'')),`${m.producto_codigo||'modelo'}-v${m.version}.glb`)}
