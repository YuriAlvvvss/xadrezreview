import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Chess, DEFAULT_POSITION } from 'chess.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const VOLUMES = ['a', 'b', 'c', 'd', 'e'];
const BASE_RAW_URL = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master';
const OUTPUT_PATH = path.join(projectRoot, 'public', 'data', 'openings.json');

/**
 * Extrai a chave canônica de posição (4 primeiros campos da FEN: peças, vez, roque, en passant).
 */
function toPositionKey(fen) {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

const INITIAL_POSITION_KEY = toPositionKey(DEFAULT_POSITION);

/**
 * Regra determinística de desempate quando duas linhas dos TSVs caem na mesma FEN4:
 * 1. Nome mais curto (geralmente o nome canônico da família/variante principal)
 * 2. Menor código ECO lexicograficamente
 * 3. Menor nome lexicograficamente
 */
function shouldReplaceEntry(existing, candidate) {
  if (candidate.name.length !== existing.name.length) {
    return candidate.name.length < existing.name.length;
  }
  if (candidate.eco !== existing.eco) {
    return candidate.eco < existing.eco;
  }
  return candidate.name < existing.name;
}

async function fetchVolumeTsv(volume) {
  const url = `${BASE_RAW_URL}/${volume}.tsv`;
  const response = await fetch(url, {
    headers: { Accept: 'text/tab-separated-values, text/plain' },
  });

  if (!response.ok) {
    throw new Error(`Falha ao baixar ${url}: HTTP ${response.status}`);
  }

  return response.text();
}

function parseTsvRows(tsvText) {
  const lines = tsvText.split(/\r?\n/);
  const rows = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const parts = line.split('\t');
    if (parts.length < 3) continue;

    const [eco, name, pgn] = parts;
    if (i === 0 && eco.toLowerCase() === 'eco') continue;

    rows.push({
      eco: eco.trim(),
      name: name.trim(),
      pgn: pgn.trim(),
    });
  }

  return rows;
}

async function main() {
  const openingsMap = new Map();
  const intermediateKeys = new Set();

  let totalRows = 0;
  let skippedRows = 0;
  let collisionCount = 0;

  for (const volume of VOLUMES) {
    console.log(`[build-openings] Baixando ${volume}.tsv...`);
    const tsv = await fetchVolumeTsv(volume);
    const rows = parseTsvRows(tsv);

    for (const row of rows) {
      totalRows += 1;
      const chess = new Chess();

      try {
        chess.loadPgn(row.pgn, { strict: false });
      } catch {
        skippedRows += 1;
        continue;
      }

      const history = chess.history({ verbose: true });
      if (history.length === 0) {
        skippedRows += 1;
        continue;
      }

      // Registra todas as posições intermediárias como candidatas a bridge
      for (let i = 0; i < history.length - 1; i++) {
        const key = toPositionKey(history[i].after);
        if (key !== INITIAL_POSITION_KEY) {
          intermediateKeys.add(key);
        }
      }

      const finalKey = toPositionKey(history[history.length - 1].after);
      if (finalKey === INITIAL_POSITION_KEY) {
        continue;
      }

      const existing = openingsMap.get(finalKey);
      if (!existing) {
        openingsMap.set(finalKey, { eco: row.eco, name: row.name });
      } else {
        collisionCount += 1;
        if (shouldReplaceEntry(existing, row)) {
          openingsMap.set(finalKey, { eco: row.eco, name: row.name });
        }
      }
    }
  }

  // Ordenação determinística de chaves e bridges
  const sortedOpeningKeys = Array.from(openingsMap.keys()).sort();
  const openings = {};
  for (const key of sortedOpeningKeys) {
    const entry = openingsMap.get(key);
    openings[key] = [entry.eco, entry.name];
  }

  const bridges = Array.from(intermediateKeys)
    .filter((key) => !openingsMap.has(key))
    .sort();

  const payload = {
    version: 1,
    source: 'lichess-org/chess-openings',
    openings,
    bridges,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const serialized = JSON.stringify(payload);
  fs.writeFileSync(OUTPUT_PATH, serialized, 'utf8');

  const rawKb = (Buffer.byteLength(serialized, 'utf8') / 1024).toFixed(1);
  const gzipKb = (gzipSync(serialized).length / 1024).toFixed(1);

  console.log(
    `[build-openings] OK: ${sortedOpeningKeys.length} aberturas + ${bridges.length} bridges geradas ` +
      `(linhas lidas: ${totalRows}, ignoradas: ${skippedRows}, colisões resolvidas: ${collisionCount}).`,
  );
  console.log(`[build-openings] Arquivo: public/data/openings.json (${rawKb} KB bruto | ${gzipKb} KB gzip)`);
}

main().catch((err) => {
  console.error('[build-openings] Erro:', err);
  process.exit(1);
});
