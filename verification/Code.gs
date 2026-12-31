// Servicio independiente de Google Apps Script. No accede al stock ni a las contraseñas.
function doPost(e) {
  const reply = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
  const error = message => reply({ok:false,error:message})
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(5000)) return error('Volvé a intentar en unos segundos.')
  try {
    if (!e.postData || e.postData.length > 1024) return error('Solicitud inválida.')
    const {action,email,id,code} = JSON.parse(e.postData.contents)
    if (typeof email!=='string' || email.length>254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email)) return error('Revisá tu correo.')
    const cache = CacheService.getScriptCache()
    const digest = text => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text)
    const key = Utilities.base64EncodeWebSafe(digest(email))
    const now = Date.now()
    if (action==='send') {
      if (cache.get('wait'+key)) return error('Esperá un minuto antes de reenviar.')
      const hour = Math.floor(now/3600000)
      const limitKey = 'hour'+hour+key, globalKey = 'total'+hour
      const count = Number(cache.get(limitKey)), total = Number(cache.get(globalKey))
      if(count>=5 || total>=50 || MailApp.getRemainingDailyQuota()<1) return error('Límite de envíos alcanzado. Intentá más tarde.')
      const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const value=digest(Utilities.getUuid()+Utilities.getUuid()).slice(0,6).map(n=>alphabet[n&31]).join('')
      const challenge=Utilities.getUuid()
      cache.put('wait'+key,'1',60)
      cache.put(limitKey,String(count+1),3600)
      cache.put(globalKey,String(total+1),3600)
      MailApp.sendEmail(email,'Código de verificación de Calculadora de siembra',
        'Tu código es '+value+'. Vence en 10 minutos. No lo compartas. Si no solicitaste el registro, ignorá este mensaje.',
        {name:'Calculadora de siembra · rodma.dev'})
      cache.put(key,JSON.stringify({id:challenge,value,until:now+600000,tries:5}),600)
      return reply({ok:true,id:challenge})
    }
    if (action!=='check') return error('Solicitud inválida.')
    const pending=JSON.parse(cache.get(key)||'null')
    if (!pending || pending.id!==id || pending.until<=now) return error('Código vencido o inválido. Solicitá otro.')
    if (pending.value!==code) {
      if (--pending.tries) cache.put(key,JSON.stringify(pending),Math.ceil((pending.until-now)/1000))
      else cache.remove(key)
      return error(pending.tries?'Código incorrecto. Intentos disponibles: '+pending.tries:'Se agotaron los intentos. Solicitá otro código.')
    }
    cache.remove(key)
    return reply({ok:true})
  } catch (_) {
    return error('No se pudo procesar la verificación. Volvé a intentar más tarde.')
  } finally { lock.releaseLock() }
}
