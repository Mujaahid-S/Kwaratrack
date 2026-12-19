import { useEffect, useRef, useState } from 'react';
import type { FocusEvent } from 'react';

const KEYBOARD_HEIGHT_THRESHOLD_PX = 140;

/**
 * Smoothly centers a focused input or textarea after mobile on-screen keyboards slide up.
 */
export function handleMobileInputFocus(
  event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>
): void {
  const el = event.currentTarget;
  window.setTimeout(() => {
    if (document.activeElement === el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, 260);
}

const MOBILE_VIEWPORT_MAX_WIDTH = 640;

function isTextEntryElement(el: EventTarget | Element | null): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden'].includes(type);
  }
  return false;
}

/**
 * Detects when a mobile on-screen keyboard is open using visualViewport resize events
 * and mobile text-field focus, automatically re-centering the active field so the keyboard never hides typing.
 */
export function useMobileKeyboardOpen(): boolean {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const viewport = window.visualViewport;
    let baselineHeight = viewport
      ? Math.max(window.innerHeight, viewport.height)
      : window.innerHeight;
    let viewportKeyboardOpen = false;
    let mobileInputFocused = false;
    let blurTimer: number | null = null;

    const syncOpenState = () => {
      const open = viewportKeyboardOpen || mobileInputFocused;
      setIsKeyboardOpen(open);

      if (open && !wasOpenRef.current) {
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLInputElement ||
          activeEl instanceof HTMLTextAreaElement
        ) {
          window.setTimeout(() => {
            if (document.activeElement === activeEl) {
              activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 120);
        }
      }
      wasOpenRef.current = open;
    };

    const handleResize = () => {
      if (!viewport) return;
      if (viewport.height > baselineHeight) {
        baselineHeight = viewport.height;
      }
      const heightDelta =
        Math.max(window.innerHeight, baselineHeight) - viewport.height;
      viewportKeyboardOpen = heightDelta > KEYBOARD_HEIGHT_THRESHOLD_PX;
      syncOpenState();
    };

    const handleFocusIn = (event: globalThis.FocusEvent) => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (
        window.innerWidth <= MOBILE_VIEWPORT_MAX_WIDTH &&
        isTextEntryElement(event.target)
      ) {
        mobileInputFocused = true;
        syncOpenState();
      }
    };

    const handleFocusOut = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        mobileInputFocused =
          window.innerWidth <= MOBILE_VIEWPORT_MAX_WIDTH &&
          isTextEntryElement(document.activeElement);
        syncOpenState();
      }, 90);
    };

    viewport?.addEventListener('resize', handleResize);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      viewport?.removeEventListener('resize', handleResize);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  return isKeyboardOpen;
}
