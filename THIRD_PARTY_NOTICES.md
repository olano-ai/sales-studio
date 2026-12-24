# Third-party notices

Sales Studio's own code is released under the MIT License (see
[LICENSE](LICENSE)). The components below are included in this repository under
their own licences, which continue to apply to them. Dependencies installed from
npm are not copied into this repository; their licences ship with the packages
and are summarised at the end.

## Code included in this repository

### OpenAI Sites (MIT)

This project started from the ChatGPT Sites Vinext starter. Three groups of
files come from that tooling:

- `build/sites-vite-plugin.ts` is vendored from
  [`@openai/sites-vite-plugin`](https://github.com/openai/sites/tree/main/packages/sites-vite-plugin)
  0.2.0. Its licence is kept next to it in `build/sites-vite-plugin.LICENSE`.
- `app/chatgpt-auth.ts` is the sign-in helper from the
  [`@openai/create-sites`](https://github.com/openai/sites/tree/main/packages/create-sites)
  auth add-on.
- The starter scaffolding: `scripts/build-verified.sh`,
  `scripts/execution-profile.mjs`, `scripts/install-ci.mjs`,
  `scripts/install-ci.sh`, `scripts/install-pnpm.sh`, `scripts/pnpm-install.mjs`,
  `scripts/run-framework.mjs`, `scripts/sites-env.mjs`, `scripts/sites-env.sh`,
  and the starting point of `vite.config.ts`, `pnpm-workspace.yaml`,
  `eslint.config.mjs`, `tsconfig.json` and `db/index.ts`. These were written into
  the project by the Sites starter. The starter did not ship a separate licence
  file for them; the public Sites tooling they belong to
  ([openai/sites](https://github.com/openai/sites)) is MIT licensed.

```
MIT License

Copyright (c) 2026 OpenAI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### shadcn/ui (MIT)

The interface primitives in `components/ui/`, the hook `hooks/use-mobile.ts` and
the stylesheet `vendor/shadcn-tailwind-4.13.0.css` come from
[shadcn/ui](https://github.com/shadcn-ui/ui). The stylesheet's licence is kept
next to it in `vendor/shadcn-tailwind-4.13.0.LICENSE.md`.

```
MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Next.js starter icons (MIT)

`public/file.svg`, `public/globe.svg` and `public/window.svg` are the placeholder
icons from the [Next.js](https://github.com/vercel/next.js) application
template, copyright (c) Vercel, Inc., MIT licensed. The application does not
currently use them.

## npm dependencies

Reviewed on 2026-12-24 with `pnpm licenses list` against `pnpm-lock.yaml`.

- The dependency tree resolves to permissive licences (MIT, Apache-2.0, ISC,
  BSD-2-Clause, BSD-3-Clause, 0BSD, BlueOak-1.0.0, CC0-1.0, CC-BY-4.0,
  Python-2.0).
- A few unmodified development packages are MPL-2.0: Lightning CSS, the
  `@vercel/og` image stack that Vinext depends on (`satori`,
  `@resvg/resvg-wasm`), and `axe-core` in the lint tooling.
- One package is LGPL-3.0-or-later: `@img/sharp-libvips-*`, the prebuilt libvips
  binary that `sharp` loads. It arrives through the local development tooling
  (Miniflare and Wrangler) and through Next.js's optional image dependency. It
  is installed by npm as a separate, unmodified binary and is not copied into
  this repository.
- No GPL, AGPL, source-available or non-commercial licences are present.

Run `pnpm licenses list` after changing dependencies to repeat the review.

## Trademarks

The Olano name and logo identify Olano AI and its products. The MIT License
covers the code in this repository; it does not grant a right to use the Olano
name or logo for a derived product or hosted service. Rename and rebrand a fork
that you distribute or operate for others.

"ChatGPT" and "OpenAI" are trademarks of OpenAI. "Cloudflare", "D1" and "R2" are
trademarks of Cloudflare, Inc. This project is not affiliated with, endorsed by
or sponsored by OpenAI or Cloudflare; their names are used only to identify the
services this software works with.
