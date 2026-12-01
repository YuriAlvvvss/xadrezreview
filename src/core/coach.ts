import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type {
  EngineScore,
  MoveAnalysis,
  MoveClassification,
  OpeningInfo,
  PieceColor,
  PromotionPiece,
} from '../types/chess';
import {
  isDelayedForcedMate,
  scoreToWhiteWinPercent,
  whiteWinPercentToSide,
} from './evaluation';
import type { PvStep } from './pvLine';
import {
  analyzePvMaterialSwing,
  detectFork,
  detectSacrifice,
  evaluateSquareExchange,
  findHangingPieces,
  getOpponentColor,
  PIECE_NAMES_PT,
  PIECE_VALUES,
} from './tactics';

export type CoachContext = 'game' | 'sandbox' | 'retry-solved' | 'retry-failed';

export interface CoachMoveInput {
  fenBefore: string;
  fenAfter: string;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  color: PieceColor;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  whiteWinPercentBefore: number;
  whiteWinPercentAfter: number;
  winPercentLoss: number;
  classification: MoveClassification;
  isBrilliant?: boolean;
  secondBestEval?: EngineScore;
  bestMoveUci?: string;
  bestMoveSan?: string;
  pvUci?: readonly string[];
  pvSan?: readonly string[];
  opening?: OpeningInfo;
  /** Casa de destino do lance imediatamente anterior (evita confundir recaptura com peça solta) */
  previousMoveTo?: string;
  /** Indica se o lance imediatamente anterior foi uma captura */
  previousMoveWasCapture?: boolean;
  context?: CoachContext;
  /** Usado no modo "Tentar novamente" quando o jogador repete o mesmo lance da partida */
  isSameAsGameMove?: boolean;
}

const ERROR_CLASSIFICATIONS = new Set<MoveClassification>([
  'inaccuracy',
  'mistake',
  'blunder',
]);

function isValidSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value);
}

function isForcedMateFor(score: EngineScore, side: PieceColor): boolean {
  if (score.type !== 'mate') return false;
  return side === 'w' ? score.value > 0 : score.value < 0;
}

function formatMovesCount(n: number): string {
  const abs = Math.max(1, Math.abs(Math.round(n)));
  return abs === 1 ? '1 lance' : `${abs} lances`;
}

function isFemininePiece(piece: PieceSymbol): boolean {
  return piece === 'r' || piece === 'q';
}

function describeMaterialGain(points: number): string {
  if (points >= 8) return 'a dama';
  if (points >= 5) return 'uma torre';
  if (points >= 3) return 'uma peça';
  if (points >= 2) return 'qualidade';
  if (points >= 1) return 'um peão';
  return 'material';
}

function getSafeBestSan(input: CoachMoveInput): string | undefined {
  const candidate = input.bestMoveSan?.trim();
  if (!candidate) return undefined;
  if (candidate === input.san.trim()) return undefined;
  if (input.bestMoveUci && input.bestMoveUci.toLowerCase() === input.uci.toLowerCase()) {
    return undefined;
  }
  return candidate;
}

function getCapturedPieceBefore(
  chessBefore: Chess,
  from: Square,
  to: Square,
): PieceSymbol | null {
  const target = chessBefore.get(to);
  if (target) return target.type;
  const mover = chessBefore.get(from);
  if (mover && mover.type === 'p' && from[0] !== to[0]) {
    return 'p';
  }
  return null;
}

