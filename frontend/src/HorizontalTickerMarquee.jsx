import { useEffect, useRef, useState } from 'react';

function TickerSequence({ suffix, ariaHidden = false }) {
  return (
    <div className="ticker-group" aria-hidden={ariaHidden || undefined}>
      <span className="ticker-light">Introducing our</span>
      <span className="ticker-med">Personal Calculator</span>

      <svg className="ticker-svg ticker-svg-wave" viewBox="0 0 120 44" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`reactTickerWaveGrad-${suffix}`} x1="4" y1="22" x2="116" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9945ff" />
            <stop offset="52%" stopColor="#dfcdf5" />
            <stop offset="100%" stopColor="#14f195" />
          </linearGradient>
        </defs>
        <path d="M6 26C22 6 38 6 54 22C70 38 86 38 114 14" stroke={`url(#reactTickerWaveGrad-${suffix})`} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M12 33C28 15 44 15 60 28C76 40 92 38 114 22" stroke="#14f195" strokeOpacity="0.38" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="6" cy="26" r="3.5" fill="#9945ff" />
        <circle cx="114" cy="14" r="4" fill="#14f195" />
      </svg>

      <span className="ticker-light">now known as</span>
      <span className="ticker-brand">
        Spendbook<sup className="ticker-mono-sup">LEDGER</sup>
      </span>

      <svg className="ticker-svg ticker-svg-coin" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`reactTickerCoinRing-${suffix}`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14f195" />
            <stop offset="55%" stopColor="#dfcdf5" />
            <stop offset="100%" stopColor="#9945ff" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="24" fill="rgba(13, 12, 17, 0.9)" stroke={`url(#reactTickerCoinRing-${suffix})`} strokeWidth="2.2" />
        <circle cx="32" cy="32" r="18.5" stroke="rgba(236, 228, 253, 0.16)" strokeWidth="1" strokeDasharray="3 3" />
        <path d="M24 22H40M24 28.5H39M25 22C31.5 22 34.5 24.4 34.5 28.5C34.5 32.8 31 35 25 35L36.5 45" stroke="#14f195" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M53 10L54.8 14.2L59 16L54.8 17.8L53 22L51.2 17.8L47 16L51.2 14.2L53 10Z" fill="#9945ff" />
      </svg>

      <span className="ticker-med">precision control</span>

      <svg className="ticker-svg ticker-svg-pulse" viewBox="0 0 132 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`reactTickerPulseGrad-${suffix}`} x1="4" y1="24" x2="128" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14f195" />
            <stop offset="50%" stopColor="#9945ff" />
            <stop offset="100%" stopColor="#14f195" />
          </linearGradient>
        </defs>
        <line x1="4" y1="24" x2="128" y2="24" stroke="rgba(236, 228, 253, 0.16)" strokeWidth="1.2" />
        <path d="M6 24H26L34 12L44 38L56 8L68 40L80 16L90 30L98 24H126" stroke={`url(#reactTickerPulseGrad-${suffix})`} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="56" cy="8" r="4.2" fill="#14f195" stroke="#0d0c11" strokeWidth="1.8" />
        <circle cx="80" cy="16" r="3.8" fill="#9945ff" stroke="#0d0c11" strokeWidth="1.6" />
      </svg>

      <span className="ticker-light">
        over every <strong className="ticker-mint-word">rupee</strong> you spend.
      </span>

      <span className="ticker-end-chip" aria-hidden="true">
        <span className="ticker-diamond" />
        SPENDBOOK // LIVE
      </span>
    </div>
  );
}

export default function HorizontalTickerMarquee() {
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const [fallbackMode, setFallbackMode] = useState('none'); // 'none' | 'css' | 'static'

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return undefined;

    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setFallbackMode('static');
      return undefined;
    }

    let mounted = true;
    let ctx = null;
    let cleanupListeners = null;

    const startGsapLoop = () => {
      const gsapLib = window.gsap;
      if (!mounted || !gsapLib) return false;

      setFallbackMode('none');
      let marqueeTween = null;

      ctx = gsapLib.context(() => {
        gsapLib.fromTo(
          section,
          { opacity: 0, y: -10 },
          { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', force3D: true, clearProps: 'transform' },
        );

        marqueeTween = gsapLib.to(track, {
          xPercent: -50,
          ease: 'none',
          repeat: -1,
          duration: 22,
          force3D: true,
        });
      }, section);

      const pauseMarquee = () => {
        if (marqueeTween) {
          gsapLib.to(marqueeTween, { timeScale: 0, duration: 0.35, ease: 'power2.out', overwrite: true });
        }
      };

      const resumeMarquee = () => {
        if (marqueeTween && !document.hidden) {
          gsapLib.to(marqueeTween, { timeScale: 1, duration: 0.45, ease: 'power2.inOut', overwrite: true });
        }
      };

      const onVisibility = () => {
        if (!marqueeTween) return;
        if (document.hidden) marqueeTween.pause();
        else marqueeTween.play();
      };

      section.addEventListener('pointerenter', pauseMarquee, { passive: true });
      section.addEventListener('pointerleave', resumeMarquee, { passive: true });
      section.addEventListener('touchstart', pauseMarquee, { passive: true });
      section.addEventListener('touchend', resumeMarquee, { passive: true });
      section.addEventListener('touchcancel', resumeMarquee, { passive: true });
      document.addEventListener('visibilitychange', onVisibility);

      cleanupListeners = () => {
        section.removeEventListener('pointerenter', pauseMarquee);
        section.removeEventListener('pointerleave', resumeMarquee);
        section.removeEventListener('touchstart', pauseMarquee);
        section.removeEventListener('touchend', resumeMarquee);
        section.removeEventListener('touchcancel', resumeMarquee);
        document.removeEventListener('visibilitychange', onVisibility);
      };
      return true;
    };

    const onLoad = () => {
      if (!ctx && !startGsapLoop() && mounted) {
        setFallbackMode('css');
      }
    };

    if (!startGsapLoop()) {
      window.addEventListener('load', onLoad, { once: true });
      const fallbackTimer = window.setTimeout(() => {
        if (!ctx && !startGsapLoop() && mounted) {
          setFallbackMode('css');
        }
      }, 1200);

      return () => {
        mounted = false;
        window.clearTimeout(fallbackTimer);
        window.removeEventListener('load', onLoad);
        if (cleanupListeners) cleanupListeners();
        if (ctx) ctx.revert();
      };
    }

    return () => {
      mounted = false;
      window.removeEventListener('load', onLoad);
      if (cleanupListeners) cleanupListeners();
      if (ctx) ctx.revert();
    };
  }, []);

  const modeClass = fallbackMode === 'static'
    ? 'is-static-fallback'
    : (fallbackMode === 'css' ? 'is-css-fallback' : '');

  return (
    <section
      ref={sectionRef}
      id="spendbook-marquee"
      className={`ticker-marquee-section ${modeClass}`.trim()}
      aria-label="Spendbook kinetic brand banner"
    >
      <div className="ticker-viewport">
        <div ref={trackRef} id="spendbook-marquee-track" className="ticker-track">
          <TickerSequence suffix="1" ariaHidden={false} />
          <TickerSequence suffix="2" ariaHidden />
        </div>
      </div>
    </section>
  );
}
