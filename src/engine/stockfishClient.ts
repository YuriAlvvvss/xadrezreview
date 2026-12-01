import type { EngineScore } from '../types/chess';
import { STOCKFISH_WORKER_URL } from './engineAssets';
import {
  getTurnFromFen,
  mergeUciEvalSnapshot,
  normalizeScoreToWhite,
  parseBestMoveLine,
  parseUciInfoLine,
  resolveFinalPvUci,
  resolveMultiPvLines,
  updateLongestPvByFirstMove,
  updateMultiPvLineMap,
  type MultiPvLineState,
  type UciEvalSnapshot,
} from './uciParser';

export class AnalysisCancelledError extends Error {
  constructor(message = 'Análise cancelada pelo usuário.') {
    super(message);
    this.name = 'AnalysisCancelledError';
  }
}

export interface PositionEvaluation {
  score: EngineScore;
  bestMoveUci: string;
  pvUci: string[];
  depth: number;
}

export interface EvaluatePositionOptions {
  /** Callback opcional para atualizações intermediárias durante buscas interativas */
  onIntermediate?: (update: PositionEvaluation) => void;
  /** Profundidade mínima para disparar `onIntermediate` (padrão: 8) */
  minIntermediateDepth?: number;
}

interface ActiveTaskHandle {
  /** Interrompe uma busca suavemente (`stop`), drenando o `bestmove` descartado sem matar o Worker */
  softStop: () => void;
  /** Encerra imediatamente a operação e libera qualquer espera (usado em `cancel()` / `dispose()`) */
  hardCancel: () => void;
}

const INIT_TIMEOUT_MS = 20000;
const READY_TIMEOUT_MS = 15000;
const MULTIPV_RESET_TIMEOUT_MS = 3000;
const POSITION_TIMEOUT_MS = 30000;
const SOFT_STOP_TIMEOUT_MS = 600;

export class StockfishClient {
  private worker: Worker | null = null;
  private initialized = false;
  private engineName: string | null = null;
  private currentMultiPv = 1;
  private activeTask: ActiveTaskHandle | null = null;
  private queueTail: Promise<void> = Promise.resolve();

  getEngineName(): string | null {
    return this.engineName;
  }

  private createWorker(): Worker {
    if (this.worker) return this.worker;
    this.worker = new Worker(STOCKFISH_WORKER_URL);
    this.initialized = false;
    this.currentMultiPv = 1;
    return this.worker;
  }

  private terminateWorker(): void {
    const worker = this.worker;
    this.worker = null;
    this.initialized = false;
    this.currentMultiPv = 1;

    if (!worker) return;

    try {
      worker.postMessage('stop');
    } catch {
      // Ignora erro caso o worker já esteja fechado
    }
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  }

  /**
   * Interrompe suavemente a busca atual (`stop`) preservando o Web Worker aquecido.
   * A fila serializada aguarda o `bestmove` descartado (com fallback de `terminate()`
   * após 600ms) antes de despachar qualquer próximo comando UCI.
   */
  stopCurrentSearch(): void {
    this.activeTask?.softStop();
  }

  /**
   * Cancela imediatamente qualquer operação em curso com `stop` + `terminate()`,
   * liberando recursos do Web Worker sem deixar Promises órfãs.
   */
  cancel(): void {
    const task = this.activeTask;
    this.activeTask = null;
    this.terminateWorker();
    task?.hardCancel();
  }

  dispose(): void {
    this.cancel();
  }