function generateCoreExplanation(input: CoachMoveInput): string {
  const {
    fenBefore,
    fenAfter,
    san,
    from,
    to,
    promotion,
    color,
    evalBefore,
    evalAfter,
    whiteWinPercentBefore,
    whiteWinPercentAfter,
    winPercentLoss,
    classification,
    isBrilliant,
    secondBestEval,
    pvUci,
    opening,
    previousMoveTo,
    previousMoveWasCapture,
  } = input;

  const opponent = getOpponentColor(color);
  const safeBestSan = getSafeBestSan(input);
  const sideWinBefore = whiteWinPercentToSide(whiteWinPercentBefore, color);
  const sideWinAfter = whiteWinPercentToSide(whiteWinPercentAfter, color);
  const isError = ERROR_CLASSIFICATIONS.has(classification);

  let chessBefore: Chess | null = null;
  let chessAfter: Chess | null = null;
  try {
    chessBefore = new Chess(fenBefore);
    chessAfter = new Chess(fenAfter);
  } catch {
    chessBefore = null;
    chessAfter = null;
  }

  // ── 1. Xeque-mate aplicado ────────────────────────────────────────────────────
  if (evalAfter.type === 'checkmate' && evalAfter.winner === color) {
    return `Xeque-mate! ${san} encerra a partida com perfeição.`;
  }

  // ── 2. Empate / Afogamento imediato ───────────────────────────────────────────
  if (evalAfter.type === 'draw') {
    if (chessAfter?.isStalemate()) {
      if (isError || sideWinBefore >= 70) {
        return safeBestSan
          ? `Afogamento! A posição era ganha, mas ${san} empatou (${safeBestSan} vencia).`
          : `Afogamento! A posição era ganha, mas ${san} deixou o rei sem lances.`;
      }
      return `${san} força o empate imediato por afogamento.`;
    }
    if (chessAfter?.isInsufficientMaterial()) {
      return 'A troca leva a empate imediato por material insuficiente.';
    }
    return 'O lance leva a um empate imediato na posição.';
  }

  // ── 3. Abertura / Livro ───────────────────────────────────────────────────────
  if (classification === 'book') {
    if (opening) {
      const suffix = opening.eco ? ` (${opening.eco})` : '';
      const full = `Lance teórico da ${opening.name}${suffix}.`;
      return full.length <= 105 ? full : `Teoria da ${opening.name}${suffix}.`;
    }
    return 'Lance de livro, seguindo a teoria principal da abertura.';
  }

  // ── 4. Lance Brilhante (!!) ───────────────────────────────────────────────────
  if (classification === 'brilliant' || isBrilliant) {
    const sacrifice = detectSacrifice(fenBefore, fenAfter, {
      from,
      to,
      color,
      promotion,
    });

    if (sacrifice) {
      const pieceName = PIECE_NAMES_PT[sacrifice.piece];
      if (isForcedMateFor(evalAfter, color) && evalAfter.type === 'mate') {
        return `Sacrifício brilhante de ${pieceName.bare}! ${san} força o mate em ${formatMovesCount(evalAfter.value)}.`;
      }
      if (sacrifice.kind === 'passive') {
        return `Sacrifício brilhante! Ignora ${pieceName.definite} em ${sacrifice.square} para lançar um contra-ataque decisivo.`;
      }
      return `Sacrifício brilhante de ${pieceName.bare}! A única jogada que mantém o ataque decisivo.`;
    }

    return 'Lance brilhante! Ideia tática difícil de encontrar e única para manter a vantagem.';
  }

  // ── 5. Mate permitido ao adversário (somente quando o lance foi um erro) ──────
  const opponentHadMateBefore = isForcedMateFor(evalBefore, opponent);
  const opponentHasMateAfter = isForcedMateFor(evalAfter, opponent);

  if (isError && !opponentHadMateBefore && opponentHasMateAfter && evalAfter.type === 'mate') {
    const mateText = formatMovesCount(evalAfter.value);
    return safeBestSan
      ? `Permite xeque-mate forçado em ${mateText}! Era essencial jogar ${safeBestSan}.`
      : `Permite xeque-mate forçado em ${mateText} para o adversário!`;
  }

  // Se o jogador fez um lance não-erro mas o adversário já possui mate forçado inevitável
  if (!isError && opponentHasMateAfter) {
    const isOnlyLegalMove = chessBefore ? chessBefore.moves().length === 1 : false;
    return isOnlyLegalMove
      ? 'Único lance legal na posição, mas o adversário já tem xeque-mate forçado.'
      : 'Melhor tentativa defensiva, mas o adversário já possui xeque-mate forçado.';
  }

  // ── 6. Mate perdido ou atrasado ───────────────────────────────────────────────
  const moverHadMateBefore = isForcedMateFor(evalBefore, color);
  const moverHasMateAfter = isForcedMateFor(evalAfter, color);

  if (moverHadMateBefore && evalBefore.type === 'mate') {
    if (!moverHasMateAfter) {
      const mateText = formatMovesCount(evalBefore.value);
      return safeBestSan
        ? `Deixou escapar um mate forçado em ${mateText} com ${safeBestSan}.`
        : `Deixou escapar um xeque-mate forçado em ${mateText}.`;
    }
    if (isDelayedForcedMate(evalBefore, evalAfter, color)) {
      return safeBestSan
        ? `Mantém o mate forçado, mas ${safeBestSan} finalizava mais rápido.`
        : 'Mantém o mate forçado, mas existia um caminho mais curto.';
    }
  }

  // ── 7. Peça pendurada ou não salva (erros: Imprecisão / Erro / Capivara) ──────
  if (isError && chessBefore && chessAfter && isValidSquare(to)) {
    const hangingBefore = findHangingPieces(chessBefore, color);
    const hangingAfter = findHangingPieces(chessAfter, color);

    const beforeBySquare = new Map(hangingBefore.map((item) => [item.square, item]));

    // Prioriza peças realmente perdidas conforme a gravidade da perda de Win%
    const relevantHanging = hangingAfter.filter((item) => {
      if (item.pieceValue >= 3) {
        return item.defenderNetDelta <= -2 && (winPercentLoss >= 8 || classification !== 'inaccuracy');
      }
      return item.isUndefended && winPercentLoss >= 6;
    });

    const worst = relevantHanging[0];
    if (worst) {
      const pieceName = PIECE_NAMES_PT[worst.piece];
      const fem = isFemininePiece(worst.piece);
      const prevEntry = beforeBySquare.get(worst.square);

      // 7a: a própria peça movida caiu em casa vulnerável
      if (worst.square === to) {
        return safeBestSan
          ? `Deixa ${pieceName.definite} em ${worst.square} vulnerável à captura. Melhor era ${safeBestSan}.`
          : `Coloca ${pieceName.definite} em ${worst.square} em uma casa vulnerável à captura.`;
      }

      // 7b: peça já ameaçada antes que deixou de ser protegida
      if (prevEntry && prevEntry.defenderNetDelta <= -2 && worst.pieceValue >= 3) {
        const adj = fem ? 'ameaçada' : 'ameaçado';
        return safeBestSan
          ? `Não protegeu ${pieceName.definite} ${adj} em ${worst.square}. ${safeBestSan} resolvia a ameaça.`
          : `Deixou de proteger ${pieceName.definite} que já estava sob ataque em ${worst.square}.`;
      }

      // 7c: peça ficou exposta / sem defesa após o lance atual
      return safeBestSan
        ? `Deixa ${pieceName.definite} em ${worst.square} sem defesa. ${safeBestSan} protegia melhor a posição.`
        : `Deixa ${pieceName.definite} em ${worst.square} sem defesa após o lance.`;
    }
  }

  // ── 8. Tática ou captura perdida na PV (erros) ────────────────────────────────
  if (isError) {
    if (safeBestSan && pvUci && pvUci.length > 0) {
      const swing = analyzePvMaterialSwing(fenBefore, pvUci, color, 6);
      if (swing) {
        if (swing.deliversMate) {
          return `Perdeu um ataque decisivo: ${safeBestSan} levava ao xeque-mate.`;
        }
        if (
          swing.firstMoveCapturePiece &&
          swing.firstMoveCaptureSquare &&
          swing.firstMoveCaptureWasUndefended &&
          PIECE_VALUES[swing.firstMoveCapturePiece] >= 3
        ) {
          const capName = PIECE_NAMES_PT[swing.firstMoveCapturePiece];
          return `Perdeu a chance de capturar ${capName.definite} sem defesa em ${swing.firstMoveCaptureSquare} com ${safeBestSan}.`;
        }
        if (swing.netMaterialGain >= 2) {
          return `Deixou passar uma tática com ${safeBestSan} que ganhava ${describeMaterialGain(swing.netMaterialGain)}.`;
        }
        if (
          swing.netMaterialGain >= 1 &&
          swing.firstMoveCapturePiece === 'p' &&
          swing.firstMoveCaptureSquare &&
          swing.firstMoveCaptureWasUndefended
        ) {
          return `Perdeu a chance de ganhar um peão livre em ${swing.firstMoveCaptureSquare} com ${safeBestSan}.`;
        }
      }
    }

    if (classification === 'blunder') {
      if (sideWinBefore >= 45 && sideWinAfter < 35) {
        return safeBestSan
          ? `Erro grave que entrega a vantagem ao adversário. ${safeBestSan} mantinha a posição firme.`
          : 'Erro grave que vira o jogo de forma decisiva a favor do adversário.';
      }
      return safeBestSan
        ? `Erro grave que compromete a posição. ${safeBestSan} oferecia bem mais resistência.`
        : 'Erro grave que compromete decisivamente a posição.';
    }

    if (classification === 'mistake') {
      return safeBestSan
        ? `Enfraquece a posição e cede iniciativa ao adversário. ${safeBestSan} era mais preciso.`
        : 'Enfraquece a posição e cede iniciativa ao adversário.';
    }

    // inaccuracy
    return safeBestSan
      ? `Imprecisão leve — ${safeBestSan} mantinha uma posição mais ativa.`
      : 'Imprecisão leve que reduz um pouco a atividade das peças.';
  }

  // ── 9. Golpes táticos e recursos positivos (Melhor / Excelente / Bom) ─────────
  if (
    chessBefore &&
    chessAfter &&
    isValidSquare(from) &&
    isValidSquare(to) &&
    sideWinAfter >= 20
  ) {
    // 9a: Promoção
    if (promotion || san.includes('=')) {
      const promoPiece: PieceSymbol = promotion ?? 'q';
      return `Promove o peão em ${to} para ${PIECE_NAMES_PT[promoPiece].bare}, criando grande vantagem material.`;
    }

    // 9b: Garfo / ataque duplo
    const fork = detectFork(chessAfter, to, color);
    if (fork) {
      if (fork.includesKing) {
        return `Ataque duplo com xeque! ${san} pressiona o rei e ameaça ganhar material.`;
      }
      return sideWinAfter >= 40
        ? `Golpe tático! ${san} aplica um ataque duplo sobre peças adversárias.`
        : `Contra-ataque tático! ${san} cria um ataque duplo para reagir na posição.`;
    }

    // 9c: Captura de peça indefesa ou ganho material limpo (evitando confundir com recaptura imediata)
    const captured = getCapturedPieceBefore(chessBefore, from, to);
    const movedPiece = chessAfter.get(to);
    const isImmediateRecapture = Boolean(previousMoveWasCapture && previousMoveTo === to);

    if (captured && movedPiece && PIECE_VALUES[captured] >= 3) {
      const wasUndefended = chessBefore.attackers(to, opponent).length === 0;
      const exchangeAfter = evaluateSquareExchange(chessAfter, to, color);
      const netGainAfterRecapture = PIECE_VALUES[captured] + exchangeAfter.defenderNetDelta;

      if (isImmediateRecapture) {
        if (sideWinAfter >= 38 && sideWinAfter <= 62) {
          return `Recaptura ${PIECE_NAMES_PT[captured].definite} em ${to}, mantendo o equilíbrio material.`;
        }
      } else {
        if (wasUndefended && netGainAfterRecapture >= 2) {
          return `Aproveita ${PIECE_NAMES_PT[captured].definite} sem defesa em ${to}, ganhando material limpo.`;
        }
        if (PIECE_VALUES[captured] > PIECE_VALUES[movedPiece.type] && netGainAfterRecapture >= 2) {
          return `Captura vantajosa em ${to}, ganhando ${PIECE_NAMES_PT[captured].definite}.`;
        }
      }
    }

    // 9d: Roque
    if (san.startsWith('O-O-O') || san.startsWith('0-0-0')) {
      return 'Faz o grande roque, protegendo o rei e ativando a torre central.';
    }
    if (san.startsWith('O-O') || san.startsWith('0-0')) {
      return 'Coloca o rei em segurança com o roque e ativa a torre.';
    }

    // 9e: Lance único forte (quando secondBestEval existe com grande margem)
    if (secondBestEval && classification === 'best') {
      const winSecond = whiteWinPercentToSide(scoreToWhiteWinPercent(secondBestEval), color);
      if (sideWinAfter - winSecond >= 10) {
        return 'Único lance forte da posição — qualquer alternativa cedia a vantagem.';
      }
    }

    // 9f: Xeque ofensivo em posição vantajosa (priorizado sobre recuo defensivo)
    if (san.includes('+') && sideWinAfter >= 65 && classification !== 'good') {
      return 'Xeque preciso que mantém a iniciativa e limita as respostas do adversário.';
    }

    // 9g: Salvou peça ameaçada
    if (movedPiece && PIECE_VALUES[movedPiece.type] >= 3) {
      const hangingBefore = findHangingPieces(chessBefore, color);
      const wasThreatened = hangingBefore.some(
        (item) => item.square === from && item.defenderNetDelta <= -2,
      );
      if (wasThreatened) {
        const exchangeAfter = evaluateSquareExchange(chessAfter, to, color);
        if (exchangeAfter.defenderNetDelta === 0) {
          return `Coloca ${PIECE_NAMES_PT[movedPiece.type].definite} em segurança, neutralizando a ameaça adversária.`;
        }
      }
    }

    // 9h: Xeque preciso em lance Melhor
    if (san.includes('+') && classification === 'best') {
      return 'Xeque preciso que mantém a iniciativa e limita as respostas do adversário.';
    }
  }

  // ── 10. Fallback posicional calibrado por avaliação e classificação ───────────
  if (classification === 'best') {
    if (sideWinAfter >= 80) return 'Lance exato que mantém a vantagem decisiva sob controle.';
    if (sideWinAfter >= 62) return 'Melhor jogada da posição, consolidando a vantagem e a iniciativa.';
    if (sideWinAfter >= 38) return 'Melhor lance disponível, mantendo a posição bem equilibrada.';
    return 'Melhor defesa da posição, encontrando a resistência mais firme.';
  }

  if (classification === 'excellent') {
    if (sideWinAfter >= 80) return 'Excelente continuação, mantendo o domínio completo da partida.';
    if (sideWinAfter >= 62) return 'Lance excelente que preserva a vantagem e mantém a pressão.';
    if (sideWinAfter >= 38) return 'Lance excelente e sólido, mantendo o equilíbrio na posição.';
    return 'Boa escolha defensiva, segurando a posição sob pressão.';
  }

  // good
  if (sideWinAfter >= 65) return 'Lance sólido que conserva a vantagem na posição.';
  if (sideWinAfter >= 38) return 'Lance sólido e seguro, mantendo a posição jogável.';
  return 'Lance aceitável, mantendo a defesa ativa numa posição difícil.';
}

