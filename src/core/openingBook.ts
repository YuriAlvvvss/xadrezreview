import type { OpeningInfo } from '../types/chess';
import { translateOpeningName } from './openingTranslator';

interface RawOpeningsPayload {
  version?: number;
  openings?: Record<string, [string, string]>;
  bridges?: string[];
}

export interface OpeningBook {
  readonly size: number;
  lookupOpening: (positionKey: string) => OpeningInfo | undefined;
  isBookPosition: (positionKey: string) => boolean;
}

const baseUrl = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export const OPENINGS_DATA_URL = `${baseUrl}data/openings.json`;

/**
 * Normaliza uma FEN para a chave posicional de 4 campos
 * (peças, vez, direitos de roque e casa en passant), permitindo detectar transposições.
 */
export function toPositionKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

export const EMPTY_OPENING_BOOK: OpeningBook = {
  size: 0,
  lookupOpening: () => undefined,
  isBookPosition: () => false,
};

function createOpeningBook(payload: RawOpeningsPayload): OpeningBook {
  const rawOpenings = payload.openings ?? {};
  const openingsMap = new Map<string, OpeningInfo>();

  for (const [key, entry] of Object.entries(rawOpenings)) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [eco, rawName] = entry;
    if (typeof eco !== 'string' || typeof rawName !== 'string') continue;

    openingsMap.set(key, {
      eco,
      name: translateOpeningName(rawName),
    });
  }

  const bridgesSet = new Set<string>(
    Array.isArray(payload.bridges)
      ? payload.bridges.filter((item): item is string => typeof item === 'string')
      : [],
  );

  return {
    size: openingsMap.size,
    lookupOpening: (positionKey: string) => openingsMap.get(positionKey),
    isBookPosition: (positionKey: string) =>
      openingsMap.has(positionKey) || bridgesSet.has(positionKey),
  };
}

let cachedBook: OpeningBook | null = null;
let inflightLoad: Promise<OpeningBook> | null = null;

/**
 * Carrega a base estática de aberturas ECO (`public/data/openings.json`) sob demanda
 * com cache singleton em memória. Em caso de falha de rede, degrada graciosamente para
 * um livro vazio sem quebrar a análise nem fixar o erro em cache.
 */
export async function loadOpeningBook(): Promise<OpeningBook> {
  if (cachedBook) {
    return cachedBook;
  }

  if (inflightLoad) {
    return inflightLoad;
  }

  inflightLoad = (async () => {
    try {
      const response = await fetch(OPENINGS_DATA_URL, {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = (await response.json()) as RawOpeningsPayload;
      const book = createOpeningBook(payload);

      if (book.size > 0) {
        cachedBook = book;
      }

      return book;
    } catch (err) {
      console.warn('[openingBook] Falha ao carregar base ECO local; seguindo sem livro:', err);
      return EMPTY_OPENING_BOOK;
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
}
