---
version: alpha
name: Allot
description: >
  App que bloqueia apps por área da vida e horário, e a landing que o apresenta.
  Duas superfícies com a mesma regra: tudo é monocromático, e cor só aparece
  quando representa uma área.
colors:
  # App (escuro, mesma linguagem da landing) — fonte: src/theme.ts
  bg: "#000000"
  card: "#161617"
  raised: "#232325"
  soft: "#2C2C2E"
  line: "#3A3A3D"
  ink: "#F5F5F7"
  ink2: "#C7C7CC"
  muted: "#8E8E93"
  dim: "#5A5A5F"
  warn-surface: "#2A2311"
  warn: "#FFD60A"
  danger: "#FF453A"
  # Áreas — as únicas cores do produto
  area-work: "#0A84FF"
  area-side: "#FF9F0A"
  area-family: "#FF375F"
  area-study: "#BF5AF2"
  area-sleep: "#5E5CE6"
  area-extra: "#30B0A0"
  area-sleep-ink: "#8583F0" # só ícones do Sleep; marcas e preenchimentos usam area-sleep
  # Landing (escura) — fonte: ../allot-site/index.html, :root
  landing-bg: "#000000"
  landing-tile: "#161617"
  landing-line: "#3A3A3D"
  landing-fg: "#F5F5F7"
  landing-fg-2: "#A6A6AB"
  # Telas do sistema (bloqueio)
  shield-bg: "#0E0E0E"
  shield-muted: "#9A9A96"
typography:
  # App: Inter (@expo-google-fonts/inter), uma família por peso — fonte: src/theme.ts `type`
  app-display:
    fontFamily: Inter
    fontSize: 64px
    fontWeight: 600
    letterSpacing: -3px
  app-number:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: 600
    letterSpacing: -2px
  app-title:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: 700
    letterSpacing: -1.2px
  app-heading:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: 600
    letterSpacing: -0.6px
  app-body:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 400
    letterSpacing: -0.2px
  app-strong:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 600
  app-label:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 500
  app-caption:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 500
  landing-h1:
    fontFamily: Inter
    fontSize: 88px
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: -0.032em
  landing-h2:
    fontFamily: Inter
    fontSize: 56px
    fontWeight: 600
    lineHeight: 1.07
    letterSpacing: -0.028em
  landing-h3:
    fontFamily: Inter
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.14
    letterSpacing: -0.022em
  landing-lede:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: 400
    lineHeight: 1.4
  landing-body:
    fontFamily: Inter
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.47
rounded:
  mark: 4px
  input: 14px
  card: 24px
  sheet: 32px
  tile: 28px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  landing-section: 160px
components:
  app-card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: 18px
  app-button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.bg}"
    rounded: "{rounded.pill}"
    height: 56px
  app-button-quiet:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: 56px
  app-chip:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: 42px
  app-chip-area-selected:
    backgroundColor: "área a 20%"
    borderColor: "cor da área"
  app-tab-bar:
    backgroundColor: "#1A1A1C"
    rounded: "{rounded.pill}"
    height: 62px
  app-tab-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.bg}"
  landing-button:
    backgroundColor: "{colors.landing-fg}"
    textColor: "{colors.landing-bg}"
    rounded: "{rounded.pill}"
    height: 52px
  landing-tile:
    backgroundColor: "{colors.landing-tile}"
    rounded: "{rounded.tile}"
  shield-button:
    backgroundColor: "#FFFFFF"
    textColor: "#000000"
    rounded: "{rounded.pill}"
    height: 54px
---

# Allot

## Overview

Allot ajuda a pessoa a proteger tempo para o que importa sem depender de força de vontade. O visual precisa passar a mesma calma: pouco elemento, muito respiro, nada pedindo atenção à toa.

A regra que organiza tudo: **a interface é preta, branca e cinza; cor significa "uma área está protegendo este tempo"**. Work é azul, Side project é laranja, Family é rosa, Study é roxo, Sleep é índigo. Se um elemento colorido não representa uma área, ele está errado.

App e landing usam a **mesma linguagem escura** (desde 28/11/2026; antes o app era claro): fundo preto, blocos grafite, texto quase branco, Inter. A tela de bloqueio nativa também é escura.

## Colors

