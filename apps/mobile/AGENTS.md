# Horizon (APK)

Casca Android (Expo SDK 58 + WebView) do Horizon Finance. Comece por `docs/CONTEXT.md`.

- Fica em `apps/mobile` do repo do Horizon Finance. A interface é o web (`apps/web`); aqui só ficam trava, política de navegação e telas de trava/offline.
- Fora do workspace pnpm: usa npm com o próprio `package-lock.json`. Rode os comandos dentro de `apps/mobile`. O CI roda lint, typecheck e testes no job `mobile`.
- Visual das telas nativas: `DESIGN.md` do Allot (`~/projects/allot/DESIGN.md`); tokens em `src/theme.ts`. Design em `design/horizon.fig` na raiz do repo (OpenPencil).
- `android/` é gerado pelo `expo prebuild` e está no `.gitignore`.
- Código e commits em inglês; docs em português. Sem `Co-Authored-By`.
