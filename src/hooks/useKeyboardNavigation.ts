import { useEffect } from 'react';

interface UseKeyboardNavigationOptions {
  enabled: boolean;
  onPrev: () => void;
  onNext: () => void;
  onFirst: () => void;
  onLast: () => void;
  onFlip: () => void;
  onEscape?: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

/**
 * Atalhos de teclado da tela de revisão:
 * - ← (anterior), → (próximo), ↑ (início), ↓ (fim), F (virar tabuleiro), Esc (sair da continuação).
 * Ignora eventos quando o foco está em campos editáveis ou com modificadores (Ctrl/Alt/Meta).
 */
export function useKeyboardNavigation({
  enabled,
  onPrev,
  onNext,
  onFirst,
  onLast,
  onFlip,
  onEscape,
}: UseKeyboardNavigationOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          onPrev();
          break;
        case 'ArrowRight':
          event.preventDefault();
          onNext();
          break;
        case 'ArrowUp':
          event.preventDefault();
          onFirst();
          break;
        case 'ArrowDown':
          event.preventDefault();
          onLast();
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          onFlip();
          break;
        case 'Escape':
          if (onEscape) {
            event.preventDefault();
            onEscape();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onPrev, onNext, onFirst, onLast, onFlip, onEscape]);
}
