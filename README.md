# Konti 2.0

Konti organiza boletas y facturas en soles para entregarlas al contador. El usuario revisa los datos y decide cuáles confirma.

## Desarrollo

1. Con Node 24 ejecuta `pnpm install --frozen-lockfile`.
2. Copia `apps/worker/.dev.vars.example` a `apps/worker/.dev.vars`. Configura el callback de Google en `BETTER_AUTH_URL/api/auth/callback/google`. Usa HTTPS accesible desde el teléfono para el flujo OAuth.
3. Ejecuta `pnpm --filter @repo/worker db:migrate --local` para crear la base D1 local. Sin `--local`, el comando migra la base de producción.
4. Inicia `pnpm --filter @repo/worker dev` (cf dev, puerto 8787). Cloudflare simula D1, R2 y la cola localmente, sin tocar los datos de producción. La IA no se simula: inicia sesión antes con `pnpm --filter @repo/worker exec cf auth login`; las lecturas locales gastan la cuota de la cuenta.
5. En `apps/mobile/.env.local` define `EXPO_PUBLIC_API_URL` con la URL accesible del Worker. Ejecuta `pnpm --filter @repo/mobile dev` y usa un development build de Expo 58 con los módulos nuevos. La recepción de archivos requiere recompilar la app.
6. Ejecuta `pnpm check` para lint, formato, tipos, pruebas unitarias y compilaciones. El build móvil exporta bundles JS de Android e iOS. Para aplicar formato usa `pnpm format`.

## Worker

Los datos viven en D1 (SQLite) con Drizzle. SQLite no tiene decimales exactos, así que los montos se guardan como texto y no deben sumarse en SQL. El Worker usa Better Auth con Google y Expo bajo `/api/auth`. Las demás rutas requieren la cookie de sesión.

- `POST /documents` recibe multipart con file, source y qr opcional. Máximo 10 MiB por JPG, PNG, WebP o PDF.
- La app detecta el QR en la captura o imagen y lo adjunta al subir. Con QR válido, el comprobante se guarda leído al momento. Sin QR, su ID pasa a la cola y Gemma 4 lo lee desde Workers AI (`AI`), hasta 10 a la vez (`maxConcurrency`). De un PDF se lee su texto; si es un escaneo no tiene texto y se completa a mano. El QR no trae el nombre del comercio ni la moneda: el nombre se toma de un comprobante anterior del mismo RUC y la moneda se asume en soles hasta que el usuario la cambie.
- `GET /documents?month=YYYY-MM` agrupa por emisión, usando la captura en Lima si falta la fecha. El comprobante puede cambiar de mes al leerse.
- `GET /documents/:id`, `GET /documents/:id/image`, `PATCH /documents/:id` y `DELETE /documents/:id` trabajan sobre documentos propios. Para confirmar usa confirmed=true. Los posibles duplicados requieren allowDuplicate=true.
- `POST /documents/:id/retry` repite una lectura fallida. Una lectura sin respuesta durante 15 minutos se considera fallida.
- `GET /exports?month=YYYY-MM` entrega un ZIP con CSV UTF-8 y originales confirmados. Añade `&format=csv` para obtener solo la tabla. Si falta un original en R2, el ZIP incluye `ORIGINALES-AUSENTES.txt`.
- `DELETE /me` elimina los originales y la cuenta.

Límites: 30 subidas o reintentos por minuto y usuario (`UPLOADS`) y `OCR_MONTHLY_LIMIT` lecturas con IA al mes entre todos los usuarios. Al superar el tope, los comprobantes sin QR se completan a mano.

Las pruebas del Worker aplican las migraciones sobre una D1 local, sin servicios externos.

## Publicar

Cada push a `master` que cambia el Worker lo publica en `api.konti.dev` desde Cloudflare (Workers Builds, en los ajustes de `konti-api`). Compila, aplica las migraciones pendientes de D1 y despliega. Si una migración falla, no se despliega. Las migraciones corren antes que el código nuevo, así que deben ser compatibles con la versión publicada.

La base D1 `konti`, el bucket `app-konti` y la cola `konti-ocr` están en la misma cuenta que la zona `konti.dev`. Los secretos de `.dev.vars.example` se cargan una sola vez en los ajustes del Worker.

- Google: el cliente web debe tener `https://api.konti.dev/api/auth/callback/google` como URI de redirección.
- App: `EXPO_PUBLIC_API_URL=https://api.konti.dev` se define en EAS. Desde `apps/mobile`, compila con `eas build --platform android --profile production` y luego envía esa compilación a la prueba cerrada de Google Play con `eas workflow:run submit-android.yml`.
- Si el cambio de la app es solo de JavaScript y no sube la versión, publícalo sin pasar por Google Play con `eas workflow:run update-android.yml`.
