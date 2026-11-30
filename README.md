# XadrezReview

Analisador visual de partidas de xadrez na web — **gratuito, ilimitado, em português e 100% no navegador**.

🔗 **Produção:** [xadrezreview.tech](https://xadrezreview.tech)

---

## Propósito

Inspirado na experiência da **Revisão de Partida (Game Review)** do Chess.com, o **XadrezReview** elimina o limite diário de revisões gratuitas sem depender de backend pago, login ou banco de dados. Toda a análise roda localmente no dispositivo do jogador usando **Stockfish 19 WebAssembly** em segundo plano.

---

## Funcionalidades

### Fase 1 — MVP
- **Importação sem atrito:**
  - Busca das até 20 partidas recentes pelo apelido no **Chess.com** (com fallback automático para o penúltimo mês disponível em `/games/archives`) e no **Lichess** (`NDJSON` com `pgnInJson=true`).
  - Importação via **PGN manual** (com suporte a comentários, relógios e posições iniciais com `[FEN]`).
  - **Partidas clássicas em 1 clique** (*A Partida da Ópera — 1858* e *O Jogo do Século — 1956*) para testar imediatamente.
- **Análise local em segundo plano:**
  - Stockfish 19 WASM rodando em **Web Worker** dedicado (interface sempre responsiva), barra de progresso em tempo real (`Lance X de Y`), cancelamento limpo imediato e cache local da última análise (`v2`) contra `F5` acidental.
- **Tela de revisão interativa (tema escuro):**
  - Tabuleiro com orientação inicial inteligente (vira automaticamente para as Pretas quando a partida importada por apelido foi jogada de Pretas), destaque do último lance e **seta verde indicando o melhor lance** em Imprecisões, Erros e Capivaras.
  - **Barra de avaliação vertical** animada e sincronizada com o `flip`.
  - **Gráfico de vantagem clicável** com área dividida entre Brancas/Pretas, tooltip detalhado e linha marcadora do lance ativo.
  - **Lista de lances** em duas colunas com auto-scroll contido e **atalhos de teclado** (`←`, `→`, `↑`, `↓`, `F` para virar e `Esc` para sair da continuação).

### Fase 2 — Leitura Tática & Aberturas
- **Reconhecimento de aberturas ECO 100% client-side e classificação `Livro`:**
  - Base estática (`public/data/openings.json`, ~100 KB gzip, derivada de [`lichess-org/chess-openings`](https://github.com/lichess-org/chess-openings) sob licença CC0) carregada sob demanda com cache em memória (0 KB no bundle JS inicial).
  - Detecção por posição usando os **4 primeiros campos da FEN** (peças, vez, roque e en passant), reconhecendo aberturas inclusive por **transposição** e preservando linhas profundas contínuas via posições intermediárias (`bridges`).
  - Classificação **Livro (`book`)** aplicada aos lances teóricos consecutivos no início da partida (com saída definitiva ao deixar o livro, guarda contra gafes/mates forçados e `ΔWin% = 0` sem penalizar a Precisão), enquanto o Stockfish segue avaliando todas as posições para manter barra e gráfico contínuos.
  - Exibição dinâmica do código **ECO + nome traduzido para PT-BR** acompanhando a evolução da abertura no desktop e no mobile.
- **Selos visuais sobre as casas e ícones unificados (7 classificações):**
  - Selo circular no canto superior direito da casa de destino (`move.to`) via overlay 8×8 independente (`z-30`, fora do `overflow-hidden` do tabuleiro), acompanhando o `flip`, com recuo automático nas bordas (`h8`/`a8`/`h1`/`a1`) e oculto na posição inicial (`ply === 0`).
  - Ícones unificados para os **7 níveis** em PT-BR (**Livro**, **Melhor**, **Excelente**, **Bom**, **Imprecisão**, **Erro** e **Capivara**) aplicados no tabuleiro, resumo da revisão, lista de lances, tooltip do gráfico e faixa de feedback.
- **Exploração interativa de continuações ("Ver melhor linha"):**
  - Captura protegida da linha principal (`pvUci`, até 8 meios-lances) contra cortes de *Transposition Table* e conversão validada para `pvSan` a partir de `fenBefore`.
  - Botão **"Ver melhor linha"** e **chips clicáveis** diretamente na faixa do lance para entrar no modo explícito de exploração (*"Explorando melhor continuação"* + botão *"Voltar à partida"*), com destaque em esmeralda/ciano no tabuleiro, selo neutro de engine, seta translúcida para o próximo lance da variante e avaliação projetada na `EvalBar` (incluindo contagem de mate ajustada por paridade de meios-lances e finais de mate/empate).
  - Navegação passo a passo por botões, cliques nos chips ou setas (`←`/`→`/`↑`/`↓`), `flip` preservado (`F`) e saída imediata sem perda de contexto via `Esc`, *"Voltar à partida"*, `MoveList` ou `EvalChart`.

---

## Stack Tecnológica

- **Front-end:** React 19, TypeScript, Vite 8, Tailwind CSS v4
- **Xadrez & Engine:** `chess.js`, `stockfish` (Stockfish 19 `lite-single` WASM), `react-chessboard` v5
- **Visualização & Ícones:** `recharts` v3, `lucide-react`
- **Dados de Aberturas:** `lichess-org/chess-openings` (CC0 1.0) compilado em `public/data/openings.json`
- **Hospedagem & CI/CD:** GitHub Pages + GitHub Actions com domínio customizado (`xadrezreview.tech`)

---

## Destaques de Arquitetura

1. **Stockfish WASM compatível com GitHub Pages (sem `SharedArrayBuffer`):**
   - O GitHub Pages não permite configurar headers `COOP`/`COEP`. Por isso, o projeto usa a build **single-thread `lite-single`** (~1,76 MB com NNUE enxuta) rodando em um Web Worker dedicado — funcionando de primeira em qualquer navegador (inclusive mobile/Safari) sem recarregamentos ou service workers artificiais.
   - Um script automatizado (`scripts/sync-stockfish.mjs`, executado em `postinstall`, `predev` e `prebuild`) sincroniza o par compatível `.js` + `.wasm` em `public/engine/` para garantir builds reproduzíveis no CI sem versionar binários no Git.
2. **Protocolo UCI robusto e captura confiável de PV:**
   - Toda avaliação retornada pelo Stockfish (`cp` e `mate`) é normalizada para a **perspectiva absoluta das Brancas** em `uciParser.ts`, protegendo contra limites parciais (`upperbound`/`lowerbound`) e pulando a engine em posições terminais.
   - A captura de PV indexa linhas exatas pelo primeiro lance (`pv[0]`) para resistir a truncamentos de *Transposition Table* sem dessincronia com o `bestmove` final, validando e convertendo até 8 meios-lances em `pvLine.ts`.
3. **Base ECO posicional desacoplada do bundle:**
   - `scripts/build-openings.mjs` (`npm run update:openings`) gera deterministicamente `public/data/openings.json` com o mesmo `chess.js` da aplicação, mapeando 3.865 aberturas + 4.117 posições intermediárias (`bridges`) por FEN de 4 campos e tradução leve em runtime (`openingTranslator.ts`).
4. **Classificação por `Win%`, `Livro` e Precisão (padrão Lichess):**
   - Cada avaliação é convertida em **probabilidade esperada de vitória (`Win%`)** via curva logística (`k = 0.00368208`).
   - Os 7 níveis combinam o livro ECO contíguo (com `ΔWin% = 0` e guarda anti-capivara/mate) e os limiares calibrados de `ΔWin%`, com proteção contra ruído de horizonte e atraso de mate forçado.
   - A precisão global combina **média ponderada pela volatilidade** e **média harmônica**, com guardas contra `NaN` em partidas curtas.
5. **Arquitetura pronta para a Fase 3:**
   - Camadas desacopladas (`services/`, `engine/`, `core/`, `hooks/`, `components/`) e contrato `MoveAnalysis` já preparado para lances Brilhantes (`!!` com `MultiPV`) e explicações curtas no estilo *Treinador*.

---

## Como Rodar Localmente

**Pré-requisitos:** Node.js 22+ (ou 20.19+) e npm.

```bash
# 1. Instalar dependências (sincroniza automaticamente o Stockfish WASM em public/engine/)
npm install

# 2. Subir o servidor de desenvolvimento
npm run dev

# 3. Gerar e testar o build de produção (simula o GitHub Pages)
npm run build
npm run preview

# Opcional: regenerar public/data/openings.json a partir do lichess-org/chess-openings
npm run update:openings
```

> **Windows PowerShell:** caso a política de execução bloqueie `npm.ps1`, utilize `npm.cmd install`, `npm.cmd run dev` e `npm.cmd run build`.

---

## Roadmap

- **Fase 1 (MVP) — Concluída:** Importação Chess.com / Lichess / PGN, análise local via Stockfish 19 WASM em Web Worker, `Win%`, classificação em PT-BR, Precisão (%), tabuleiro com setas, barra de avaliação, gráfico clicável, atalhos de teclado e deploy automático em `xadrezreview.tech`.
- **Fase 2 (Leitura Tática & Aberturas) — Concluída:** Base ECO client-side com detecção por posição/transposições (`bridges`), tradução PT-BR e classificação *Livro*, selos visuais unificados sobre as casas (overlay 8×8 edge-safe), captura robusta de PV (`pvSan`) e exploração interativa de continuações (*"Ver melhor linha"*).
- **Fase 3 — Camada Didática:** Detecção de lances Brilhantes (`!!` com `MultiPV`), modo *"Tentar novamente"* nos erros/capivaras e explicações curtas em português no estilo *Treinador*.
