# Konti · línea base 5825c8b (16/12/2026)

## Inventario

- master local coincide con edzondev/konti-app pese al alias antiguo de origin.
- pnpm 12.4.1 y Node 24.22.1 instalan el lock congelado en cinco proyectos.
- Turbo coordina scripts locales, sin workflows de CI versionados.
- packages/typescript-config aporta opciones comunes pero conviven tres generaciones de TypeScript.
- apps/api autentica con Google y Better Auth, guarda en Postgres con Drizzle y sube objetos por S3.
- apps/mobile combina Expo Router, caché local, cámara nativa, revisión y consultas del mes.
- apps/landing genera tres páginas Astro y una demo con mensajes del producto anterior.

## Ejecución

- Compilan API y web, mobile carece de script de build.
- Typecheck pasa por separado, en paralelo el compilador pierde declaraciones de dist (TS6053).
- Pasan 86 pruebas de servidor y 82 móviles, con avisos simulados de peticiones fallidas, QR y timeout.
- El linter registra 136 errores, 94 advertencias (incluidas aserciones no nulas) y un aviso informativo.
- Metro responde en 8081 tras reconstruir caché vacía, sin dispositivo conectado para validar pantallas.
- La API aborta por falta de TYPESAFE_API_KEY, aunque hay clave de Mistral.
- Knip 6.56 detecta dos devDependencies sin uso, una referencia sin declarar, 17 exportaciones y tres tipos sin consumidores externos.

## Retirar

- Servidor anterior, adaptador HTTP, multipart externo, SDK S3 y despliegue anterior al pasar las pruebas del Worker.
- Límite local, telemetría del servidor y extracción sin cola porque no sobreviven al ciclo de una petición.
- Segundo proveedor OCR, arbitraje de campos y clasificación porque bastan QR, un modelo de IA y revisión humana.
- Resumen, sugerencias de gasto, clasificación manual y cálculos tributarios porque quedan fuera de la entrega mensual.
- Panel inicial, administración de dispositivos, opciones futuras y descarga JSON porque duplican o distraen del flujo principal.
- Editor completo y heurística que ordena montos del QR porque ocultan errores de lectura.
- CLI mau, source-map-support, referencia a expo-system-ui y exports internos de demo, helpers de fecha, consultas y esquemas señalados por Knip.
- Metadatos incrementales versionados, pruebas de extremo a extremo, pesos de fuente extra y configuración del formateador anterior.
- Las dos configuraciones del editor y el escenario Maestro ya figuraban borrados localmente antes de empezar.
- Conservar migraciones históricas y datos anteriores por compatibilidad, sin publicar campos obsoletos.
