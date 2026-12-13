# Roadmap

## Correcciones de seguridad seleccionadas
- [x] Restringir aprobaciones críticas, instrucciones de agentes y destinos de automatizaciones en servidor y base de datos.
- [x] Verificar denegación por rol y organización: 16 comprobaciones con OPERATOR y 4 de guardado con CEO en organizaciones temporales; limpieza confirmada y 25 pruebas automatizadas aprobadas (13/12/2026). Sin ejecutar IA/n8n ni modificar accesos reales.
- [x] Revisar y cerrar únicamente los cinco hallazgos seleccionados; sin publicación.

## Cobros y gastos sin IA
- [x] Crear registros financieros por organización con permisos CEO/ADMIN, auditoría y anulación sin borrado.
- [x] Conectar carga manual e historial en /revenue y cifras de caja del mes en /command, separadas del MRR.
- [ ] Verificar persistencia, margen, anulación, aislamiento entre organizaciones y pantalla con cuenta autorizada.

## Membresías en Ajustes
- [x] Mostrar organizaciones autorizadas y miembros, con cambios de rol confirmados para CEO/ADMIN; verificado en vista previa local con cuentas de prueba temporales (ADMIN y VIEWER → OPERATOR con confirmación, recarga, auditoría y reflejo de rol en /command) sin modificar accesos reales (05/12/2026).

- [x] Reparar vínculo de configuración y migrar Google al acceso gestionado antes de publicar.
- [ ] Confirmar entrada completa con Google: requiere seleccionar una cuenta real de Google.
- [x] Confirmar invitación vigente en Clientes → /publico con tarea asignada y aislamiento de cuentas (25/11/2026).

- [x] Diagnosticar variables de preview tras reversión: acceso, health y lectura autenticada del portal verificados el 21/11/2026; el error no se reproduce en el entorno actual. Sin cambios de backend, permisos ni publicación.

- [ ] Conectar Automatizaciones al backend real de n8n sin llamadas de IA y verificar ejecución, permisos y registros persistidos.
- [ ] Reparar preflight de IA, ejecución scoped de agentes, errores y persistencia; sin cambiar proveedor/modelo ni ejecutar servicios externos.
- [ ] Generar hasta tres prioridades operativas por reglas con autorización, deduplicación y trazabilidad, sin IA.
- [ ] Unificar Revenue actual por moneda desde clientes/leads reales y verificar pruebas y UI con identidad existente; sin modificar datos reales durante pruebas ni publicar.
- [ ] /publico: mostrar datos reales (tareas, decisiones, aprobaciones, leads) en lugar de conteos en 0


## Reparación operativa 26/11/2026
- [x] Integrar preflight de IA, ejecución de agente por organización y reclamación condicional, timeout y comprobación de persistencia. Verificación de código y pruebas, no certificación de IA productiva.
- [x] Integrar prioridades por reglas con RPC transaccional, RLS, trazabilidad e idempotencia; primera migración aplicada y pruebas SQL revertidas.
- [x] Aplicar 20261127012500_shared_daily_priority_cap.sql: aplicada sin modificaciones el 28/11/2026 como drizzle/migrations/0001_shared_daily_priority_cap.sql. EXECUTE verificado: anon/authenticated false, servidor true.
- [x] Unificar Revenue actual y agregar edición del seguimiento comercial en Clientes; 18 pruebas, TypeScript y build PASS.
- [ ] Publicar desde una sesión autorizada de Lovable y verificar login, rutas, recarga, tareas/audit y seguimiento con datos autorizados.
- [ ] Certificar una ejecución real de IA con credenciales/saldo y la conexión real de n8n. Estado global RED.

## Diagnóstico de IA 03/12/2026
- [x] Agregar en /settings credenciales, saldo histórico/no verificado y últimos errores por organización; agentes y reunión bloqueados en cliente y servidor sin configuración. 19/19 pruebas y build OK, sin ejecutar IA.
- [x] Verificado el diagnóstico de IA renderizado en /settings con membresía autorizada temporal en MELANO INC (Credenciales: Bloqueadas, Servicio: No verificado, Saldo: SIN DATOS y últimos errores con trace_id) el 05/12/2026.

## Gate de producción 28/11/2026
- [x] Suite con loader tsx: 18/18 pruebas; compilación automática OK; health local HTTP 200 con database ok. Revisión básica de seguridad sin hallazgos; no incluye revisión profunda de código.
- [x] Verificar /command, /revenue y /today con identidad autorizada (01/12/2026): validado en vista previa local con melanobruno@gmail.com (CEO en MELANO INC). Datos reales verificados (0 activos / 2 prospectos sin próxima acción, 300 leads, 12 agentes en ERROR histórico, bloqueo explícito de IA sin credenciales, recarga, vista móvil sin desborde y cierre de sesión con redirección a /auth). Sin escrituras en datos reales ni ejecución de IA/n8n/mensajes/cobros.
- [x] Solicitar publicación de www.comandcenter.tech el 28/11/2026: publicación programada tras revisión básica sin hallazgos y 18/18 pruebas; no confirma finalización del despliegue.
- [x] Verificar dominio publicado www.comandcenter.tech (01/12/2026): HTTP 200 en /, /api/public/health ok (database ok, 532 ms), /command sin sesión redirige a /auth, /publico muestra acceso de portal; migración save_meeting_priorities confirmada (anon/authenticated false, service_role true) y 18/18 pruebas en verde. Pendiente: sesión autenticada directa en el dominio publicado (el sandbox solo restaura sesión en localhost) y prueba real de Google OAuth, IA con credenciales/saldo y n8n.

## Credencial de IA 05/12/2026
- [x] AI_GATEWAY_API_KEY guardada en servidor; /settings muestra Credenciales: Configuradas y /command sin bloqueo (verificado con melanobruno@gmail.com en vista previa). Publicación solicitada.
- [ ] Certificar una ejecución real de agente (saldo del proveedor no verificado).
