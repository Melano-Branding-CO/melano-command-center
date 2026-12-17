# Reemplazar la clave de IA y probar un agente

## Pasos
1. Abrir el formulario seguro para que cargues una clave nueva de Vercel AI Gateway (la que pegaste en el chat conviene revocarla en Vercel y crear otra). La clave no pasa por el chat ni queda visible.
2. Confirmar en /settings que «Credenciales» figura como Configuradas.
3. Ejecutar un solo agente con la cuenta melanobruno@gmail.com (CEO, MELANO INC) usando «Ejecutar ahora».
4. Revisar el resultado: si la ejecución sale bien, comprobar que queda guardada con trace_id, tokens y costo; si falla, mostrar el motivo (clave rechazada, sin saldo o límite) tal como aparece en /settings.
5. Informarte el resultado real, sin dar por válida la clave hasta que una ejecución funcione.

## Detalles técnicos
- Secreto: AI_GATEWAY_API_KEY, se reemplaza con update_secret (formulario seguro, patrón `^vck_`).
- No se cambia el proveedor ni el modelo (google/gemini-2.5-flash), ni los permisos o datos.
- Prueba: una sola llamada a runAgentNow; se verifica la fila en agent_runs y en los registros del servidor.
