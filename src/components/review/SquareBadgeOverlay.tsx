import {
  ClassificationBadgeIcon,
  type ClassificationBadgeKind,
} from './ClassificationBadgeIcon';

interface SquareBadgeOverlayProps {
  square: string;
  kind: ClassificationBadgeKind;
  orientation: 'white' | 'black';
  label?: string;
}

/**
 * Converte uma casa algébrica ("a1".."h8") em coordenadas de grade (0..7)
 * respeitando a orientação atual do tabuleiro (Brancas ou Pretas embaixo).
 */
export function squareToGridCoords(
  square: string,
  orientation: 'white' | 'black',
): { col: number; row: number } | null {
  const clean = square.trim().toLowerCase();
  if (!/^[a-h][1-8]$/.test(clean)) return null;

  const fileIdx = clean.charCodeAt(0) - 97; // 0 (a) .. 7 (h)
  const rankIdx = Number(clean[1]) - 1; // 0 (1) .. 7 (8)

  if (orientation === 'white') {
    return { col: fileIdx, row: 7 - rankIdx };
  }

  return { col: 7 - fileIdx, row: rankIdx };
}

/**
 * Camada de overlay 8×8 independente (`z-30`, `pointer-events-none`) posicionada fora do
 * `overflow-hidden` do tabuleiro para renderizar o selo circular no canto superior direito
 * da casa de destino sem conflito com setas (`z-20`), sem recorte nas bordas e sem slide
 * entre casas ao segurar as setas do teclado.
 */
export function SquareBadgeOverlay({
  square,
  kind,
  orientation,
  label,
}: SquareBadgeOverlayProps) {
  const coords = squareToGridCoords(square, orientation);
  if (!coords) return null;

  const { col, row } = coords;

  // Recuo de segurança nas bordas superior (row === 0) e direita (col === 7)
  // para evitar recorte em h8/a8/h1/a1 e impedir overflow horizontal no mobile.
  const topOffset = row === 0 ? '4%' : '-8%';
  const rightOffset = col === 7 ? '4%' : '-8%';

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 select-none"
      aria-hidden="true"
    >
      <div
        className="absolute"
        style={{
          left: `${col * 12.5}%`,
          top: `${row * 12.5}%`,
          width: '12.5%',
          height: '12.5%',
        }}
      >
        <div
          className="absolute"
          style={{
            top: topOffset,
            right: rightOffset,
            width: 'clamp(18px, 36%, 26px)',
            height: 'clamp(18px, 36%, 26px)',
          }}
        >
          <ClassificationBadgeIcon
            kind={kind}
            size="board"
            label={label}
            className="ring-2 ring-[#161512]/85 shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          />
        </div>
      </div>
    </div>
  );
}
