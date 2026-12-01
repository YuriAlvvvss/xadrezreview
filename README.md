<div align="center">

# XadrezReview

**Revisão visual e interativa de partidas de xadrez — gratuita, ilimitada, em português e 100% no navegador.**

[![Produção](https://img.shields.io/badge/produção-xadrezreview.tech-10b981?style=flat-square&logo=googlechrome&logoColor=white)](https://xadrezreview.tech)
[![React 19](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Stockfish 19 WASM](https://img.shields.io/badge/Stockfish_19-WASM_Local-16a34a?style=flat-square)](https://stockfishchess.org/)

[Acessar xadrezreview.tech](https://xadrezreview.tech) · [Funcionalidades](#funcionalidades) · [Classificação & Precisão](#sistema-de-classificação-e-precisão) · [Arquitetura](#arquitetura-e-decisões-técnicas) · [Como Rodar](#como-rodar-localmente)

</div>

---

## Visão Geral

Inspirado na experiência de **Revisão de Partida (*Game Review*)**, o **XadrezReview** elimina o limite diário de análises gratuitas sem exigir login, assinatura ou servidores de backend. Todo o processamento — da leitura do PGN à avaliação com **Stockfish 19 WebAssembly**, reconhecimento de aberturas ECO, identificação de lances **Brilhantes (`!!`)** e explicações no estilo **Treinador** — acontece localmente no dispositivo do jogador, preservando privacidade total e custo zero de infraestrutura.

| Característica | Como funciona no XadrezReview |
| :--- | :--- |
| **100% Local & Privado** | Stockfish 19 WASM em Web Worker dedicado — nenhuma partida é enviada para servidores próprios. |
| **Sem Limites ou Login** | Importe partidas do Chess.com, Lichess ou PGN quantas vezes quiser, sem criar conta. |
| **Experiência Interativa Completa** | 4 modos integrados: revisão principal, melhor linha animada, exploração livre (*"E se?"*) ao vivo e desafio *"Tentar novamente"*. |
| **Didático em PT-BR** | 8 classificações unificadas, explicações táticas determinísticas no estilo Treinador e base ECO traduzida. |
| **Compatibilidade Universal** | Build `lite-single` sem `SharedArrayBuffer` (~1,76 MB), rodando direto no GitHub Pages, desktop e mobile/Safari. |

---

## Funcionalidades

### 1. Importação sem Atrito
- **Chess.com:** busca até **20 partidas recentes** de xadrez padrão via API pública (`/games/archives`), com fallback automático para o penúltimo mês disponível, filtragem de partidas abortadas e extração de ratings, resultado, terminação traduzida e controle de tempo.
- **Lichess:** consome o stream `NDJSON` (`pgnInJson=true&opening=true&max=20`), filtrando exclusivamente a variante `standard` e descartando partidas sem lances.
- **PGN Manual:** aceita cabeçalhos opcionais, comentários, relógios e posições iniciais customizadas com `[FEN]` (normalizando `[SetUp "1"]` automaticamente).
- **Partidas Clássicas em 1 Clique:** teste imediato com *A Partida da Ópera (1858)* (Paul Morphy) e *O Jogo do Século (1956)* (Bobby Fischer).
- **Conveniências de Uso:** histórico local dos últimos **3 apelidos pesquisados** por plataforma, **orientação automática do tabuleiro** (vira para as Pretas quando o apelido pesquisado jogou de Pretas) e preservação da lista buscada ao retornar da tela de revisão.

### 2. Análise Local em Segundo Plano
- **Stockfish 19 `lite-single` WASM** executando em Web Worker dedicado (profundidade padrão **13**), mantendo a interface sempre responsiva.
- Barra de progresso em tempo real (*Inicializando engine → Lance X de Y → Verificando lances brilhantes*), cronômetro e **cancelamento limpo imediato**.
- **Curto-circuito em posições terminais** (xeque-mate e empate não consomem ciclos da engine).
- **Cache local versionado (`v3`)** em `localStorage` com validação de integridade e limpeza automática de versões legadas (`v1`/`v2`), protegendo a revisão contra `F5` acidental.

### 3. Quatro Modos Interativos de Revisão
A tela de revisão é conduzida por uma máquina de estados unificada (`ReviewMode`), coordenando destaque no tabuleiro, barra de avaliação, controles e painel de feedback:

- **Partida Principal (`main`):** navegação lance a lance, destaque das casas colorido pela classificação, **selo circular sobre a casa de destino**, seta do melhor lance em *Imprecisões*, *Erros* e *Capivaras*, barra de avaliação animada sincronizada com o `flip` e gráfico de vantagem clicável.
- **Melhor Linha com Reprodução Automática (`pv`):** botão **"Ver melhor linha"** e faixa horizontal de chips clicáveis (até 8 meios-lances em SAN), com **auto-play passo a passo** (850 ms por lance, controles *Pausar / Continuar / Repetir*), selo neutro de engine, seta translúcida para o próximo lance da variante e avaliação projetada na barra (incluindo contagem de mate ajustada por paridade de meios-lances).
- **Exploração Livre / "E se?" com Stockfish ao Vivo (`sandbox`):** mova qualquer peça diretamente no tabuleiro (arrastar e soltar ou clique-a-clique, com indicadores visuais de casas legais/capturas e **seletor inline de promoção**) a partir da partida ou de qualquer passo da PV:
  - Avalia instantaneamente suas ideias alternativas ao vivo (`depth 11`, atualizações progressivas a partir de `depth 8`, debounce de 120 ms e cache LRU em memória de **128 FENs**).
  - Classifica cada lance testado, gera explicação do Treinador, exibe seta da alternativa superior (em erros) ou da melhor resposta adversária e permite navegar pelos chips da variante ou desfazer lances.
- **Desafio "Tentar Novamente" (`retry`):** disponível em toda **Imprecisão**, **Erro** ou **Capivara**. Recua o tabuleiro para a posição imediatamente anterior ao erro (`fenBefore`), oculta a seta da resposta e desafia o jogador a encontrar uma jogada melhor:
  - Veredicto instantâneo (0 ms) ao acertar exatamente o melhor lance ou repetir o mesmo erro da partida; avaliação ao vivo para alternativas inéditas sem revelar spoilers em caso de falha.
  - Valida como acerto xeque-mate imediato ou lances classificados como *Melhor* / *Excelente* (com guarda contra desperdiçar mates curtos em até 2 lances), oferecendo *Tentar de novo*, *Mostrar resposta* (entra direto na PV) ou *Voltar à partida*.

### 4. Camada Didática: Treinador PT-BR e Aberturas ECO
- **Explicações do Treinador em Português (`coach.ts` + `tactics.ts`):** motor 100% determinístico (sem LLM nem chamadas externas) que combina o estado do tabuleiro com **SEE (*Static Exchange Evaluation*)** e inspeção da linha principal para explicar *por que* um lance foi bom ou ruim — identificando xeque-mate, afogamento, teoria de abertura, sacrifícios brilhantes, mates permitidos/perdidos/atrasados, peças penduradas ou não protegidas, táticas perdidas na PV, promoções, garfos/ataques duplos, capturas limpas vs. recapturas, roque, lances únicos e defesas de peças ameaçadas.
- **Base ECO Posicional com Transposições:** catálogo estático (`public/data/openings.json`, **3.865 aberturas + 4.117 posições intermediárias `bridges`**, ~100 KB gzip) carregado sob demanda com cache em memória (**0 KB no bundle JS inicial**). Indexa posições pelos **4 primeiros campos da FEN** (reconhecendo transposições) e traduz dinamicamente famílias e variantes para PT-BR, acompanhando a evolução da abertura no cabeçalho (desktop) e na faixa superior (mobile).

### 5. Polimento Visual, Temas e Áudio Sintetizado
- **Layout Grafite Responsivo:** no desktop (`>= 1024px`), viewport travada (`h-dvh`) sem rolagem externa, tabuleiro dimensionado dinamicamente por CSS (`--board-size`) e painel lateral unificado em 3 faixas fixas (Feedback/Treinador + Abas *Resumo* / *Lances* com `EvalChart` compartilhado e troca automática para *Lances* na primeira navegação + Controles fixos no rodapé).
- **3 Temas de Tabuleiro Persistentes:** *Verde Clássico*, *Madeira* e *Ardósia*, cada um com paleta de setas e destaques de classificação calibrados para alto contraste.
- **Sintetizador de Som via Web Audio API (`chessSounds.ts`):** zero arquivos `.mp3`/`.wav` externos. Sintetiza em tempo real **8 timbres táteis** (*movimento*, *captura*, *roque*, *promoção*, *xeque*, *xeque-mate*, *erro* e *sucesso*) com ruído filtrado, osciladores, envelopes sem estalos, compressor dinâmico, cooldown de 50 ms e botão de mudo persistido localmente.

---

## Sistema de Classificação e Precisão

### Os 8 Níveis de Classificação

| Selo | Classificação | Critério Principal | Seta do Melhor Lance |
| :---: | :--- | :--- | :---: |
| `!!` | **Brilhante** | Sacrifício material real de peça não-peão (direto ou passivo *en prise*, validado por SEE) + exclusividade confirmada em `MultiPV = 2` (`W(PV1) - W(PV2) >= 10%` com `W(PV2) < 82%`, ou mate forçado exclusivo com `W(PV2) < 90%`) | Não |
| `Livro` | **Livro** | Prefixo teórico contíguo na base ECO (com suporte a transposições e `bridges`), `ΔWin% <= 20%` e sem entregar mate forçado (`ΔWin%` efetivo = `0`) | Não |
| `★` | **Melhor** | Xeque-mate imediato, lance idêntico ao `bestmove` da engine (proteção anti-ruído de horizonte, sem atrasar mate forçado) ou `ΔWin% = 0%` | Não |
| `👍` | **Excelente** | `0% < ΔWin% <= 2%` (ou atraso de mate forçado que ainda preserva mate forçado) | Não |
| `✓` | **Bom** | `2% < ΔWin% <= 5%` | Não |
| `?!` | **Imprecisão** | `5% < ΔWin% <= 10%` | Sim |
| `?` | **Erro** | `10% < ΔWin% <= 20%` | Sim |
| `??` | **Capivara** | `ΔWin% > 20%` | Sim |

> Os selos são renderizados no canto superior direito da casa de destino em uma camada de overlay `8×8` independente (`z-30`, fora do `overflow-hidden` do tabuleiro), acompanhando o `flip` e com recuo automático nas bordas (`a8`, `h8`, `a1`, `h1`) para evitar cortes.

### Fórmulas de Avaliação e Precisão (Padrão Lichess)

1. **Conversão de Centipeões para Probabilidade de Vitória (`Win%`):**

   $$
   \mathrm{Win\%}(cp) = \frac{100}{1 + e^{-0.00368208 \cdot \mathrm{clamp}(cp,\, -10000,\, 10000)}}
   $$

   Posições de xeque-mate ou mate forçado mapeiam para `100%` / `0%`, e empates terminais para `50%`. A perda do lance ($\Delta\mathrm{Win\%} \ge 0$) é sempre calculada na perspectiva de quem moveu.

2. **Precisão por Lance (`moveAccuracy`):**

   $$
   \mathrm{Acc}(\Delta) = \mathrm{clamp}\!\left(103.1668 \cdot e^{-0.04354 \cdot \Delta} - 3.1669,\; 0,\; 100\right)
   $$

3. **Precisão Global do Jogador (`%`):**
   Combina **50% de média ponderada pela volatilidade** (desvio-padrão móvel de `Win%` das Brancas em janela adaptativa de 2 a 8 posições, com pesos em `[0.5, 12]`) e **50% de média harmônica** (com piso `1` para evitar divisão por zero em capivaras graves e guardas contra `NaN` em partidas curtas).

4. **Detecção Seletiva de Lances Brilhantes (`!!`):**
   Para preservar a fluidez no navegador, a verificação ocorre em **dois estágios**:
   - **Estágio A (zero chamadas à engine):** filtra deterministicamente até **5 candidatos** (`ply >= 6`, fora de livro, qualidade de topo, mínimo de 3 lances legais, posição competitiva `Win% >= 42%` ou sacrifício de mate `>= M2`, e sacrifício material real validado por SEE sobre capturas legais).
   - **Estágio B (`MultiPV = 2` seletivo):** reavalia apenas os candidatos filtrados (profundidade máxima **12**), confirmando que a jogada é realmente única e decisiva diante da segunda melhor alternativa.

---

## Arquitetura e Decisões Técnicas

```mermaid
flowchart LR
  subgraph Input["Importação e Dados"]
    API["Chess.com e Lichess APIs"]
    PGN["PGN Manual e Clássicas"]
    ECO["openings.json (3.865 ECO + 4.117 bridges)"]
  end

  subgraph Worker["Engine Local (Web Worker)"]
    SF["Stockfish 19 lite-single WASM (UCI Queue, Soft-Stop, MultiPV)"]
  end

  subgraph Core["Núcleo de Análise (src/core)"]
    PAR["pgnParser e pvLine"]
    EVAL["Win%, Classifier e Accuracy"]
    TAC["SEE, Tactics e Brilliant"]
    COACH["Coach Engine (PT-BR)"]
  end

  subgraph UI["Interface Interativa (React 19)"]
    MODE["ReviewMode (main, pv, sandbox, retry)"]
    LIVE["useLiveEvaluation (Debounce 120ms, LRU 128 FENs)"]
    VIEW["BoardPanel, EvalBar, EvalChart, Feedback e Web Audio"]
  end

  API --> PAR
  PGN --> PAR
  PAR --> SF
  ECO --> EVAL
  SF --> EVAL
  EVAL --> TAC
  TAC --> SF
  TAC --> COACH
  COACH --> MODE
  MODE <--> LIVE
  LIVE <--> SF
  MODE --> VIEW
```

### Principais Decisões de Engenharia

1. **Stockfish WASM compatível com GitHub Pages (sem `SharedArrayBuffer`):**
   O GitHub Pages não permite injetar headers `COOP`/`COEP`. A build `lite-single` (~1,76 MB com NNUE enxuta) roda em um Web Worker padrão em qualquer navegador moderno sem service workers artificiais nem recarregamentos. O script `scripts/sync-stockfish.mjs` (acionado em `postinstall`, `predev` e `prebuild`) sincroniza o par `.js` + `.wasm` em `public/engine/` e gera `src/engine/engineAssets.ts`, mantendo binários fora do Git com builds 100% reproduzíveis no CI.
2. **Protocolo UCI serializado com `softStop` e captura de PV à prova de TT:**
   `StockfishClient` enfileira comandos UCI com suporte a `AbortSignal` e `stopCurrentSearch()` (envia `stop` e drena o `bestmove` descartado sem matar o Worker aquecido, com fallback `terminate()` em 600 ms). `uciParser.ts` normaliza todas as pontuações para as Brancas, impede que `upperbound`/`lowerbound` sobrescrevam avaliações exatas, garante reset para `MultiPV = 1` em bloco `finally` e indexa a PV mais longa por primeiro lance (`pv[0]`) para resistir a truncamentos da *Transposition Table*.
3. **Avaliação ao vivo responsiva sem travar a UI (`useLiveEvaluation`):**
   No modo livre (*"E se?"*) e no *"Tentar novamente"*, reutiliza a mesma instância lazy do `StockfishClient` com debounce de 120 ms, guarda de geração (`requestId`), atualizações progressivas na `EvalBar` a partir de `depth >= 8`, curto-circuito síncrono para mates/empates e cache LRU em memória de 128 FENs (permitindo navegação instantânea em lances já testados).
4. **Base ECO desacoplada do bundle:**
   `scripts/build-openings.mjs` gera deterministicamente `public/data/openings.json` usando o mesmo `chess.js` da aplicação. O arquivo é carregado sob demanda em paralelo com a inicialização do Stockfish (0 KB no bundle JS inicial), com degradação graciosa em caso de falha de rede.
5. **Code Splitting e Bundle Enxuto:**
   `ReviewView` e `EvalChart` (`recharts`) são carregados via `React.lazy` + `Suspense`, mantendo a tela inicial leve e rápida, enquanto os efeitos sonoros são sintetizados integralmente pela Web Audio API sem assets estáticos adicionais.

---

## Estrutura do Projeto

```text
xadrezreview/
├── .github/workflows/
│   └── deploy.yml                   # CI/CD: build, validação de artefatos e deploy no GitHub Pages
├── public/
│   ├── data/openings.json           # Base ECO posicional (3.865 aberturas + 4.117 bridges)
│   ├── engine/                      # Binários Stockfish WASM sincronizados no install/build (gitignored)
│   ├── 404.html                     # Fallback SPA para GitHub Pages
│   ├── CNAME                        # Domínio customizado (xadrezreview.tech)
│   └── favicon.svg
├── scripts/
│   ├── build-openings.mjs           # Gera public/data/openings.json a partir do lichess-org/chess-openings
│   └── sync-stockfish.mjs           # Sincroniza stockfish-19-lite-single.{js,wasm} e gera engineAssets.ts
└── src/
    ├── components/
    │   ├── analysis/                # AnalysisProgress (progresso em tempo real e cancelamento)
    │   ├── import/                  # ImportView (abas Chess.com/Lichess/PGN, recentes, clássicas) e GameList
    │   ├── layout/                  # Header (abertura dinâmica, temas, som) e Footer
    │   └── review/                  # ReviewView, BoardPanel, EvalBar, EvalChart, MoveFeedbackCard,
    │                                # MoveList, NavigationControls, ReviewSummaryCard,
    │                                # ClassificationBadgeIcon e SquareBadgeOverlay
    ├── config/
    │   └── boardThemes.ts           # Temas Verde Clássico, Madeira e Ardósia com contraste calibrado
    ├── core/
    │   ├── accuracy.ts              # Precisão por lance, pesos de volatilidade e média harmônica
    │   ├── analyzer.ts              # Orquestração da análise completa, MultiPV seletivo e Coach
    │   ├── brilliant.ts             # Pré-filtro determinístico (Estágio A) e validação MultiPV (Estágio B)
    │   ├── classifier.ts            # Limiares de ΔWin%, guarda de livro e metadados das 8 classificações
    │   ├── coach.ts                 # Motor determinístico de explicações do Treinador em PT-BR
    │   ├── evaluation.ts            # Conversão cp → Win%, atraso de mate forçado e formatação
    │   ├── openingBook.ts           # Loader lazy + lookup posicional por FEN de 4 campos
    │   ├── openingTranslator.ts     # Tradução determinística de famílias/variantes ECO para PT-BR
    │   ├── pgnParser.ts             # Normalização, parse PGN, conversão UCI → SAN e controle de tempo
    │   ├── pvLine.ts                # Reconstrução de passos da PV e projeção de avaliação/mate
    │   └── tactics.ts               # SEE, peças penduradas, sacrifícios (direto/passivo), garfos e swing na PV
    ├── data/
    │   └── sampleGames.ts           # Partida da Ópera (1858) e O Jogo do Século (1956)
    ├── engine/
    │   ├── engineAssets.ts          # Metadados e URLs da build Stockfish (gerado automaticamente)
    │   ├── stockfishClient.ts       # Cliente Web Worker UCI com fila serializada, softStop e MultiPV
    │   └── uciParser.ts             # Parser UCI, normalização de score e cache de PV por primeiro lance
    ├── hooks/
    │   ├── useGameAnalysis.ts       # Ciclo de vida da análise e persistência em localStorage (cache v3)
    │   ├── useKeyboardNavigation.ts # Atalhos de teclado da revisão
    │   ├── useLiveEvaluation.ts     # Avaliação ao vivo (debounce, progresso depth >= 8, cache LRU 128)
    │   └── useUserPreferences.ts    # Preferências persistidas (tema, som e apelidos recentes)
    ├── services/
    │   ├── chessComService.ts       # Integração com API pública do Chess.com
    │   ├── gameImportService.ts     # Fachada unificada de importação
    │   └── lichessService.ts        # Integração NDJSON com API pública do Lichess
    ├── types/
    │   ├── chess.ts                 # Contratos de domínio (GameSummary, MoveAnalysis, GameAnalysis)
    │   └── reviewMode.ts            # Máquina de estados ReviewMode (main, pv, sandbox, retry)
    └── utils/
        └── chessSounds.ts           # Sintetizador de 8 timbres táteis via Web Audio API
```

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Front-end & Estilos** | React 19, TypeScript (`strict`), Vite 8, Tailwind CSS v4 |
| **Xadrez & Engine** | `chess.js`, `stockfish` 19 (`lite-single` WASM), `react-chessboard` v5 |
| **Visualização & Ícones** | `recharts` v3, `lucide-react` |
| **Dados & Áudio** | `lichess-org/chess-openings` (CC0 1.0), Web Audio API nativa |
| **CI/CD & Hospedagem** | GitHub Actions + GitHub Pages (`xadrezreview.tech`) |

---

## Atalhos de Teclado

Disponíveis na tela de revisão (ignorados automaticamente quando o foco está em campos de texto ou com teclas modificadoras):

| Tecla | Ação |
| :---: | :--- |
| <kbd>←</kbd> | Lance anterior (na partida, na melhor linha ou no modo livre) |
| <kbd>→</kbd> | Próximo lance (na partida, na melhor linha ou no modo livre) |
| <kbd>↑</kbd> | Ir para o início (posição inicial da partida, 1º lance da PV ou posição base do modo livre) |
| <kbd>↓</kbd> | Ir para o fim (último lance da partida, da PV ou do modo livre) |
| <kbd>F</kbd> | Virar tabuleiro (*flip*), sincronizando barra de avaliação e selos |
| <kbd>Esc</kbd> | Fecha o menu de temas/seletor de promoção ou sai dos modos *Melhor linha*, *Livre* e *Tentar novamente* |

---

## Como Rodar Localmente

**Pré-requisitos:** Node.js **22+** (ou **20.19+**) e npm.

```bash
# 1. Clonar o repositório
git clone https://github.com/YuriAlvvvss/xadrezreview.git
cd xadrezreview

# 2. Instalar dependências (sincroniza automaticamente o Stockfish WASM em public/engine/)
npm install

# 3. Iniciar o servidor de desenvolvimento
npm run dev

# 4. Gerar e testar o build de produção (simula o GitHub Pages)
npm run build
npm run preview
```

> **Windows PowerShell:** caso a política de execução bloqueie `npm.ps1`, utilize `npm.cmd install`, `npm.cmd run dev` e `npm.cmd run build`.

### Scripts Disponíveis

| Script | Descrição |
| :--- | :--- |
| `npm run dev` | Sincroniza o Stockfish WASM e sobe o servidor de desenvolvimento Vite. |
| `npm run build` | Sincroniza o Stockfish WASM, executa `tsc -b` e gera o bundle otimizado em `dist/`. |
| `npm run preview` | Sobe um servidor local servindo o conteúdo de `dist/`. |
| `npm run typecheck` | Executa verificação de tipos estrita (`tsc -b --noEmit`) sem emitir arquivos. |
| `npm run sync:engine` | Copia o par `stockfish-*-lite-single.{js,wasm}` para `public/engine/` e atualiza `src/engine/engineAssets.ts`. |
| `npm run update:openings` | Baixa os volumes `a.tsv`–`e.tsv` de `lichess-org/chess-openings` e regenera `public/data/openings.json`. |

---

## Deploy e CI/CD

O workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) publica automaticamente no GitHub Pages a cada push na branch `main` (ou sob demanda via `workflow_dispatch`):

1. Configura Node.js 22 e instala dependências com `npm ci` (disparando o `postinstall` do Stockfish WASM).
2. Executa `npm run build` (checagem TypeScript + build Vite).
3. Valida a presença e integridade dos artefatos críticos em `dist/` (`index.html`, `CNAME`, `404.html`, `favicon.svg`, `data/openings.json` e o par `engine/stockfish-*-lite-single.{js,wasm}`).
4. Faz upload e deploy do artefato em **[xadrezreview.tech](https://xadrezreview.tech)**.

---

## Evolução do Projeto

| Fase | Status | Entregas |
| :--- | :---: | :--- |
| **Fase 1 — MVP** | Concluída | Importação Chess.com / Lichess / PGN, partidas clássicas em 1 clique, análise local com Stockfish 19 WASM em Web Worker, `Win%`, classificação em PT-BR, Precisão (%), tabuleiro com setas, barra de avaliação, gráfico clicável, atalhos de teclado e deploy automático em `xadrezreview.tech`. |
| **Fase 2 — Leitura Tática & Aberturas** | Concluída | Base ECO client-side com detecção posicional por FEN de 4 campos (transposições e `bridges`), tradução PT-BR e classificação *Livro*, selos unificados em overlay `8×8` *edge-safe*, captura robusta de PV (`pvSan`) e exploração interativa da melhor continuação. |
| **Fase 3 — Camada Didática & Interatividade** | Concluída | Tema grafite com layout fixo e painel lateral unificado, 3 temas de tabuleiro, sintetizador de áudio via Web Audio API, máquina de estados `ReviewMode`, auto-play da melhor linha, detecção de lances **Brilhantes (`!!`)** com SEE + `MultiPV = 2` seletivo (cache `v3`), explicações do **Treinador em PT-BR**, **Modo Livre (*"E se?"*)** com tabuleiro interativo + Stockfish ao vivo e desafio **"Tentar novamente"** nos erros. |

---

## Créditos

- **[Stockfish](https://stockfishchess.org/)** — engine open-source de xadrez compilada para WebAssembly.
- **[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)** — catálogo de aberturas ECO disponibilizado sob licença **CC0 1.0**.
- **[chess.js](https://github.com/jhlywa/chess.js)** — validação de regras, geração de lances legais e manipulação de PGN/FEN.
- **APIs públicas do [Chess.com](https://www.chess.com/news/view/published-data-api) e do [Lichess](https://lichess.org/api)** — importação direta de partidas recentes.
