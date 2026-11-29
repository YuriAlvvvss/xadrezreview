// Arquivo gerado automaticamente por scripts/sync-stockfish.mjs
// Mantém o par exato (.js + .wasm) para resolução automática de caminho no Web Worker.

const baseUrl = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export const STOCKFISH_PACKAGE_VERSION = '19.0.1';
export const STOCKFISH_VARIANT = 'lite-single';
export const STOCKFISH_SCRIPT_FILE = 'stockfish-19-lite-single.js';
export const STOCKFISH_WASM_FILE = 'stockfish-19-lite-single.wasm';

export const STOCKFISH_WORKER_URL = `${baseUrl}engine/${STOCKFISH_SCRIPT_FILE}`;
export const STOCKFISH_WASM_URL = `${baseUrl}engine/${STOCKFISH_WASM_FILE}`;
