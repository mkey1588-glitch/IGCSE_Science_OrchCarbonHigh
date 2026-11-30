import { RefObject, useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function isVisibleFocusable(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('[inert], [hidden]')) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisibleFocusable);
}

function attemptRestoreFocus(opener: HTMLElement | null, selector?: string): boolean {
  if (opener && document.contains(opener) && isVisibleFocusable(opener)) {
    opener.focus({ preventScroll: true });
    if (document.activeElement === opener) return true;
  }
  if (selector) {
    const fallback = document.querySelector<HTMLElement>(selector);
    if (fallback && isVisibleFocusable(fallback)) {
      fallback.focus({ preventScroll: true });
      if (document.activeElement === fallback) return true;
    }
  }
  return false;
}

interface UseAccessibleDialogOptions {
  dialogRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  /** True while another dialog (e.g. a lab launched from Codex) is stacked on top. */
  suspended?: boolean;
  onClose?: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  fallbackReturnFocusSelector?: string;
}

/**
 * Provides full keyboard & ARIA dialog containment:
 * - Captures opener element synchronously before React commits `hidden` / `inert` changes.
 * - Moves initial focus inside the dialog when opened (without overriding focus restored by a child closing).
 * - Traps Tab / Shift+Tab within visible focusable dialog controls.
 * - Handles Escape even from `<input type="range">` or search `<input>` without
 *   interfering with slider arrow keys or text input.
 * - Restores focus to the opener safely under React 19 StrictMode and stacked dialogs.
 */
export function useAccessibleDialog({
  dialogRef,
  isOpen,
  suspended = false,
  onClose,
  initialFocusRef,
  fallbackReturnFocusSelector,
}: UseAccessibleDialogOptions) {
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  // Capture opener synchronously BEFORE React commits DOM changes (`hidden` or `inert`)
  if (isOpen && !wasOpenRef.current && typeof document !== 'undefined') {
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    wasOpenRef.current = true;
  }

  // Move focus into dialog when opened or un-suspended (if not already focused inside)
  useEffect(() => {
    if (isOpen && !suspended) {
      const container = dialogRef.current;
      if (!container || container.contains(document.activeElement)) return;
      const focusInitial = () => {
        const host = dialogRef.current;
        if (!host || host.contains(document.activeElement)) return;
        const target =
          initialFocusRef?.current && isVisibleFocusable(initialFocusRef.current)
            ? initialFocusRef.current
            : getFocusableElements(host)[0] ?? host;
        target?.focus({ preventScroll: true });
      };
      // Wait a microtask so an unmounting child dialog can restore focus to its specific opener button first
      queueMicrotask(() => {
        if (!dialogRef.current || suspended) return;
        focusInitial();
      });
      const raf = window.requestAnimationFrame(focusInitial);
      return () => window.cancelAnimationFrame(raf);
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const opener = openerRef.current;
      openerRef.current = null;
      const selector = fallbackReturnFocusSelector;
      queueMicrotask(() => {
        if (!attemptRestoreFocus(opener, selector)) {
          window.requestAnimationFrame(() => attemptRestoreFocus(opener, selector));
        }
      });
    }
  }, [isOpen, suspended, dialogRef, initialFocusRef, fallbackReturnFocusSelector]);

  // Restore focus cleanly if the dialog component itself unmounts while open (StrictMode-safe)
  useEffect(() => {
    return () => {
      const selector = fallbackReturnFocusSelector;
      queueMicrotask(() => {
        // Under StrictMode double-effect on mount, the ref stays non-null and open after remount
        if (dialogRef.current && isOpenRef.current) return;
        const opener = openerRef.current;
        wasOpenRef.current = false;
        openerRef.current = null;
        if (!attemptRestoreFocus(opener, selector)) {
          window.requestAnimationFrame(() => attemptRestoreFocus(opener, selector));
        }
      });
    };
  }, [dialogRef, fallbackReturnFocusSelector]);

  // Trap Tab / Shift+Tab and allow Escape from any active control inside the dialog
  useEffect(() => {
    if (!isOpen || suspended) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const container = dialogRef.current;
      if (!container) return;

      if (e.key === 'Escape' && onCloseRef.current) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!active || !container.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus({ preventScroll: true });
          return;
        }

        if (e.shiftKey) {
          if (active === first || active === container) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, suspended, dialogRef]);
}
