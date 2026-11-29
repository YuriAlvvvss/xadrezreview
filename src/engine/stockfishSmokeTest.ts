import { STOCKFISH_WORKER_URL } from './engineAssets';

export interface SmokeTestLogEntry {
  id: number;
  direction: 'in' | 'out' | 'sys';
  text: string;
  timestampMs: number;
}

export interface SmokeTestResult {
  engineName: string | null;
  uciOk: boolean;
  readyOk: boolean;
  bestMove: string | null;
  initDurationMs: number | null;
  searchDurationMs: number | null;
}

export interface SmokeTestController {
  runHandshake: () => Promise<SmokeTestResult>;
  runQuickSearch: (depth?: number) => Promise<string>;
  terminate: () => void;
}

export function createStockfishSmokeTest(
  onLog: (entry: SmokeTestLogEntry) => void,
): SmokeTestController {
  let worker: Worker | null = null;
  let seq = 0;
  const startedAt = performance.now();

  const log = (direction: SmokeTestLogEntry['direction'], text: string) => {
    onLog({
      id: ++seq,
      direction,
      text,
      timestampMs: Math.round(performance.now() - startedAt),
    });
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    log('sys', `Criando Web Worker: ${STOCKFISH_WORKER_URL}`);
    worker = new Worker(STOCKFISH_WORKER_URL);
    return worker;
  };

  const send = (w: Worker, command: string) => {
    log('out', command);
    w.postMessage(command);
  };

  const terminate = () => {
    if (worker) {
      worker.terminate();
      worker = null;
      log('sys', 'Web Worker encerrado (terminate).');
    }
  };

  const runHandshake = (): Promise<SmokeTestResult> => {
    return new Promise((resolve, reject) => {
      terminate();
      const t0 = performance.now();
      const w = ensureWorker();

      let engineName: string | null = null;
      let uciOk = false;
      let readyOk = false;
      let settled = false;

      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('Tempo limite excedido aguardando uciok/readyok do Stockfish.'));
      }, 15000);

      const cleanupListeners = () => {
        window.clearTimeout(timeout);
        w.onmessage = null;
        w.onerror = null;
      };

      w.onerror = (event) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        const message = event.message || 'Falha ao carregar o Web Worker do Stockfish.';
        log('sys', `Erro no Worker: ${message}`);
        reject(new Error(message));
      };

      w.onmessage = (event: MessageEvent<string>) => {
        const line = String(event.data ?? '').trim();
        if (!line) return;
        log('in', line);

        if (line.startsWith('id name ')) {
          engineName = line.slice('id name '.length).trim();
        } else if (line === 'uciok') {
          uciOk = true;
          send(w, 'isready');
        } else if (line === 'readyok') {
          readyOk = true;
          if (!settled) {
            settled = true;
            cleanupListeners();
            resolve({
              engineName,
              uciOk,
              readyOk,
              bestMove: null,
              initDurationMs: Math.round(performance.now() - t0),
              searchDurationMs: null,
            });
          }
        }
      };

      send(w, 'uci');
    });
  };

  const runQuickSearch = (depth = 12): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!worker) {
        reject(new Error('Inicialize a engine (uci/isready) antes de rodar a busca.'));
        return;
      }

      const w = worker;
      let settled = false;

      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`Tempo limite excedido aguardando bestmove em depth ${depth}.`));
      }, 20000);

      const cleanupListeners = () => {
        window.clearTimeout(timeout);
        w.onmessage = null;
        w.onerror = null;
      };

      w.onerror = (event) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        reject(new Error(event.message || 'Erro durante a busca do Stockfish.'));
      };

      w.onmessage = (event: MessageEvent<string>) => {
        const line = String(event.data ?? '').trim();
        if (!line) return;
        log('in', line);

        if (line.startsWith('bestmove ')) {
          const bestMove = line.split(/\s+/)[1] ?? '';
          if (!settled) {
            settled = true;
            cleanupListeners();
            resolve(bestMove);
          }
        }
      };

      send(w, 'ucinewgame');
      send(w, 'position startpos');
      send(w, `go depth ${depth}`);
    });
  };

  return {
    runHandshake,
    runQuickSearch,
    terminate,
  };
}
