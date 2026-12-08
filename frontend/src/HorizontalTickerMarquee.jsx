import { useEffect, useRef, useState } from 'react';

export default function HorizontalTickerMarquee() {
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const progressRef = useRef(null);
  const [staticFallback, setStaticFallback] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return undefined;

    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setStaticFallback(true);
      return undefined;
    }

    let ctx = null;
    let mounted = true;

    const mountScrollTrigger = () => {
      const gsapLib = window.gsap;
      const stLib = window.ScrollTrigger;
      if (!mounted) return false;
      if (!gsapLib || !stLib) return false;

      setStaticFallback(false);
      gsapLib.registerPlugin(stLib);
      if (typeof stLib.config === 'function') {
        stLib.config({ ignoreMobileResize: true });
      }

      const getScrollDistance = () => Math.max(0, Math.ceil(track.scrollWidth - (window.innerWidth || 1280)));

      ctx = gsapLib.context(() => {
        gsapLib.to(track, {
          x: () => -getScrollDistance(),
          ease: 'none',
          force3D: true,
          scrollTrigger: {
            trigger: section,
            start: 'center center',
            end: () => `+=${Math.max(1, getScrollDistance())}`,
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const bar = progressRef.current;
              if (bar) {
                const value = `scaleX(${self.progress.toFixed(4)})`;
                bar.style.webkitTransform = value;
                bar.style.transform = value;
              }
            },
          },
        });
      }, section);

      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(() => {
          if (mounted && typeof stLib.refresh === 'function') {
            stLib.refresh();
          }
        });
      }
      return true;
    };

    const onLoad = () => {
      if (!ctx && !mountScrollTrigger()) {
        setStaticFallback(true);
      }
    };

    if (!mountScrollTrigger()) {
      window.addEventListener('load', onLoad, { once: true });
      const fallbackTimer = window.setTimeout(() => {
        if (!ctx && !mountScrollTrigger() && mounted) {
          setStaticFallback(true);
        }
      }, 1500);
      return () => {
        mounted = false;
        window.clearTimeout(fallbackTimer);
        window.removeEventListener('load', onLoad);
        if (ctx) ctx.revert();
      };
    }

    return () => {
      mounted = false;
      window.removeEventListener('load', onLoad);
      if (ctx) ctx.revert();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="spendbook-marquee"
      className={`ticker-marquee-section ${staticFallback ? 'is-static-fallback' : ''}`}
      aria-label="Spendbook brand manifesto marquee"
    >
      <div className="ticker-header-meta">
        <span className="ticker-meta-kicker">
          <span className="scan-dot" aria-hidden="true" />
          SCROLL FLOW // TICKER TAPE
        </span>
        <div className="ticker-progress-rail" aria-hidden="true">
          <div ref={progressRef} className="ticker-progress-fill" />
        </div>
        <span className="ticker-meta-hint">SCROLL TO GLIDE →</span>
      </div>

      <div className="ticker-viewport">
        <div ref={trackRef} id="spendbook-marquee-track" className="ticker-track">
          <span className="ticker-light">Introducing our</span>
          <span className="ticker-med">Personal Calculator</span>

          <svg className="ticker-svg ticker-svg-wave" viewBox="0 0 120 44" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="reactTickerWaveGrad" x1="4" y1="22" x2="116" y2="22" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#9945ff" />
                <stop offset="52%" stopColor="#dfcdf5" />
                <stop offset="100%" stopColor="#14f195" />
              </linearGradient>
            </defs>
            <path d="M6 26C22 6 38 6 54 22C70 38 86 38 114 14" stroke="url(#reactTickerWaveGrad)" strokeWidth="3.2" strokeLinecap="round" />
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
              <linearGradient id="reactTickerCoinRing" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#14f195" />
                <stop offset="55%" stopColor="#dfcdf5" />
                <stop offset="100%" stopColor="#9945ff" />
              </linearGradient>
            </defs>
            <circle cx="32" cy="32" r="24" fill="rgba(13, 12, 17, 0.9)" stroke="url(#reactTickerCoinRing)" strokeWidth="2.2" />
            <circle cx="32" cy="32" r="18.5" stroke="rgba(236, 228, 253, 0.16)" strokeWidth="1" strokeDasharray="3 3" />
            <path d="M24 22H40M24 28.5H39M25 22C31.5 22 34.5 24.4 34.5 28.5C34.5 32.8 31 35 25 35L36.5 45" stroke="#14f195" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M53 10L54.8 14.2L59 16L54.8 17.8L53 22L51.2 17.8L47 16L51.2 14.2L53 10Z" fill="#9945ff" />
          </svg>

          <span className="ticker-med">precision control</span>

          <svg className="ticker-svg ticker-svg-pulse" viewBox="0 0 132 48" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="reactTickerPulseGrad" x1="4" y1="24" x2="128" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#14f195" />
                <stop offset="50%" stopColor="#9945ff" />
                <stop offset="100%" stopColor="#14f195" />
              </linearGradient>
            </defs>
            <line x1="4" y1="24" x2="128" y2="24" stroke="rgba(236, 228, 253, 0.16)" strokeWidth="1.2" />
            <path d="M6 24H26L34 12L44 38L56 8L68 40L80 16L90 30L98 24H126" stroke="url(#reactTickerPulseGrad)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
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
      </div>
    </section>
  );
}
