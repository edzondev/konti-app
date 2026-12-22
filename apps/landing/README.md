# Konti Landing (`@repo/landing`)

Sitio estático de marketing de Konti, construido con [Astro](https://astro.build). Dominio de producción: **https://konti.dev**.

## Comandos

Desde la raíz del monorepo:

```bash
pnpm --filter @repo/landing dev
pnpm --filter @repo/landing build
pnpm --filter @repo/landing preview
```

- `dev` — servidor de desarrollo local
- `build` — genera el sitio en `apps/landing/dist`
- `preview` — sirve el build de producción en local

## Página de marketing

La home sigue el diseño de `konti-demo-landing-0595`. Las secciones estáticas son componentes Astro. La única isla de React es el teléfono interactivo (`ProductDemo`), hidratada con `client:visible`. El menú móvil, el acordeón de preguntas y la entrada suave usan un script pequeño, sin React.

Para comprobarlo en local:

```bash
pnpm --filter @repo/landing dev
pnpm --filter @repo/landing build
pnpm --filter @repo/landing preview
```

En el dev server, revisa la home, `/privacidad/` y `/terminos/`. En la home, cambia las pestañas del teléfono, abre la captura de ejemplo y el menú en un viewport estrecho.

## Despliegue

Se publica en Cloudflare Workers como un Worker de solo archivos estáticos (`konti-landing`), sin adaptador de Astro ni código de servidor. `cloudflare.config.ts` define los dominios y `public/_headers`, la caché de los archivos con hash.

```bash
pnpm --filter @repo/landing run deploy
```

`konti.dev` y `www.konti.dev` sirven el mismo sitio; la URL canónica es `https://konti.dev`. Si el dominio ya tiene registros DNS hacia otro proveedor, `cf` pide confirmación para reemplazarlos.