- **`ink` sobre `bg`/`card`** é o par de leitura. `ink2` é texto secundário que ainda importa; `muted` é rótulo; `dim` só para marcas.
- **`raised`** é o fundo de botão discreto, campo e chip; **`soft`** é trilho vazio.
- **Cores de área** aparecem quando representam a área: ícone da área (sobre a própria cor a ~18%), marcas acesas, barras do Focus Budget, chip/dia/interruptor selecionados de uma área, e o preenchimento do "segurar para iniciar".
- **`danger`** é só para ações destrutivas. **`warn`/`warn-surface`** só para o aviso de bloqueio desligado.
- **Contraste** (garantido por `src/domain/__tests__/contrast.test.ts`): texto tem pelo menos 4,5:1 e ícone, 3:1.
  - Texto, inclusive placeholder e horas do mostrador: `ink`, `ink2` ou `muted`. `dim` nunca é texto nem ícone.
  - Texto ou ícone sobre cor cheia: `onColor(cor)`, que escolhe preto ou branco (preto em todas as áreas, menos Sleep). Nunca branco fixo.
  - Ícone na cor da área: `areaInk(cor)`, que clareia o Sleep. Texto pequeno não usa cor de área.

## Typography

- **App:** Inter (pacote `@expo-google-fonts/inter`). No Android o peso vem da família (`Inter_600SemiBold`), não de `fontWeight`; use `type.*` ou `font.*` de `src/theme.ts`.
- **Landing:** San Francisco em aparelhos Apple, Inter no resto.
- Capitalização normal em tudo. Títulos e números grandes com espaçamento negativo.
- Todo número que muda usa algarismos tabulares e, quando muda na frente do usuário, **rola como odômetro** (`Rolling`).
- O texto acompanha o tamanho de fonte do sistema, com teto por tamanho (`maxScale`) nos números e títulos grandes e 1,2 a 1,3× na barra de abas, na barra da folha e nos eixos. Altura de quem contém texto é `minHeight`.
- Nome digitado pela pessoa nunca empurra o resto: uma linha com reticências. Com a fonte acima de 1,15× (`useBigText`), o que fica lado a lado empilha; nos números do mostrador o teto é 1,1×.
- Horários em 24 h (`09:00`); durações como `1h 24m`.

## Layout

- **App:** cartões a 16 das bordas, 12 entre si, 18 de preenchimento. Título grande no topo de cada aba que vira título pequeno ao rolar. Barra de abas flutuante a 20 das bordas, com degradê preto por baixo.
- **Landing:** coluna central de até 1040 px, seções com 160 px de respiro (104 no celular).
- Alvos de toque de pelo menos 48 dp (`touch`); o desenho dentro pode ser menor. Exceção: os sete dias da semana dividem a largura e ficam com 44 dp em telas de 360.
- Divisórias dentro de cartão: linha fina em `line`.

## Elevation & Depth

Planos se separam por cor (cartão `card` sobre preto). Sombra só na barra de abas.

**Brilho/neon** marca o que está "aceso":
- **Marcas acesas** (dia, semana, budget, mostrador): brilho suave na cor da área. Marcas no passado não brilham.
- O ponto de "agora" e o `LiveDot` (algo rodando agora).
- **Botões não têm aura** no app (o Luiz rejeitou a onda de cores atrás do botão principal em 28/11/2026). A aura animada existe só na landing, atrás dos botões de download.
Não use brilho como decoração em mais nada.

## Shapes

- Botões, chips, stepper e barra de abas são cápsulas. Cartões 24, campos 14, folhas 32 nos cantos de cima.
- **Marcas** são a assinatura: barras finas arredondadas. O dia em 24 (app) ou 48 (landing, editor de regra) marcas; o mostrador do Today tem 96 marcas de 15 min em círculo.
- **Ícones e logo**: traço arredondado de espessura constante mais um ponto cheio (`src/ui/icons.tsx`, inclusive os das abas). A logo é um anel aberto com o ponto na abertura; o mostrador repete isso com o ponto de "agora" girando em volta. O ícone do app é a marca branca sobre preto, com o anel de 48 dp na camada adaptativa de 108 dp (o mesmo desenho serve de camada monocromática).

## Motion