  private enqueue<T>(
    signal: AbortSignal | undefined,
    runner: (
      resolveCaller: (value: T) => void,
      rejectCaller: (reason: unknown) => void,
    ) => Promise<void>,
  ): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(new AnalysisCancelledError());
    }

    return new Promise<T>((resolveCaller, rejectCaller) => {
      let callerSettled = false;

      const safeResolve = (value: T) => {
        if (callerSettled) return;
        callerSettled = true;
        cleanupEarlyAbort();
        resolveCaller(value);
      };

      const safeReject = (reason: unknown) => {
        if (callerSettled) return;
        callerSettled = true;
        cleanupEarlyAbort();
        rejectCaller(reason);
      };

      // Se o AbortSignal disparar enquanto a tarefa ainda espera na fila, rejeita o chamador na hora
      const onEarlyAbort = () => {
        safeReject(new AnalysisCancelledError());
      };

      const cleanupEarlyAbort = () => {
        signal?.removeEventListener('abort', onEarlyAbort);
      };

      signal?.addEventListener('abort', onEarlyAbort, { once: true });

      const execute = async () => {
        cleanupEarlyAbort();
        if (callerSettled || signal?.aborted) {
          safeReject(new AnalysisCancelledError());
          return;
        }
        try {
          await runner(safeResolve, safeReject);
        } catch (err) {
          safeReject(err);
        }
      };

      const nextTail = this.queueTail.then(execute, execute);
      this.queueTail = nextTail.then(
        () => undefined,
        () => undefined,
      );
    });
  }

  async init(signal?: AbortSignal): Promise<void> {
    return this.enqueue<void>(signal, async (resolveCaller) => {
      await this.ensureInitialized(signal);
      resolveCaller();
    });
  }

  /**
   * Reinicia o estado interno da engine antes de uma nova partida (`ucinewgame` + `isready`).
   */
  async prepareNewGame(signal?: AbortSignal): Promise<void> {
    return this.enqueue<void>(signal, async (resolveCaller) => {
      await this.ensureInitialized(signal);
      if (this.currentMultiPv !== 1) {
        await this.setMultiPvInternal(1, signal);
      }
      await this.runControlTask<void>(
        signal,
        READY_TIMEOUT_MS,
        'Tempo limite excedido aguardando readyok após ucinewgame.',
        (resolve, _reject, send) => {
          send('ucinewgame');
          send('isready');
          return (line) => {
            if (line === 'readyok') {
              resolve();
            }
          };
        },
      );
      resolveCaller();
    });
  }

  /**
   * Avalia uma posição FEN até a profundidade desejada (MultiPV 1) e retorna a pontuação
   * normalizada para a perspectiva absoluta das Brancas + bestmove + pv.
   */
  async evaluatePosition(
    fen: string,
    depth: number,
    signal?: AbortSignal,
    options?: EvaluatePositionOptions,
  ): Promise<PositionEvaluation> {
    return this.enqueue<PositionEvaluation>(signal, async (resolveCaller, rejectCaller) => {
      await this.ensureInitialized(signal);

      if (this.currentMultiPv !== 1) {
        await this.setMultiPvInternal(1, signal);
      }

      const turn = getTurnFromFen(fen);
      const minIntermediateDepth = options?.minIntermediateDepth ?? 8;
      let lastIntermediateDepth = 0;

      let bestSnapshot: UciEvalSnapshot | null = null;
      const longestPvByFirstMove = new Map<string, string[]>();

      await this.runSearchTask<PositionEvaluation>(
        fen,
        depth,
        signal,
        resolveCaller,
        rejectCaller,
        (line) => {
          const info = parseUciInfoLine(line);
          if (!info) return;

          bestSnapshot = mergeUciEvalSnapshot(bestSnapshot, info);
          updateLongestPvByFirstMove(longestPvByFirstMove, info);

          if (
            options?.onIntermediate &&
            bestSnapshot &&
            bestSnapshot.isExact &&
            bestSnapshot.depth >= minIntermediateDepth &&
            bestSnapshot.depth > lastIntermediateDepth &&
            bestSnapshot.pvUci.length > 0
          ) {
            lastIntermediateDepth = bestSnapshot.depth;
            options.onIntermediate({
              score: normalizeScoreToWhite(bestSnapshot.scoreType, bestSnapshot.scoreValue, turn),
              bestMoveUci: bestSnapshot.pvUci[0],
              pvUci: bestSnapshot.pvUci,
              depth: bestSnapshot.depth,
            });
          }
        },
        (bestMove) => {
          const score: EngineScore = bestSnapshot
            ? normalizeScoreToWhite(bestSnapshot.scoreType, bestSnapshot.scoreValue, turn)
            : { type: 'cp', value: 0 };

          const pvUci = resolveFinalPvUci(
            bestMove.bestMoveUci,
            bestMove.ponderUci,
            bestSnapshot,
            longestPvByFirstMove,
          );

          return {
            score,
            bestMoveUci: bestMove.bestMoveUci,
            pvUci,
            depth: bestSnapshot?.depth || depth,
          };
        },
      );
    });
  }

  /**
   * Avalia uma posição FEN com `MultiPV = N` (usado seletivamente para validar lances brilhantes),
   * garantindo o reset para `MultiPV = 1` + `isready` no `finally` mesmo se cancelado via `AbortSignal`.
   */
  async evaluatePositionMultiPv(
    fen: string,
    depth: number,
    multiPv: number,
    signal?: AbortSignal,
  ): Promise<PositionEvaluation[]> {
    const safeMultiPv = Math.max(1, Math.min(5, Math.floor(multiPv)));

    return this.enqueue<PositionEvaluation[]>(signal, async (resolveCaller, rejectCaller) => {
      await this.ensureInitialized(signal);

      try {
        if (this.currentMultiPv !== safeMultiPv) {
          await this.setMultiPvInternal(safeMultiPv, signal);
        }

        const turn = getTurnFromFen(fen);
        const lineMap = new Map<number, MultiPvLineState>();

        await this.runSearchTask<PositionEvaluation[]>(
          fen,
          depth,
          signal,
          resolveCaller,
          rejectCaller,
          (line) => {
            const info = parseUciInfoLine(line);
            if (!info) return;
            updateMultiPvLineMap(lineMap, info, safeMultiPv);
          },
          (bestMove) => {
            const resolved = resolveMultiPvLines(lineMap, bestMove, turn, depth, safeMultiPv);
            return resolved.map((item) => ({
              score: item.score,
              bestMoveUci: item.bestMoveUci,
              pvUci: item.pvUci,
              depth: item.depth,
            }));
          },
        );
      } finally {
        await this.resetMultiPvToOneSafe();
      }
    });
  }

  private async ensureInitialized(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      throw new AnalysisCancelledError();
    }
    if (this.worker && this.initialized) {
      return;
    }

    this.createWorker();

    await this.runControlTask<void>(
      signal,
      INIT_TIMEOUT_MS,
      'Tempo limite excedido ao inicializar o Stockfish WASM.',
      (resolve, _reject, send) => {
        send('uci');
        return (line) => {
          if (line.startsWith('id name ')) {
            this.engineName = line.slice('id name '.length).trim();
          } else if (line === 'uciok') {
            send('isready');
          } else if (line === 'readyok') {
            this.initialized = true;
            this.currentMultiPv = 1;
            resolve();
          }
        };
      },
    );
  }

  private async setMultiPvInternal(value: number, signal?: AbortSignal): Promise<void> {
    if (!this.worker || !this.initialized) {
      throw new AnalysisCancelledError();
    }
    if (this.currentMultiPv === value) {
      return;
    }

    await this.runControlTask<void>(
      signal,
      READY_TIMEOUT_MS,
      `Tempo limite excedido configurando MultiPV=${value}.`,
      (resolve, _reject, send) => {
        send(`setoption name MultiPV value ${value}`);
        send('isready');
        return (line) => {
          if (line === 'readyok') {
            this.currentMultiPv = value;
            resolve();
          }
        };
      },
    );
  }

  /**
   * Restaura `MultiPV = 1` + `isready` sem depender do `AbortSignal` já cancelado,
   * garantindo que o Worker nunca permaneça preso em MultiPV > 1.
   */
  private async resetMultiPvToOneSafe(): Promise<void> {
    if (!this.worker || !this.initialized || this.currentMultiPv === 1) {
      return;
    }

    try {
      await this.runControlTask<void>(
        undefined,
        MULTIPV_RESET_TIMEOUT_MS,
        'Tempo limite excedido restaurando MultiPV=1.',
        (resolve, _reject, send) => {
          send('setoption name MultiPV value 1');
          send('isready');
          return (line) => {
            if (line === 'readyok') {
              this.currentMultiPv = 1;
              resolve();
            }
          };
        },
      );
    } catch {
      // Se falhar ao restaurar o estado UCI, recicla o Worker para evitar estado inconsistente
      this.terminateWorker();
    }
  }

  /**
   * Executa comandos UCI de controle (`uci`, `ucinewgame`, `setoption`, `isready`).
   */
  private runControlTask<T>(
    signal: AbortSignal | undefined,
    timeoutMs: number,
    timeoutMessage: string,
    setup: (
      resolve: (value: T) => void,
      reject: (reason: unknown) => void,
      send: (cmd: string) => void,
    ) => (line: string) => void,
  ): Promise<T> {
    const worker = this.worker;
    if (!worker || signal?.aborted) {
      return Promise.reject(new AnalysisCancelledError());
    }

    return new Promise<T>((resolve, reject) => {
      let settled = false;

      const finish = (cb: () => void) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (this.activeTask === handle) {
          this.activeTask = null;
        }
        cb();
      };

      const onAbort = () => {
        finish(() => {
          this.terminateWorker();
          reject(new AnalysisCancelledError());
        });
      };

      const timer = window.setTimeout(() => {
        finish(() => {
          this.terminateWorker();
          reject(new Error(timeoutMessage));
        });
      }, timeoutMs);

      const cleanup = () => {
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (worker.onmessage === onMessage) {
          worker.onmessage = null;
        }
        if (worker.onerror === onError) {
          worker.onerror = null;
        }
      };

      const handle: ActiveTaskHandle = {
        softStop: () => onAbort(),
        hardCancel: () => finish(() => reject(new AnalysisCancelledError())),
      };
      this.activeTask = handle;

      signal?.addEventListener('abort', onAbort, { once: true });

      const send = (cmd: string) => {
        worker.postMessage(cmd);
      };

      const handleLine = setup(
        (value) => finish(() => resolve(value)),
        (reason) => finish(() => reject(reason)),
        send,
      );

      const onMessage = (event: MessageEvent<string>) => {
        if (settled) return;
        const raw = String(event.data ?? '');
        const lines = raw.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || settled) continue;
          handleLine(line);
        }
      };

      const onError = (event: ErrorEvent) => {
        finish(() => {
          this.terminateWorker();
          reject(new Error(event.message || 'Erro interno no Web Worker do Stockfish.'));
        });
      };

      worker.onmessage = onMessage;
      worker.onerror = onError;
    });
  }

  /**
   * Executa uma busca `position fen ...` + `go depth ...` com suporte a soft-stop:
   * ao cancelar, rejeita o chamador imediatamente mas aguarda o `bestmove` descartado
   * (ou fallback de `terminateWorker()` em 600ms) antes de resolver a promessa da fila.
   */
  private runSearchTask<T>(
    fen: string,
    depth: number,
    signal: AbortSignal | undefined,
    resolveCaller: (value: T) => void,
    rejectCaller: (reason: unknown) => void,
    onInfoLine: (line: string) => void,
    onBestMove: (bestMove: NonNullable<ReturnType<typeof parseBestMoveLine>>) => T,
  ): Promise<void> {
    const worker = this.worker;
    if (!worker || signal?.aborted) {
      rejectCaller(new AnalysisCancelledError());
      return Promise.resolve();
    }

    return new Promise<void>((releaseQueue) => {
      let queueReleased = false;
      let drainingAfterStop = false;
      let softStopTimer: number | null = null;

      const finishQueue = () => {
        if (queueReleased) return;
        queueReleased = true;
        cleanup();
        if (this.activeTask === handle) {
          this.activeTask = null;
        }
        releaseQueue();
      };

      const cleanup = () => {
        window.clearTimeout(searchTimer);
        if (softStopTimer !== null) {
          window.clearTimeout(softStopTimer);
          softStopTimer = null;
        }
        signal?.removeEventListener('abort', triggerSoftStop);
        if (worker.onmessage === onMessage) {
          worker.onmessage = null;
        }
        if (worker.onerror === onError) {
          worker.onerror = null;
        }
      };

      const triggerSoftStop = () => {
        if (queueReleased) return;

        // Rejeita o chamador imediatamente para manter a UI 100% responsiva
        rejectCaller(new AnalysisCancelledError());

        if (drainingAfterStop) return;
        drainingAfterStop = true;
        window.clearTimeout(searchTimer);

        if (this.worker !== worker) {
          finishQueue();
          return;
        }

        try {
          worker.postMessage('stop');
        } catch {
          this.terminateWorker();
          finishQueue();
          return;
        }

        // Fallback: se o Worker não devolver o `bestmove` em 600ms, recicla o Worker
        softStopTimer = window.setTimeout(() => {
          this.terminateWorker();
          finishQueue();
        }, SOFT_STOP_TIMEOUT_MS);
      };

      const searchTimer = window.setTimeout(() => {
        if (queueReleased || drainingAfterStop) return;
        this.terminateWorker();
        rejectCaller(new Error(`Tempo limite excedido analisando a posição (depth ${depth}).`));
        finishQueue();
      }, POSITION_TIMEOUT_MS);

      const handle: ActiveTaskHandle = {
        softStop: triggerSoftStop,
        hardCancel: () => {
          rejectCaller(new AnalysisCancelledError());
          finishQueue();
        },
      };
      this.activeTask = handle;

      signal?.addEventListener('abort', triggerSoftStop, { once: true });

      const onMessage = (event: MessageEvent<string>) => {
        if (queueReleased) return;
        const raw = String(event.data ?? '');
        const lines = raw.split(/\r?\n/);

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || queueReleased) continue;

          const bestMove = parseBestMoveLine(line);
          if (bestMove) {
            if (drainingAfterStop) {
              // `bestmove` residual consumido com sucesso — Worker pronto para o próximo comando
              finishQueue();
              return;
            }

            try {
              const result = onBestMove(bestMove);
              resolveCaller(result);
            } catch (err) {
              rejectCaller(err);
            }
            finishQueue();
            return;
          }

          if (!drainingAfterStop) {
            onInfoLine(line);
          }
        }
      };

      const onError = (event: ErrorEvent) => {
        if (queueReleased) return;
        this.terminateWorker();
        if (!drainingAfterStop) {
          rejectCaller(new Error(event.message || 'Erro interno no Web Worker do Stockfish.'));
        }
        finishQueue();
      };

      worker.onmessage = onMessage;
      worker.onerror = onError;

      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${depth}`);
    });
  }
}
