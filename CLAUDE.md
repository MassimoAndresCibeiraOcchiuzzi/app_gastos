@AGENTS.md

# app_gastos

PWA personal de control de gastos, para dos personas que comparten los
gastos de la casa. Next.js 16 (App Router) + TypeScript + Tailwind 4 + Supabase (Postgres, Auth, RLS).
Deploy automático en Vercel desde main. Todo en español: UI, nombres
de código, comentarios y commits.

## Comandos
- `npm test`: tests con node:test (tests/**/*.test.mjs)
- `npm run lint`
- `npx tsc --noEmit`: typecheck
- `npm run build`
- `npm run dev`: localhost:3000
Antes de dar algo por terminado: los cuatro primeros en verde.

## Arquitectura
- Lógica pura y testeable en `src/lib/`, con tests en `tests/`. Los
  componentes solo la usan.
- Server actions en `src/app/actions/`; rutas API en `src/app/api/`.
- Supabase: clientes en `src/lib/supabase/`; sesión y protección de
  rutas en `src/proxy.ts` (ex middleware).
- Mapa de archivos y notas de diseño: README.md, secciones "Estructura
  relevante" y "Sobre ...". Leé solo la sección de lo que vas a tocar.

## Base de datos
- Cada cambio de esquema va en un archivo nuevo `supabase/*.sql`,
  idempotente, con RLS `usuario_id = auth.uid()` (también en WITH CHECK).
- Lo compartido sale sólo por la función `gastos_casa` (`supabase/casa.sql`).
  No abras el SELECT de `transacciones`: las consultas no filtran por usuario.
- Toda tabla nueva lleva también la política restrictiva `acceso_activo`.
- El usuario corre el SQL a mano antes de mergear. En el PR decí qué
  archivo correr y en qué orden, o que no hace falta SQL.
- CHECKs de transacciones: monto distinto de 0; negativos solo en
  "Ajustes tarjeta" con tipo egreso; fecha entre 2000 y 2100; largos
  máximos (descripción 200, categoría 40, cuenta 60). Validá lo mismo en
  `src/lib/validacion.ts`, para mostrar un mensaje claro y no un error
  de Postgres.
- Nunca ejecutes SQL de escritura contra la base real.

## Importación de resúmenes (lo más delicado)
- Lo importado en pesos (con pesosParaDolares incluido) cierra al centavo
  contra SALDO ACTUAL − saldoNoCubierto (`src/lib/checksum.ts`). Si no
  cierra, bloquea hasta tildar "Revisé la diferencia, importar igual".
- Importes y signos los parsea el código (`parseImporteBanco`), nunca la
  IA. Saldos, pago y mes de cierre se leen del texto de unpdf
  (`src/lib/saldos.ts`).
- Se importa pesosParaDolares = pagoBruto − pagoAplicado. No se
  importa saldoNoCubierto = saldoAnterior − pagoBruto.
- Los tests de saldos y cierre usan el texto completo de unpdf
  (`tests/fixtures/patagonia-*.txt`), no líneas sueltas.
- Detalle: README, desde "Sobre la importación" hasta "Qué fecha se
  guarda" (son cinco secciones seguidas).

## Reglas
- Repo público: nunca commitees datos reales (resúmenes, nombres,
  cuentas, tarjetas, números de socio). Fixtures siempre anonimizados.
- Nada de window.prompt, confirm ni alert: no andan en la PWA
  instalada. Usá modales propios.
- UI: tokens y tipografía existentes (`src/app/globals.css`,
  `src/app/fuentes.ts`). Revisá mobile (390px) además de desktop.
- Variables: ver `.env.example`. ANTHROPIC_API_KEY solo en el servidor.
  Nunca uses la service_role de Supabase.
