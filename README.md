# depreciation-app

An Angular application of Northwind Lending, created from the Devkit's application template
(FCO-002). Keep the structure, the lint, test, i18n and design system configuration of the
template; record any deviation here, with its reason.

## Build

```sh
npm ci
npm run build
npm run lint
npm test
```

Node.js 24 and nothing else. Angular 19 with the `@angular/build:application` builder
(FCO-001), standalone components, `OnPush` and signals (FCO-004, FCO-005), strict TypeScript and
templates (FCO-007).

- `npm run lint` runs, in order:
  1. ESLint with the `angular-eslint` configuration, no warnings allowed (FCO-013). Outside
     `src/app/design-system/` it rejects any import of Angular Material or the CDK and any
     `mat-` element or attribute in a template (FDS-002, FDS-004), and a `style` attribute;
  2. Stylelint on `src/`: no literal colour, spacing, typography, radius or shadow, only the
     `--ds-` design tokens (FDS-003, FDS-004);
  3. the Prettier check (FCO-013); `npm run format` fixes the code.
- `npm run client` generates the types of the typed clients (FCO-010): for each Contract copy
  `contracts/<provider>/openapi.yaml`, `src/app/api/<provider>.api.ts`. They are not committed:
  `npm run build`, `npm run lint`, `npm test` and `npm start` run it first, so the types never
  drift from the copies.
- `npm test` runs Jest with `jest-preset-angular` and Angular Testing Library (FCO-012). Every
  rendered component, page and dialog state is checked with `jest-axe` (FAC-013), and the run
  fails below 80 % line coverage of `src/app` (DEL-007, cut: see below).

## Layout

| Path | Holds |
| --- | --- |
| `src/app/design-system/` | the six `ds-` components, thin wrappers over Angular Material, and the Material theme; import them from `src/app/design-system` |
| `src/app/core/` | application-wide code: `problem.ts` maps a failed call to a typed `ProblemError` (FCO-010, INT-006) |
| `src/app/features/<feature>/` | the feature's routes file, `pages/`, `components/` and `data-access/` (FCO-008) |
| `contracts/<provider>/openapi.yaml` | the copy of each consumed Contract |
| `src/app/api/<provider>.api.ts` | the types generated from each copy by `npm run client`; not committed. A feature's client in `data-access/` imports them |
| `design-system/` | the design system description (`README.md`), its tokens (`tokens.css`, loaded first by the build) and the static kit that draws HTML mocks (`ds-kit.css`, `ds-kit.js`, `example-mock.html`) |

The `example` feature shows each part at work: a form page and a detail page, both inside
`ds-page-layout`, calling `service-template#createExample` and `service-template#getExample`
through a client typed from `contracts/service-template/openapi.yaml`, tested with
`HttpTestingController`. Replace it with the application's own features and keep its tests'
patterns: one spec next to each component, page and service; an axe check in every state.

An application created by provisioning starts without the `example` feature and its Contract copy
(`rename.ts --without-example`), with the copies of the Contracts it consumes. The example stays
in the Devkit as the pattern to follow.

## What the application takes from the user's session

There is no authentication service yet (see below), so `src/app/core/` declares what the screens need to
know about the user as injection tokens, which whatever authenticates the user will provide:

| Token | Holds |
| --- | --- |
| `LEGAL_ENTITIES` (`core/legal-entities.ts`) | the legal entities of the user's token (DEP-BR-002) |
| `CURRENT_USER` (`core/current-user.ts`) | the user's identifier and roles; screens hide the controls a role may not use (DEP-BR-001, DEP-BR-003, DEP-BR-004), the service still enforces them |
| `LOCAL_TIME_ZONE` (`core/time-zone.ts`) | the time zone times are shown in; unset, it is the browser's (DEP-BR-123). Tests set it to be independent of the runner |
| `DEPRECIATION_SERVICE_URL` (`core/service-url.ts`) | where the depreciation-service API is served from |

## Not in this build (sandbox)

Static analysis (DEL-008), dependency vulnerability scanning (SEC-012), the container image
(DEL-009) and coverage of changed code only (DEL-007) are not part of the build. There is no
authentication service or HTTP interceptor (FCO-011): the sandbox has no identity provider. See
the Devkit's description in the Reference repository.
