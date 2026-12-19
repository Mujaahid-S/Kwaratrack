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

/**
 * Detects when a mobile on-screen keyboard is open using visualViewport resize events
 * and automatically re-centers the active form field so the keyboard never hides typing.
 */
export function useMobileKeyboardOpen(): boolean {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
      return;
    }

    const viewport = window.visualViewport;
    let baselineHeight = Math.max(window.innerHeight, viewport.height);

    const handleResize = () => {
      if (viewport.height > baselineHeight) {
        baselineHeight = viewport.height;
      }
      const heightDelta =
        Math.max(window.innerHeight, baselineHeight) - viewport.height;
      const open = heightDelta > KEYBOARD_HEIGHT_THRESHOLD_PX;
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

    viewport.addEventListener('resize', handleResize);
    return () => {
      viewport.removeEventListener('resize', handleResize);
    };
  }, []);

  return isKeyboardOpen;
}
