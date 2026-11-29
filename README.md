# XadrezReview

Analisador visual de partidas de xadrez na web — **gratuito, ilimitado, em português e 100% no navegador**.

🔗 **Produção:** [xadrezreview.tech](https://xadrezreview.tech)

---

## Propósito

Inspirado na experiência da **Revisão de Partida (Game Review)** do Chess.com, o **XadrezReview** elimina o limite diário de revisões gratuitas sem depender de backend pago, login ou banco de dados. Toda a análise roda localmente no dispositivo do jogador usando **Stockfish 19 WebAssembly** em segundo plano.

---

## Funcionalidades (Fase 1 — MVP)

- **Importação sem atrito:**
  - Busca das até 20 partidas recentes pelo apelido no **Chess.com** (com fallback automático para o penúltimo mês disponível em `/games/archives`) e no **Lichess** (`NDJSON` com `pgnInJson=true`).
  - Importação via **PGN manual** (com suporte a comentários, relógios e posições iniciais com `[FEN]`).
  - **Partidas clássicas em 1 clique** (*A Partida da Ópera — 1858* e *O Jogo do Século — 1956*) para testar imediatamente.
- **Análise local em segundo plano:**
  - Stockfish 19 WASM rodando em **Web Worker** dedicado (interface sempre responsiva), barra de progresso em tempo real (`Lance X de Y`), cancelamento limpo imediato e cache local da última análise contra `F5` acidental.
- **Tela de revisão interativa (tema escuro):**
  - Tabuleiro com orientação inicial inteligente (vira automaticamente para as Pretas quando a partida importada por apelido foi jogada de Pretas), destaque do último lance e **seta verde indicando o melhor lance** em Imprecisões, Erros e Capivaras.
  - **Barra de avaliação vertical** animada e sincronizada com o `flip`.
  - **Gráfico de vantagem clicável** com área dividida entre Brancas/Pretas e linha marcadora do lance ativo.
  - **Resumo da revisão:** Precisão (%) individual de Brancas e Pretas e contagem dos 6 níveis em PT-BR (**Melhor**, **Excelente**, **Bom**, **Imprecisão**, **Erro** e **Capivara**).
  - **Lista de lances** em duas colunas com auto-scroll contido e **atalhos de teclado** (`←`, `→`, `↑`, `↓` e `F` para virar).

---

## Stack Tecnológica

- **Front-end:** React 19, TypeScript, Vite 8, Tailwind CSS v4
- **Xadrez & Engine:** `chess.js`, `stockfish` (Stockfish 19 `lite-single` WASM), `react-chessboard` v5
- **Visualização & Ícones:** `recharts` v3, `lucide-react`
- **Hospedagem & CI/CD:** GitHub Pages + GitHub Actions com domínio customizado (`xadrezreview.tech`)

---

## Destaques de Arquitetura

1. **Stockfish WASM compatível com GitHub Pages (sem `SharedArrayBuffer`):**
   - O GitHub Pages não permite configurar headers `COOP`/`COEP`. Por isso, o projeto usa a build **single-thread `lite-single`** (~1,76 MB com NNUE enxuta) rodando em um Web Worker dedicado — funcionando de primeira em qualquer navegador (inclusive mobile/Safari) sem recarregamentos ou service workers artificiais.
   - Um script automatizado (`scripts/sync-stockfish.mjs`, executado em `postinstall`, `predev` e `prebuild`) sincroniza o par compatível `.js` + `.wasm` em `public/engine/` para garantir builds reproduzíveis no CI sem versionar binários no Git.
2. **Invariante de perspectiva e protocolo UCI robusto:**
   - Toda avaliação retornada pelo Stockfish (`cp` e `mate`) é normalizada para a **perspectiva absoluta das Brancas** na saída do parser (`uciParser.ts`), protegendo contra limites parciais (`upperbound`/`lowerbound`) e pulando a engine em posições terminais de xeque-mate ou empate.
3. **Classificação por `Win%` e Precisão (padrão Lichess):**
   - Em vez de punir quedas brutas em centipawns igualmente em posições já ganhas (`+9.0 → +7.0`), cada avaliação é convertida em **probabilidade esperada de vitória (`Win%`)** via curva logística (`k = 0.00368208`).
   - Os 6 níveis de classificação usam a perda esperada `ΔWin%`, com proteção contra ruído de horizonte (jogar o `bestmove` exato é sempre *Melhor*) e contra atraso de mate forçado.
   - A precisão global de cada jogador combina **média ponderada pela volatilidade** da partida e **média harmônica**, com guardas contra `NaN` em partidas curtas.
4. **Arquitetura pronta para as Fases 2 e 3:**
   - Camadas desacopladas (`services/`, `engine/`, `core/`, `hooks/`, `components/`) e contrato `MoveAnalysis` já preparado com `pvUci` e campos opcionais para Livro de aberturas, lances Brilhantes (`!!`) e explicações do Treinador.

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
```

> **Windows PowerShell:** caso a política de execução bloqueie `npm.ps1`, utilize `npm.cmd install`, `npm.cmd run dev` e `npm.cmd run build`.

---

## Roadmap

- **Fase 1 (MVP) — Concluída:** Importação Chess.com / Lichess / PGN, análise local via Stockfish 19 WASM em Web Worker, `Win%`, classificação dos 6 tipos, Precisão (%), tabuleiro com setas, barra de avaliação, gráfico clicável, atalhos de teclado e deploy automático em `xadrezreview.tech`.
- **Fase 2 — Leitura Tática & Aberturas:** Reconhecimento de aberturas (*Livro* / ECO), selos visuais diretamente sobre as casas do tabuleiro e exploração interativa das linhas de continuação (`pvUci`).
- **Fase 3 — Camada Didática:** Detecção de lances Brilhantes (`!!` com `MultiPV`), modo *"Tentar novamente"* nos erros/capivaras e explicações curtas em português no estilo *Treinador*.
