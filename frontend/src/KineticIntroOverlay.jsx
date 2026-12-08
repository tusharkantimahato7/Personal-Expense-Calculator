import { useCallback, useEffect, useRef, useState } from 'react';

const LINE_ONE_WORDS = [
  { text: 'Introducing', cls: 'intro-frag-light', fx: -150, fy: -88, fr: -16, flip: true },
  { text: 'our', cls: 'intro-frag-light', fx: 95, fy: -112, fr: 14, flip: false },
  { text: 'Personal', cls: 'intro-frag-med', fx: -180, fy: 64, fr: -12, flip: true },
  { text: 'Calculator,', cls: 'intro-frag-med', fx: 165, fy: 86, fr: 18, flip: true },
];

const LINE_TWO_WORDS = [
  { text: 'now', cls: 'intro-frag-light', fx: -125, fy: -96, fr: 15, flip: true },
  { text: 'known', cls: 'intro-frag-light', fx: 135, fy: -72, fr: -14, flip: false },
  { text: 'as', cls: 'intro-frag-light', fx: -90, fy: 104, fr: 19, flip: true },
];

const BRAND_CHARS = [
  { ch: 'S', fx: 220, fy: -78, fr: 22 },
  { ch: 'p', fx: 165, fy: 92, fr: -18 },
  { ch: 'e', fx: 110, fy: -104, fr: 16 },
  { ch: 'n', fx: 55, fy: 84, fr: -20 },
  { ch: 'd', fx: 0, fy: -92, fr: 12 },
  { ch: 'b', fx: -55, fy: 96, fr: -16 },
  { ch: 'o', fx: -110, fy: -86, fr: 20 },
  { ch: 'o', fx: -165, fy: 78, fr: -22 },
  { ch: 'k', fx: -220, fy: -98, fr: 18 },
];