/**
 * Gera uma explicação curta, determinística e natural em PT-BR no estilo "Treinador"
 * para lances da partida principal, do modo Livre ("E se?") e do modo "Tentar novamente".
 */
export function generateCoachExplanation(input: CoachMoveInput): string {
  const core = generateCoreExplanation(input);

  if (input.context === 'retry-failed') {
    if (input.isSameAsGameMove) {
      return `Esse foi o mesmo lance da partida. ${core}`;
    }
    if (input.classification === 'good') {
      return `Lance jogável, mas ainda há uma opção mais precisa nesta posição. Tente encontrar a melhor continuação.`;
    }
    if (
      input.classification === 'excellent' &&
      isDelayedForcedMate(input.evalBefore, input.evalAfter, input.color)
    ) {
      return `Ainda mantém vantagem decisiva, mas existe um xeque-mate mais rápido! Tente encontrar a finalização direta.`;
    }
    return core;
  }

  if (input.context === 'retry-solved') {
    if (input.evalAfter.type === 'checkmate' && input.evalAfter.winner === input.color) {
      return `Mandou bem! ${core}`;
    }
    return input.classification === 'best'
      ? `Excelente visão! ${input.san} é o melhor lance da posição.`
      : `Boa escolha! ${input.san} corrige o erro e mantém a posição firme.`;
  }

  return core;
}

