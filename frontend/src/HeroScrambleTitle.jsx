import { useCallback, useEffect, useRef } from 'react';

const GLYPHS = '₹0123456789#+*%';
const DURATION_MS = 1200;
const SEGMENTS = [
  { text: 'Precision control over', cls: 'hero-jakarta' },
  { text: 'every rupee', cls: 'hero-serif-accent' },
  { text: 'you spend.', cls: 'hero-jakarta' },
];

export default function HeroScrambleTitle() {
  const liveRef = useRef(null);
  const rafRef = useRef(null);
  const lastTriggerRef = useRef(0);
  const stateRef = useRef({ segEntries: [], charNodes: [], mounted: false });

  const lockFinalText = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const { segEntries, charNodes } = stateRef.current;
    for (let i = 0; i < charNodes.length; i += 1) {
      charNodes[i].el.textContent = charNodes[i].target;
      charNodes[i].el.classList.remove('is-scrambling');
    }
    stateRef.current.mounted = false;
    segEntries.forEach(({ segSpan, text }) => {
      segSpan.textContent = text;
    });
  }, []);

  const runScramble = useCallback(() => {
    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof window.requestAnimationFrame !== 'function') {
      lockFinalText();
      return;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const { segEntries, charNodes, mounted } = stateRef.current;
    if (!charNodes.length) return;

    if (!mounted) {
      stateRef.current.mounted = true;
      segEntries.forEach(({ segSpan, nodes }) => {
        segSpan.replaceChildren(...nodes);
      });
    }

    const startTs = performance.now();
    const total = charNodes.length;
    let frameCount = 0;

    const step = () => {
      const elapsed = performance.now() - startTs;
      const progress = Math.min(1, Math.max(0, elapsed / DURATION_MS));
      const lockedCount = Math.floor(progress * total);
      frameCount += 1;

      for (let i = 0; i < total; i += 1) {
        const item = charNodes[i];
        if (i < lockedCount || progress >= 1) {
          if (item.el.textContent !== item.target) {
            item.el.textContent = item.target;
          }
          item.el.classList.remove('is-scrambling');
        } else {
          item.el.classList.add('is-scrambling');
          if (frameCount % 2 === 1 || item.el.textContent === item.target) {
            const idx = (i * 7 + frameCount * 3 + Math.floor(Math.random() * GLYPHS.length)) % GLYPHS.length;
            item.el.textContent = GLYPHS[idx];
          }
        }
      }

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        lockFinalText();
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [lockFinalText]);

  useEffect(() => {
    const liveEl = liveRef.current;
    if (!liveEl) return undefined;

    const segEntries = [];
    const charNodes = [];
    liveEl.replaceChildren();

    SEGMENTS.forEach((seg, segIdx) => {
      if (segIdx > 0) liveEl.appendChild(document.createTextNode(' '));
      const segSpan = document.createElement('span');
      segSpan.className = seg.cls;
      segSpan.dataset.scrambleSeg = String(segIdx);
      segSpan.textContent = seg.text;

      const nodes = [];
      for (let i = 0; i < seg.text.length; i += 1) {
        const ch = seg.text[i];
        if (ch === ' ') {
          nodes.push(document.createTextNode(' '));
        } else {
          const chSpan = document.createElement('span');
          chSpan.className = 'scramble-char';
          chSpan.textContent = ch;
          nodes.push(chSpan);
          charNodes.push({ el: chSpan, target: ch });
        }
      }
      segEntries.push({ segSpan, text: seg.text, nodes });
      liveEl.appendChild(segSpan);
    });

    stateRef.current = { segEntries, charNodes, mounted: false };

    let timerId = null;
    const onIntroDone = () => {
      timerId = window.setTimeout(runScramble, 60);
    };

    const introOverlay = document.getElementById('kinetic-intro-overlay');
    if (introOverlay && !introOverlay.hidden) {
      window.addEventListener('spendbook:intro-done', onIntroDone, { once: true });
    } else {
      timerId = window.setTimeout(runScramble, 120);
    }

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener('spendbook:intro-done', onIntroDone);
    };
  }, [runScramble]);

  const handleTrigger = (isHover) => {
    const now = Date.now();
    if (now - lastTriggerRef.current < 260) return;
    if (isHover && typeof window.matchMedia === 'function' && !window.matchMedia('(hover: hover)').matches) {
      return;
    }
    lastTriggerRef.current = now;
    runScramble();
  };

  return (
    <h1
      id="hero-title"
      className="display-title hero-scramble-title hero-enter"
      style={{ '--i': 1 }}
      aria-label="Precision control over every rupee you spend."
      title="Hover or tap to replay decode"
      onPointerEnter={() => handleTrigger(true)}
      onClick={() => handleTrigger(false)}
    >
      <span className="hero-scramble-ghost" aria-hidden="true">
        <span className="hero-jakarta">Precision control over</span>{' '}
        <span className="hero-serif-accent">every rupee</span>{' '}
        <span className="hero-jakarta">you spend.</span>
      </span>
      <span ref={liveRef} id="hero-scramble-live" className="hero-scramble-live" aria-hidden="true" />
    </h1>
  );
}
