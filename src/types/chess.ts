export type GameSource = 'chesscom' | 'lichess' | 'pgn' | 'sample';

export type PieceColor = 'w' | 'b';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily' | 'unknown';

export type MoveClassification =
  | 'brilliant'  // Brilhante (!!)
  | 'book'       // Livro
  | 'best'       // Melhor
  | 'excellent'  // Excelente
  | 'good'       // Bom
  | 'inaccuracy' // Imprecisão
  | 'mistake'    // Erro
  | 'blunder';   // Capivara

/**
 * Avaliação da engine sempre normalizada na perspectiva absoluta das Brancas:
 * - cp: > 0 favorece Brancas, < 0 favorece Pretas
 * - mate: sempre != 0 (+N = Brancas dão mate em N, -N = Pretas dão mate em N)
 * - checkmate: posição terminal de xeque-mate no tabuleiro, identificando o vencedor sem ambiguidade
 * - draw: posição terminal empatada (afogamento, insuficiência material, etc.)
 */
export type EngineScore =
  | { type: 'cp'; value: number }
  | { type: 'mate'; value: number }
  | { type: 'checkmate'; winner: PieceColor }
  | { type: 'draw' };

export interface PlayerInfo {
  username: string;
  rating?: number;
}

export interface GameSummary {
  id: string;
  source: GameSource;
  url?: string;
  pgn: string;
  white: PlayerInfo;
  black: PlayerInfo;
  result: GameResult;
  termination?: string;
  timeControl: string;
  timeClass: TimeClass;
  playedAt?: string;       // ISO 8601
  eco?: string;            // Aproveitado na Fase 2
  openingName?: string;    // Quando disponível na API ou cabeçalho PGN
  /** Apelido pesquisado na importação (Chess.com/Lichess) para orientação inicial inteligente */
  importedForUsername?: string;
}

export interface OpeningInfo {
  eco: string;
  name: string;
}

export interface MoveAnalysis {
  ply: number;                     // 1, 2, 3... (0 reservado para posição inicial)
  moveNumber: number;              // 1, 1, 2, 2...
  color: PieceColor;
  san: string;                     // Ex.: "Nf3", "O-O", "Qxh7#"
  uci: string;                     // Ex.: "g1f3", "e7e8q"
  from: string;                    // Ex.: "g1"
  to: string;                      // Ex.: "f3"
  promotion?: PromotionPiece;
  fenBefore: string;
  fenAfter: string;

  evalBefore: EngineScore;         // Perspectiva Brancas
  evalAfter: EngineScore;          // Perspectiva Brancas
  whiteWinPercentBefore: number;   // 0..100 (barra e gráfico)
  whiteWinPercentAfter: number;    // 0..100
  winPercentLoss: number;          // >= 0 na perspectiva de quem jogou o lance
  moveAccuracy: number;            // 0..100
  classification: MoveClassification;

  bestMoveUci: string;             // Melhor lance recomendado pela engine em fenBefore
  bestMoveSan?: string;            // Conversão legível (ex.: "Bxf7+", "e8=Q+")
  bestMoveFrom: string;            // Origem da seta no tabuleiro
  bestMoveTo: string;              // Destino da seta no tabuleiro
  pvUci: string[];                 // Linha principal UCI validada (até 8 meios-lances)
  pvSan: string[];                 // Linha principal em SAN a partir de fenBefore (mesmo tamanho de pvUci)
  depth: number;

  // Campos da Fase 2 e preparação para Fase 3:
  isBook?: boolean;                // Fase 2
  opening?: OpeningInfo;           // Fase 2
  isBrilliant?: boolean;           // Fase 3
  secondBestEval?: EngineScore;    // Fase 3 (MultiPV para detecção de lance único/brilhante)
  coachExplanation?: string;       // Fase 3 (explicação curta estilo "Treinador" em PT-BR)
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface PlayerAnalysisSummary {
  accuracy: number;                // 0..100 (arredondado para 1 casa decimal)
  counts: ClassificationCounts;
}

export interface GameAnalysis {
  game: GameSummary;
  initialFen: string;
  initialEval: EngineScore;
  initialWhiteWinPercent: number;
  moves: MoveAnalysis[];
  white: PlayerAnalysisSummary;
  black: PlayerAnalysisSummary;
  opening?: OpeningInfo;           // Abertura mais específica identificada na partida
  depth: number;
  analyzedAt: string;
  engineName?: string;
}

export interface AnalysisProgress {
  currentPly: number;
  totalPlies: number;
  phase: 'loading-engine' | 'analyzing' | 'finalizing';
  /** Detalhe opcional da etapa atual (ex.: "Verificando lances brilhantes...") */
  detail?: string;
}

export interface ParsedMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  fenBefore: string;
  fenAfter: string;
}

export interface ParsedGame {
  initialFen: string;
  isCustomInitialFen: boolean;
  finalFen: string;
  headers: Record<string, string>;
  moves: ParsedMove[];
  totalPlies: number;
  fullMoves: number;
  isCheckmate: boolean;
  isDraw: boolean;
  checkmateWinner?: PieceColor;
}