Movimento confirma o que o dedo fez e mostra tempo passando; nunca decora. Tudo em `src/ui/motion.ts`.

- **Molas:** `snappy` (toques, seleção), `glide` (folhas, pílula das abas, ponto do mostrador), `roll` (dígitos).
- **Frequência manda:** o que se faz dezenas de vezes por dia quase não anima; o capricho fica no raro (onboarding, iniciar sessão, folhas).
- **Entrada:** só ao abrir o app, o conteúdo sobe 10 px com fade, escalonado 45 ms (`rise(i)`), e o mostrador gira. Trocar de aba mostra o estado final na hora (contexto `Settled`); só a pílula da barra se move.
- **Saída:** nunca `ease-in`. Folha lançada com o dedo sai com a velocidade dele; fechada por botão, 240 ms `ease-out`.
- **Nada segura a ação:** o botão principal aparece junto com a tela, mesmo que a animação em volta continue.
- **Toque:** tudo que é tocável afunda (0,97) e responde com háptico (`Press`).
- **Marcas** acendem uma após a outra (transição CSS do Reanimated com atraso por índice), na montagem e quando mudam.
- **Compromisso por segurar:** iniciar sessão e encerrar sessão cedo exigem segurar o botão; a cor enche a cápsula, o texto inverte, há tique háptico durante e confirmação no fim. Leitor de tela recebe ação simples.
- **Hápticos** (`haptic.*`): `tap`, `select`, `tick` (régua, stepper), `toggle`, `success`, `reject` (primeiro toque em apagar). No Android usam as constantes do sistema.
- **Reduzir movimento** do sistema desliga os laços (respiração do mostrador, `LiveDot`).

## Components

- **Mostrador (`Dial`):** o dia como relógio de 24 h. Marcas acesas na cor da área; o bloco que está rodando respira; sessão manual ganha arco de progresso; o ponto da logo é "agora". No centro: contagem regressiva ou "Free until".
- **Régua (`Ruler`):** escolher duração arrastando; detentes hápticos a cada 5 min; marcas incham ao passar pela agulha.
- **Cartão (`Card`):** um assunto; rótulo `muted` no topo, valor grande embaixo.
- **Botão primário:** cápsula branca com texto preto, sem aura; um por tela. **Discreto:** cápsula `raised`. **Destrutivo:** texto `danger`, apagar pede um segundo toque.
- **Chip:** neutro selecionado = branco com texto preto; chip de área selecionado = fundo da área a 20% com borda da área e ícone.
- **Interruptor (`Toggle`):** próprio, mola no botão, trilho na cor da área.
- **Stepper:** cápsula com − valor +; segurar repete acelerando; valor rola.
- **Folha (`Sheet`):** sobe com mola, arrasta para fechar. Editor: "Cancel" à esquerda, pílula "Save" à direita. `compact` para ações rápidas (Focus now).
- **Tela de bloqueio:** nativa, conforme os frames Shield e Pause em `design/allot.fig`. As barras ocupam toda a largura: têm a cor da área no trecho restante e um ponto branco marca o progresso. Título Inter 48 alinhado à esquerda, tempo restante abaixo e botão branco "Back to focus" acima da pausa, que só fica disponível após 10 s. Modo estrito tem duas linhas atravessando as barras; limite diário tem todas as barras acesas; a pausa para respirar usa as barras em onda.

## Do's and Don'ts

**Faça**

- Use cor só para representar uma área.
- Mantenha uma única ação principal por tela.
- Deixe os mockups da landing parecerem o app real, com os mesmos componentes daqui.
- Rotule com honestidade o que é agendado e o que de fato aconteceu ("Scheduled protection", não "Time saved").

**Não faça**

- Texto em degradê, brilhos soltos, vidro fosco decorativo, etiqueta pequena acima de cada título, grade de cards iguais com ícone e texto. O Luiz rejeitou tudo isso como "cara de IA".
- Efeitos ativados pela rolagem da página, menu fixo ou rolagem suave na landing.
- Fonte mono, texto todo em minúsculas, gamificação (sequências, medalhas).
- Mencionar early access, beta, "em desenvolvimento" ou a plataforma (Android/iOS) nas chamadas da landing.
- Inventar depoimentos, números de usuários ou resultados.