export default function KineticIntroOverlay() {
  const [dismissed, setDismissed] = useState(() => (
    typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));
  const [joined, setJoined] = useState(false);
  const [cssFallback, setCssFallback] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const overlayRef = useRef(null);
  const stageRef = useRef(null);
  const kickerRef = useRef(null);
  const waveRef = useRef(null);
  const shimmerRef = useRef(null);
  const barRef = useRef(null);
  const timelineRef = useRef(null);
  const dismissedRef = useRef(dismissed);

  const finishDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (timelineRef.current && typeof timelineRef.current.kill === 'function') {
      timelineRef.current.kill();
      timelineRef.current = null;
    }
    document.body.classList.remove('intro-active');
    setDismissed(true);
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('spendbook:intro-done'));
    }
  }, []);

  const handleSkip = useCallback(() => {
    if (dismissedRef.current) return;
    if (timelineRef.current && typeof timelineRef.current.kill === 'function') {
      timelineRef.current.kill();
      timelineRef.current = null;
    }
    const overlay = overlayRef.current;
    const gsapLib = window.gsap;
    if (overlay && gsapLib) {
      overlay.style.pointerEvents = 'none';
      gsapLib.to(overlay, {
        opacity: 0,
        yPercent: -4,
        duration: 0.3,
        ease: 'power2.out',
        force3D: true,
        onComplete: finishDismiss,
      });
    } else {
      finishDismiss();
    }
  }, [finishDismiss]);

  useEffect(() => {
    if (dismissedRef.current) return undefined;

    const overlay = overlayRef.current;
    if (!overlay) return undefined;

    document.body.classList.add('intro-active');

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        handleSkip();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    const safetyTimer = window.setTimeout(finishDismiss, 8400);
    let cssLeaveTimer = null;
    let cssDoneTimer = null;
    let ctx = null;

    const gsapLib = window.gsap;
    if (!gsapLib || typeof gsapLib.timeline !== 'function') {
      setCssFallback(true);
      setJoined(true);
      if (barRef.current) {
        barRef.current.style.webkitTransform = 'scaleX(1)';
        barRef.current.style.transform = 'scaleX(1)';
      }
      cssLeaveTimer = window.setTimeout(() => setLeaving(true), 6100);
      cssDoneTimer = window.setTimeout(finishDismiss, 7000);
    } else {
      const frags = Array.from(overlay.querySelectorAll('.intro-frag'));
      const brandChars = Array.from(overlay.querySelectorAll('.intro-frag-char'));
      const vw = window.innerWidth || 1280;
      const isCompact = vw < 768;
      const spread = Math.max(0.36, Math.min(1, vw / 1180));
      const startBlur = isCompact ? 'blur(4px)' : 'blur(6px)';

      ctx = gsapLib.context(() => {
        const fragVectors = frags.map((frag) => {
          const fx = Number(frag.dataset.fx || 0) * spread;
          const fy = Number(frag.dataset.fy || 0) * spread;
          const fr = Number(frag.dataset.fr || 0);
          const flip = frag.dataset.flip === '1';
          gsapLib.set(frag, {
            x: fx,
            y: fy,
            rotation: fr,
            scaleX: flip ? -1 : 1,
            opacity: 0.25,
            filter: startBlur,
            force3D: true,
          });
          return { frag, fx, fy, fr };
        });

        if (waveRef.current) {
          gsapLib.set(waveRef.current, { opacity: 0.2, scaleX: -0.65, y: 24, force3D: true });
        }
        if (kickerRef.current) {
          gsapLib.set(kickerRef.current, { opacity: 0, y: -10, force3D: true });
        }
        if (barRef.current) {
          gsapLib.set(barRef.current, { scaleX: 0, force3D: true });
        }
        if (shimmerRef.current) {
          gsapLib.set(shimmerRef.current, { opacity: 0, xPercent: -80, force3D: true });
        }

        const tl = gsapLib.timeline({ onComplete: finishDismiss });
        timelineRef.current = tl;

        if (barRef.current) {
          tl.to(barRef.current, { scaleX: 1, duration: 6.1, ease: 'power1.inOut', force3D: true }, 0);
        }
        if (kickerRef.current) {
          tl.to(kickerRef.current, { opacity: 1, y: 0, duration: 0.85, ease: 'power2.out', force3D: true }, 0.2);
        }

        // Phase 1 (0.0s -> 1.2s): Slow atmospheric drift
        fragVectors.forEach(({ frag, fx, fy, fr }) => {
          tl.to(
            frag,
            {
              x: fx * 0.86,
              y: fy * 0.86,
              rotation: fr * 0.82,
              opacity: 0.34,
              duration: 1.2,
              ease: 'sine.inOut',
              force3D: true,
            },
            0,
          );
        });

        // Phase 2 (1.2s -> 4.6s): Slow 3.4s magnetic convergence
        if (frags.length) {
          tl.to(
            frags,
            {
              x: 0,
              y: 0,
              rotation: 0,
              scaleX: 1,
              opacity: 1,
              filter: 'blur(0px)',
              duration: 2.85,
              stagger: { amount: 0.55, from: 'edges' },
              ease: 'power3.inOut',
              force3D: true,
            },
            1.2,
          );
        }

        if (waveRef.current) {
          tl.to(
            waveRef.current,
            { opacity: 1, scaleX: 1, y: 0, duration: 2.8, ease: 'power3.inOut', force3D: true },
            1.4,
          );
        }

        tl.call(() => setJoined(true), null, 4.45);

        // Phase 3 (4.6s -> 6.1s): 1.5s hold & luminous mint-to-violet light sweep
        if (brandChars.length) {
          tl.to(brandChars, { backgroundPosition: '0% 50%', duration: 1.45, ease: 'power2.inOut' }, 4.6);
        }

        if (shimmerRef.current) {
          tl.to(shimmerRef.current, { opacity: 0.85, duration: 0.45, ease: 'power2.out', force3D: true }, 4.6);
          tl.to(shimmerRef.current, { xPercent: 180, duration: 1.4, ease: 'power2.inOut', force3D: true }, 4.6);
          tl.to(shimmerRef.current, { opacity: 0, duration: 0.45, ease: 'power2.in', force3D: true }, 5.55);
        }

        // Phase 4 (6.1s -> 7.0s): Smooth dissolve to reveal live dashboard
        if (stageRef.current) {
          tl.to(
            stageRef.current,
            { y: -22, opacity: 0, duration: 0.65, ease: 'power2.inOut', force3D: true },
            6.1,
          );
        }

        tl.to(
          overlay,
          { opacity: 0, yPercent: -5, duration: 0.9, ease: 'power3.inOut', force3D: true },
          6.1,
        );
      }, overlay);
    }

    return () => {
      window.clearTimeout(safetyTimer);
      if (cssLeaveTimer) window.clearTimeout(cssLeaveTimer);
      if (cssDoneTimer) window.clearTimeout(cssDoneTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('intro-active');
      if (ctx) ctx.revert();
    };
  }, [finishDismiss, handleSkip]);

  if (dismissed) return null;

  return (
    <div
      ref={overlayRef}
      id="kinetic-intro-overlay"
      className={`kinetic-intro-overlay ${cssFallback ? 'is-css-intro' : ''} ${leaving ? 'is-leaving' : ''}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-label="Spendbook intro animation"
    >
      <div className="kinetic-intro-ambient" aria-hidden="true" />

      <div ref={stageRef} className="kinetic-intro-stage">
        <p ref={kickerRef} className="kinetic-intro-kicker">
          <span className="scan-dot" aria-hidden="true" />
          SPENDBOOK // EDITORIAL LAUNCH
        </p>

        <h2
          className="kinetic-intro-sentence"
          aria-label="Introducing our Personal Calculator, now known as Spendbook"
        >
          <span className="intro-line">
            {LINE_ONE_WORDS.map((word) => (
              <span
                key={word.text}
                className={`intro-frag ${word.cls}`}
                data-fx={word.fx}
                data-fy={word.fy}
                data-fr={word.fr}
                data-flip={word.flip ? '1' : '0'}
              >
                {word.text}
              </span>
            ))}
          </span>

          <span className="intro-line intro-line-brand">
            <svg ref={waveRef} className="intro-svg-wave" viewBox="0 0 124 44" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="reactIntroWaveGrad" x1="4" y1="22" x2="120" y2="22" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#9945ff" />
                  <stop offset="50%" stopColor="#dfcdf5" />
                  <stop offset="100%" stopColor="#14f195" />
                </linearGradient>
              </defs>
              <path d="M6 26C22 6 38 6 56 22C74 38 92 38 118 14" stroke="url(#reactIntroWaveGrad)" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M12 34C28 16 44 16 62 29C80 41 96 38 118 22" stroke="#14f195" strokeOpacity="0.4" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="6" cy="26" r="3.6" fill="#9945ff" />
              <circle cx="118" cy="14" r="4" fill="#14f195" />
            </svg>

            {LINE_TWO_WORDS.map((word) => (
              <span
                key={word.text}
                className={`intro-frag ${word.cls}`}
                data-fx={word.fx}
                data-fy={word.fy}
                data-fr={word.fr}
                data-flip={word.flip ? '1' : '0'}
              >
                {word.text}
              </span>
            ))}

            <span className={`intro-brand-word ${joined ? 'is-joined' : ''}`}>
              <span ref={shimmerRef} className="intro-shimmer-sweep" aria-hidden="true" />
              {BRAND_CHARS.map((item, idx) => (
                <span
                  key={`${item.ch}-${idx}`}
                  className="intro-frag intro-frag-char"
                  data-fx={item.fx}
                  data-fy={item.fy}
                  data-fr={item.fr}
                  data-flip="1"
                >
                  {item.ch}
                </span>
              ))}
            </span>
          </span>
        </h2>

        <div className="kinetic-intro-bar-track" aria-hidden="true">
          <div ref={barRef} className="kinetic-intro-bar-fill" />
        </div>
      </div>

      <button
        id="skip-intro-btn"
        type="button"
        className="kinetic-skip-btn"
        aria-label="Skip intro animation"
        onClick={handleSkip}
      >
        Skip Intro →
      </button>
    </div>
  );
}