/**
 * Gera uma frase contextual curta para a Linha 2 do MoveFeedbackCard durante o modo PV,
 * mantendo altura constante e orientando o jogador sobre o lance da continuação exibida.
 */
export function generatePvStepExplanation(
  step: PvStep,
  anchorMove: MoveAnalysis,
  stepIndex: number,
  totalSteps: number,
): string {
  if (step.isCheckmate) {
    return `A melhor linha culmina em xeque-mate com ${step.san}.`;
  }
  if (step.isDraw) {
    return 'A continuação da engine leva a uma posição de empate.';
  }

  let capturedPiece: PieceSymbol | null = null;
  try {
    const chessBefore = new Chess(step.fenBefore);
    if (isValidSquare(step.from) && isValidSquare(step.to)) {
      capturedPiece = getCapturedPieceBefore(chessBefore, step.from, step.to);
    }
  } catch {
    capturedPiece = null;
  }

  const playedMatchesTop =
    stepIndex === 0 && anchorMove.uci.toLowerCase() === step.uci.toLowerCase();

  if (stepIndex === 0 && !playedMatchesTop) {
    if (step.promotion) {
      return `Em vez de ${anchorMove.san}, ${step.san} promovia o peão com grande vantagem.`;
    }
    if (capturedPiece && PIECE_VALUES[capturedPiece] >= 3) {
      return `Em vez de ${anchorMove.san}, ${step.san} capturava ${PIECE_NAMES_PT[capturedPiece].definite} em ${step.to}.`;
    }
    if (step.san.includes('+')) {
      return `Em vez de ${anchorMove.san}, o xeque ${step.san} mantinha a iniciativa.`;
    }
    if (step.san.startsWith('O-O')) {
      return `Em vez de ${anchorMove.san}, o roque protegia o rei e ativava a torre.`;
    }
    return `Em vez de ${anchorMove.san}, ${step.san} era a continuação mais precisa.`;
  }

  if (step.promotion) {
    return `Promove o peão em ${step.to} para ${PIECE_NAMES_PT[step.promotion].bare} na sequência principal.`;
  }
  if (step.san.includes('+')) {
    return `Segue com o xeque ${step.san}, forçando a resposta adversária.`;
  }
  if (capturedPiece) {
    return `Captura ${PIECE_NAMES_PT[capturedPiece].definite} em ${step.to} na continuação principal.`;
  }
  if (step.san.startsWith('O-O')) {
    return 'Protege o rei com o roque e completa o desenvolvimento na linha ideal.';
  }

  return `Lance ${stepIndex + 1} de ${totalSteps} da melhor continuação calculada pela engine.`;
}
