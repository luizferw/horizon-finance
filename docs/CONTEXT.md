# Horizon (APK): contexto do projeto

Leia isto antes de trabalhar no projeto.

## O que é

Casca Android do Horizon Finance (`~/projects/hermes-finance`, no ar em https://finance.luizwitt.dev). O app não tem interface própria: mostra o web num WebView e acrescenta só o que o navegador não dá.

- **Decisão de 05/12/2026:** uma interface só. O web é responsivo no design do Allot (no celular igual a este app, no desktop o mobile adaptado). Um app React Native próprio lendo `/api/mcp` com token foi proposto e recusado.
- **Login:** o mesmo do web (e-mail, senha e 2FA por app autenticador). A sessão dura 90 dias e mora no cookie do WebView. Não há tela de token.
- **Só o dono usa.** Segurança acima de conveniência.

## O que a casca faz

- **Trava** (`src/shell/shell.tsx`): pede digital (biometria forte) ou o bloqueio de tela do Samsung ao abrir e ao voltar depois de 5 min em segundo plano (`RELOCK_AFTER_MS`). Sem nenhum bloqueio de tela configurado no aparelho, não abre.
- **Print liberado** (06/12/2026, pedido do Luiz): sem FLAG_SECURE; a prévia nos Recentes também mostra a tela.
- **Um domínio só** (`src/shell/policy.ts`): o site fica atrás do Cloudflare Access (só o e-mail do Luiz, código por e-mail, sessão de 30 dias), então a página de login do Access (`polished-snow-8c85.cloudflareaccess.com`) também abre dentro do app. Navegação fora desses dois vai para o navegador do sistema (só http, https, mailto, tel); o resto é recusado. Teste em `__tests__/policy.test.ts`.
- WebView sem acesso a arquivo, sem conteúdo misto, sem cookie de terceiros e sem depuração remota. `allowBackup` desligado (o cookie da sessão não vai para backup do Google).
- Voltar do Android navega para trás no web; tela offline com "Try again".
- O user agent termina com `HorizonApp/1`, se o web precisar saber que está no app.

## Como rodar

- **APK:** `npm run apk` (JDK 17 e SDK em `~/.local/share/allot-toolchain`, mesmos do Allot). Sai em `android/app/build/outputs/apk/release/app-release.apk`.
- **Publicar:** suba `expo.version` e `expo.android.versionCode` no `app.json`, rode `npm run apk` sem segredos e depois `scripts/publish-apk.sh` via op-run com `HORIZON_KEYSTORE_B64`/`HORIZON_KEY_PASSWORD` (item "Horizon · upload key", campos `keystore_base64` e `password`) e `CLOUDFLARE_API_TOKEN` = `CLOUDFLARE_PERSONAL_API_TOKEN`. Vai para https://apps.luizwitt.dev/horizon/ (bucket R2 `allot-releases`, pasta `horizon/`); o Obtainium no Samsung instala.
- **Atualização pelo ar** (só JS/TS da casca): `npm run ota -- --message "..."` com `EXPO_TOKEN`. Projeto Expo `@luizferw/horizon-finance`, canal `preview`. Mudança no web não precisa de nada aqui: o app carrega o site.
- Pacote `dev.luizwitt.horizon` (domínio do Luiz; não muda depois de instalado).
- Checagem: `npx tsc --noEmit`, `npx expo lint`, `npx jest`.

## O que não foi verificado

- Nada foi testado no Samsung ainda: trava por digital, FLAG_SECURE, persistência do cookie depois de matar o app logo após o login (o WebView grava cookies em disco de tempos em tempos).
- Download de arquivo (exportar CSV) dentro do WebView não é tratado.
