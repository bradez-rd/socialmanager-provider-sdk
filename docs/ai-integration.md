# Integración con IA

El SDK y la mensajería funcionan sin inteligencia artificial. `ai.enabled` permanece desactivado por defecto y no envía conversaciones a terceros.

Una integración futura debe ejecutarse en el backend mediante un adaptador autorizado que:

- reciba solo conversaciones permitidas por la organización;
- declare proveedor, modelo y política de retención;
- aplique idempotencia y límites;
- permita transferir a una persona;
- registre claramente qué respuesta fue automática;
- nunca coloque claves de IA en el SDK.

Los agentes de código pueden integrar el widget, pero no deben habilitar IA ni crear credenciales sin una instrucción y autorización explícitas.
