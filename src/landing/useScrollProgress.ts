import { useEffect, type RefObject } from 'react';
import { pinProgress } from './progress';

/** Writes scroll progress to CSS: --p on each [data-pin] section and --page on the root. */
export function useScrollProgress(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current!;
    const sections = [...el.querySelectorAll<HTMLElement>('[data-pin]')];
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const update = () => {
      frame = 0;
      el.style.setProperty('--page', String(Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))));
      for (const s of sections) {
        const box = s.getBoundingClientRect();
        s.style.setProperty('--p', still.matches ? '1' : pinProgress(box.top, box.height, innerHeight).toFixed(4));
      }
    };
    const queue = () => { frame ||= requestAnimationFrame(update); };
    update();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    still.addEventListener('change', queue);
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', queue); removeEventListener('resize', queue); still.removeEventListener('change', queue); };
  }, [root]);
}
