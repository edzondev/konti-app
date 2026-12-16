# Konti 2.0

Konti organiza boletas y facturas en soles para entregarlas al contador. El usuario revisa los datos y decide cuáles confirma.

## Desarrollo

1. Con Node 24 ejecuta `pnpm install --frozen-lockfile`.
2. Copia `apps/worker/.dev.vars.example` a `apps/worker/.dev.vars`. Usa una rama de Neon de desarrollo. Configura el callback de Google en `BETTER_AUTH_URL/api/auth/callback/google`. Usa HTTPS accesible desde el teléfono para el flujo OAuth.
3. Ejecuta `pnpm --filter @repo/worker db:migrate` en esa base. El cambio 0004 deja los anteriores pendientes de revisión.
4. Inicia `pnpm --filter @repo/worker dev` (cf dev, puerto 8787). Cloudflare simula R2 y la cola localmente. No mezcles archivos locales con datos de producción.
5. En `apps/mobile/.env.local` define `EXPO_PUBLIC_API_URL` con la URL accesible del Worker. Ejecuta `pnpm --filter @repo/mobile dev` y usa un development build de Expo 58 con los módulos nuevos. La recepción de archivos requiere recompilar la app.
6. Ejecuta `pnpm check` para lint, formato, tipos, pruebas unitarias y compilaciones. El build móvil exporta bundles JS de Android e iOS. Para aplicar formato usa `pnpm format`.

## Worker

Neon por HTTP permite conectar Drizzle sin pool ni proxy adicional. El Worker usa Better Auth con Google y Expo bajo `/api/auth`. Las demás rutas requieren la cookie de sesión.

- `POST /documents` recibe multipart con file, source y qr opcional. Máximo 10 MiB por JPG, PNG, WebP o PDF.
- La app detecta el QR en la captura o imagen y lo adjunta como metadato de R2. La cola solo transporta el ID. El consumidor interpreta el QR y usa Mistral para documentos sin QR válido (primera página). El nombre comercial puede faltar en el QR y se completa al revisar.
- `GET /documents?month=YYYY-MM` agrupa por emisión, usando la captura en Lima si falta la fecha. El comprobante puede cambiar de mes al leerse.
- `GET /documents/:id`, `GET /documents/:id/image`, `PATCH /documents/:id` y `DELETE /documents/:id` trabajan sobre documentos propios. Para confirmar usa confirmed=true. Los posibles duplicados requieren allowDuplicate=true.
- `GET /exports?month=YYYY-MM` entrega un ZIP con CSV UTF-8 y originales confirmados. Añade `&format=csv` para obtener solo la tabla.
- `DELETE /me` elimina los originales y la cuenta.

Para publicar configura en Cloudflare las claves del ejemplo, el bucket existente app-konti y la cola konti-ocr. Usa `pnpm --filter @repo/worker deploy` con la cuenta correspondiente. Actualiza el callback de Google y la URL pública de Expo antes de distribuir.
