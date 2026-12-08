import { useEffect, useMemo, useRef, useState } from 'react';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const EMOTIONS = {
  happy: {
    label: 'HAPPINESS',
    color: '#14f195',
    secondary: '#14f195',
    hz: '1.4 Hz · STEADY',
    insight: 'Rewards good habits and steady budget rhythm.',
    bodyCue: 'BODY CUE: Duchenne smile, relaxed forehead, open chest.',
    gestureCue: 'GESTURE: Open palms facing up, light nodding, relaxed hands.',
    freq: 1.4, amp: 14, jitter: 0.0, jagged: false, speed: 2.2,
  },
  surprise: {
    label: 'SURPRISE',
    color: '#14f195',
    secondary: '#dfcdf5',
    hz: '3.2 Hz · SPIKE BLIP',
    insight: 'Grabs attention when an unexpected expense hits.',
    bodyCue: 'BODY CUE: High curved brows, wide eyes, un-tensed jaw.',
    gestureCue: 'GESTURE: Hands to cheeks, palms flashing outward, step back.',
    freq: 2.8, amp: 24, jitter: 0.15, jagged: false, speed: 3.6,
  },
  anxiety: {
    label: 'ANXIETY',
    color: '#dfcdf5',
    secondary: '#9945ff',
    hz: '5.6 Hz · JITTER',
    insight: 'Pushes you to plan ahead and stay cautious.',
    bodyCue: 'BODY CUE: Rapid blinking, tight lips, shallow chest breath.',
    gestureCue: 'GESTURE: Rubbing neck, wringing hands, tapping feet.',
    freq: 5.2, amp: 16, jitter: 0.45, jagged: false, speed: 5.4,
  },
  anger: {
    label: 'ANGER',
    color: '#9945ff',
    secondary: '#ff4d6d',
    hz: '6.8 Hz · OVERSPEND',
    insight: 'Burst of energy to set strict spending boundaries.',
    bodyCue: 'BODY CUE: Brows pulled down, hard stare, tense jaw.',
    gestureCue: 'GESTURE: Pointing fingers, hands on hips, sharp gestures.',
    freq: 4.5, amp: 28, jitter: 0.3, jagged: true, speed: 6.2,
  },
  fear: {
    label: 'FEAR',
    color: '#ff4d6d',
    secondary: '#ff4d6d',
    hz: '8.4 Hz · CRITICAL',
    insight: 'High alert to freeze non-essential spending.',
    bodyCue: 'BODY CUE: Raised brows, lifted eyelids, horizontal lips.',
    gestureCue: 'GESTURE: Hands raised defensively at chest, stepping back.',
    freq: 7.4, amp: 22, jitter: 0.85, jagged: true, speed: 7.8,
  },
  disgust: {
    label: 'DISGUST',
    color: '#b892ff',
    secondary: '#14f195',
    hz: '2.9 Hz · RECOIL',
    insight: 'Pulls you away from wasteful impulse habits.',
    bodyCue: 'BODY CUE: Wrinkled nose, lifted cheeks, curled upper lip.',
    gestureCue: 'GESTURE: Waving hand in dismissal, angling torso away.',
    freq: 2.9, amp: 19, jitter: 0.4, jagged: false, speed: 3.0,
  },
  guilt: {
    label: 'GUILT & SHAME',
    color: '#8f7ab8',
    secondary: '#dfcdf5',
    hz: '1.1 Hz · DROOP',
    insight: 'Nudges you to reset and adjust habits.',
    bodyCue: 'BODY CUE: Downward gaze, tucked posture, tense neck.',
    gestureCue: 'GESTURE: Hand behind neck, self-soothing arm cross.',
    freq: 1.1, amp: 10, jitter: 0.05, jagged: false, speed: 1.4,
  },
  sad: {
    label: 'SADNESS',
    color: '#6b5b8c',
    secondary: '#4c4355',
    hz: '0.6 Hz · LOW DRAIN',
    insight: 'Slows you down to review and recover.',
    bodyCue: 'BODY CUE: Drooping eyelids, inner brows up, slumped torso.',
    gestureCue: 'GESTURE: Touching face, hugging oneself, slow heavy hands.',
    freq: 0.7, amp: 6, jitter: 0.02, jagged: false, speed: 0.9,
  },
};

const EMOTION_PILLS = [
  ['auto', 'Auto'],
  ['happy', 'Happy'],
  ['surprise', 'Surprise'],
  ['anxiety', 'Anxiety'],
  ['anger', 'Anger'],
  ['fear', 'Fear'],
  ['disgust', 'Disgust'],
  ['guilt', 'Guilt'],
  ['sad', 'Sad'],
];

function rr(k, x, y, w, h, r) {
  k.beginPath();
  if (typeof k.roundRect === 'function') {
    k.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  k.moveTo(x + rad, y);
  k.lineTo(x + w - rad, y);
  k.quadraticCurveTo(x + w, y, x + w, y + rad);
  k.lineTo(x + w, y + h - rad);
  k.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  k.lineTo(x + rad, y + h);
  k.quadraticCurveTo(x, y + h, x, y + h - rad);
  k.lineTo(x, y + rad);
  k.quadraticCurveTo(x, y, x + rad, y);
  k.closePath();
}

// Exact user-provided 8-emotion stickman animation logic
function drawStickman(ctx, cx, baseY, emoKey, t, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;

  // Subtle pose offsets per emotion
  let bounceY = 0;
  let leanX = 0;
  let headTilt = 0;
  let shakeX = 0;
  let seated = false;

  if (emoKey === 'happy') {
    bounceY = -Math.abs(Math.sin(t * 4.2)) * 8;
  } else if (emoKey === 'surprise') {
    leanX = -6;
    bounceY = -4;
  } else if (emoKey === 'anxiety') {
    shakeX = Math.sin(t * 14) * 1.6;
  } else if (emoKey === 'anger') {
    bounceY = Math.sin(t * 9) * 1.5;
    leanX = 3;
  } else if (emoKey === 'fear') {
    shakeX = Math.sin(t * 28) * 2.8;
    bounceY = Math.abs(Math.sin(t * 18)) * 2;
  } else if (emoKey === 'disgust') {
    leanX = -8;
  } else if (emoKey === 'guilt') {
    headTilt = 5;
  } else if (emoKey === 'sad') {
    seated = true;
    bounceY = 18;
  }

  const hipX = cx + leanX * 0.4 + shakeX;
  const hipY = baseY - 26 + bounceY;
  const shoulderX = cx + leanX + shakeX;
  const shoulderY = hipY - 26;
  const headX = shoulderX + (emoKey === 'guilt' ? 4 : 0);
  const headY = shoulderY - 14 + headTilt;

  // Head
  ctx.beginPath();
  ctx.arc(headX, headY, 9.5, 0, Math.PI * 2);
  ctx.stroke();

  // Eyes / Expression
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.6;
  if (emoKey === 'happy') {
    ctx.beginPath();
    ctx.arc(headX, headY + 1, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (emoKey === 'surprise') {
    ctx.beginPath();
    ctx.arc(headX - 3, headY - 1, 1.5, 0, Math.PI * 2);
    ctx.arc(headX + 3, headY - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.fillText('!', headX + 15, headY - 10 + Math.sin(t * 8) * 2);
  } else if (emoKey === 'anger') {
    ctx.beginPath();
    ctx.moveTo(headX - 5, headY - 3); ctx.lineTo(headX - 1, headY - 1);
    ctx.moveTo(headX + 5, headY - 3); ctx.lineTo(headX + 1, headY - 1);
    ctx.stroke();
  } else if (emoKey === 'sad' || emoKey === 'guilt') {
    ctx.beginPath();
    ctx.arc(headX, headY + 5, 3.5, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();

  // Torso
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(hipX, hipY);
  ctx.stroke();

  // Arms
  ctx.beginPath();
  if (emoKey === 'happy') {
    const wave = Math.sin(t * 6) * 4;
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 16, shoulderY - 14 + wave);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 16, shoulderY - 14 - wave);
  } else if (emoKey === 'surprise') {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 14, shoulderY - 8);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 14, shoulderY - 8);
  } else if (emoKey === 'anxiety') {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 10, shoulderY + 6);
    ctx.lineTo(headX + 4, headY + 7);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 11, shoulderY + 18);
  } else if (emoKey === 'anger') {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 13, shoulderY + 13);
    ctx.lineTo(hipX - 4, hipY);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 13, shoulderY + 13);
    ctx.lineTo(hipX + 4, hipY);
  } else if (emoKey === 'fear') {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 14, shoulderY - 10 + Math.sin(t * 24) * 2);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 14, shoulderY - 10 - Math.sin(t * 24) * 2);
  } else if (emoKey === 'disgust') {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 16, shoulderY - 4);
    ctx.lineTo(shoulderX + 20, shoulderY - 10);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 10, shoulderY + 16);
  } else if (emoKey === 'guilt') {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 11, shoulderY - 4);
    ctx.lineTo(headX - 6, headY);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 9, shoulderY + 18);
  } else {
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX - 9, hipY + 4);
    ctx.moveTo(shoulderX, shoulderY + 3);
    ctx.lineTo(shoulderX + 9, hipY + 4);
  }
  ctx.stroke();

  // Legs
  ctx.beginPath();
  if (seated) {
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(hipX + 12, hipY + 6);
    ctx.lineTo(hipX + 16, baseY);
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(hipX - 10, hipY + 8);
    ctx.lineTo(hipX - 12, baseY);
  } else {
    const tap = emoKey === 'anxiety' ? Math.abs(Math.sin(t * 10)) * 4 : 0;
    const kneeShake = emoKey === 'fear' ? Math.sin(t * 30) * 3 : 0;
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(hipX - 8 + kneeShake, hipY + 14);
    ctx.lineTo(hipX - 11, baseY);
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(hipX + 8 - kneeShake, hipY + 14);
    ctx.lineTo(hipX + 11, baseY - tap);
  }
  ctx.stroke();

  ctx.restore();
}

const LIGHT_EMOTION_COLORS = {
  happy: { color: '#0bb874', secondary: '#089e62' },
  surprise: { color: '#0bb874', secondary: '#7c2ae8' },
  anxiety: { color: '#6b3cc9', secondary: '#7c2ae8' },
  anger: { color: '#7c2ae8', secondary: '#e0244e' },
  fear: { color: '#dc264d', secondary: '#b91c3c' },
  disgust: { color: '#7c2ae8', secondary: '#0bb874' },
  guilt: { color: '#5c4b8a', secondary: '#7c2ae8' },
  sad: { color: '#4c3f6b', secondary: '#6b5b8c' },
};

export default function BehavioralFrequencyPanel({ expenses, budget, animationTick = 0, theme = 'dark' }) {
  const [selectedMode, setSelectedMode] = useState('auto');
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const visibleRef = useRef(true);
  const timeRef = useRef(0.8);
  const lastTsRef = useRef(0);

  useEffect(() => {
    if (animationTick > 0) {
      setSelectedMode('auto');
    }
  }, [animationTick]);

  const metrics = useMemo(() => {
    const items = (Array.isArray(expenses) ? expenses : [])
      .map((e) => ({
        id: Number(e.id || 0),
        amount: Number(e.amount || 0),
        date: String(e.expense_date || ''),
        impulse: /coffee|delivery|impulse|snack|fee|late/i.test(`${e.title || ''} ${e.notes || ''}`),
      }))
      .filter((e) => Number.isFinite(e.amount) && e.amount > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

    const total = items.reduce((s, e) => s + e.amount, 0);
    const effectiveBudget = budget > 0 ? budget : Math.max(30000, total * 1.45);
    const ratio = total / Math.max(1, effectiveBudget);
    const last = items[items.length - 1] || null;
    const avg = total / Math.max(1, items.length);

    let autoEmotion = 'happy';
    if (!items.length) autoEmotion = 'happy';
    else if (ratio >= 1.25) autoEmotion = 'sad';
    else if (ratio > 1.0) autoEmotion = 'fear';
    else if (last && last.impulse && ratio > 0.65) autoEmotion = 'disgust';
    else if (last && last.amount > avg * 1.9 && ratio > 0.75) autoEmotion = 'anger';
    else if (last && last.amount > avg * 1.75) autoEmotion = 'surprise';
    else if (ratio >= 0.9) autoEmotion = 'guilt';
    else if (ratio >= 0.7) autoEmotion = 'anxiety';

    return { ratio, autoEmotion, pctLevel: Math.min(999, Math.round(ratio * 100)) };
  }, [expenses, budget]);

  const activeEmotionKey = selectedMode === 'auto' ? metrics.autoEmotion : selectedMode;
  const emo = EMOTIONS[activeEmotionKey] || EMOTIONS.happy;
  const isLight = theme === 'light';
  const emoPalette = isLight && LIGHT_EMOTION_COLORS[activeEmotionKey]
    ? LIGHT_EMOTION_COLORS[activeEmotionKey]
    : { color: emo.color, secondary: emo.secondary };

  const liveRef = useRef({ activeEmotionKey, emo, emoPalette, isLight, ratio: metrics.ratio });
  liveRef.current = { activeEmotionKey, emo, emoPalette, isLight, ratio: metrics.ratio };

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return undefined;

    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return undefined;

    const paint = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(220, Math.round(rect.width || stage.clientWidth || 360));
      const height = Math.max(190, Math.round(rect.height || stage.clientHeight || 224));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(width * dpr));
      const targetH = Math.max(1, Math.floor(height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const { activeEmotionKey: emoKey, emo: currentEmo, emoPalette: pal, isLight: light, ratio } = liveRef.current;
      const t = timeRef.current;
      const intensity = clamp(0.28 + ratio * 0.72, 0.28, 1.25);
      const mintBar = light ? '#0bb874' : '#14f195';
      const violetMid = light ? 'rgba(124, 42, 232, 0.72)' : 'rgba(153, 69, 255, 0.65)';
      const violetBase = light ? 'rgba(124, 42, 232, 0.16)' : 'rgba(153, 69, 255, 0.14)';

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const baseY = height - 30;
      ctx.strokeStyle = light ? 'rgba(13, 12, 17, 0.14)' : 'rgba(236, 228, 253, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(16, baseY);
      ctx.lineTo(width - 16, baseY);
      ctx.stroke();

      // Live Frequency Level Visualizer (Multi-bar spectrum in mint & violet)
      const specStartX = Math.max(106, width * 0.34);
      const specEndX = width - 16;
      const specWidth = Math.max(60, specEndX - specStartX);
      const barCount = width < 340 ? 14 : 18;
      const barGap = 4;
      const barW = Math.max(3, (specWidth - barGap * (barCount - 1)) / barCount);
      const maxBarH = Math.max(54, baseY - 38);

      for (let i = 0; i < barCount; i += 1) {
        const pct = i / Math.max(1, barCount - 1);
        const envelope = 0.42 + 0.58 * Math.sin(pct * Math.PI);
        const waveA = 0.5 + 0.5 * Math.sin(pct * Math.PI * 2.2 * currentEmo.freq - t * (currentEmo.speed * 1.15));
        const waveB = 0.5 + 0.5 * Math.cos(pct * Math.PI * 4.1 + t * (currentEmo.speed * 0.85));
        const jitterTerm = currentEmo.jitter > 0 ? Math.abs(Math.sin(i * 11.7 + t * 18)) * 0.25 * currentEmo.jitter : 0;
        const level = clamp((0.18 + (waveA * 0.52 + waveB * 0.3 + jitterTerm) * envelope) * intensity, 0.1, 1);
        const bh = Math.max(6, level * maxBarH);
        const bx = specStartX + i * (barW + barGap);
        const by = baseY - bh;

        const barGrad = ctx.createLinearGradient(0, by, 0, baseY);
        barGrad.addColorStop(0, level > 0.72 ? pal.color : mintBar);
        barGrad.addColorStop(0.58, violetMid);
        barGrad.addColorStop(1, violetBase);
        ctx.fillStyle = barGrad;
        rr(ctx, bx, by, barW, bh, 2.5);
        ctx.fill();

        ctx.fillStyle = level > 0.75 ? pal.color : mintBar;
        ctx.fillRect(bx, by - 2.5, barW, 2);
      }

      // Multi-harmonic Frequency Wave
      const waveStartX = 16;
      const waveEndX = width - 16;
      const waveMidY = height * 0.58;

      ctx.save();
      const grad = ctx.createLinearGradient(waveStartX, 0, waveEndX, 0);
      grad.addColorStop(0, pal.color);
      grad.addColorStop(0.55, pal.secondary);
      grad.addColorStop(1, pal.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = pal.color;
      ctx.shadowBlur = light ? 4 : ((window.innerWidth || 1440) < 768 ? 6 : 12);
      ctx.beginPath();

      const steps = 110;
      const dynamicAmp = currentEmo.amp * clamp(0.75 + ratio * 0.45, 0.75, 1.35);
      for (let i = 0; i <= steps; i += 1) {
        const pct = i / steps;
        const x = waveStartX + (waveEndX - waveStartX) * pct;
        const env = Math.sin(pct * Math.PI);
        let yOff =
          Math.sin(pct * Math.PI * 2 * currentEmo.freq - t * currentEmo.speed) * dynamicAmp
          + Math.sin(pct * Math.PI * 4 * currentEmo.freq + t * currentEmo.speed * 1.4) * (dynamicAmp * 0.35);

        if (currentEmo.jagged) {
          yOff = Math.sign(yOff) * Math.pow(Math.abs(yOff / Math.max(1, dynamicAmp)), 0.65) * dynamicAmp;
        }
        if (currentEmo.jitter > 0) {
          yOff += Math.sin(i * 19.3 + t * 25) * dynamicAmp * 0.25 * currentEmo.jitter;
        }

        const y = waveMidY + yOff * env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Exact Luminous Stickman on the left-center stage
      drawStickman(ctx, Math.min(62, width * 0.2), baseY, emoKey, t, pal.color);
      ctx.restore();
    };

    let io = null;
    if ('IntersectionObserver' in window) {
      io = new window.IntersectionObserver(
        (entries) => {
          visibleRef.current = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    let ro = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(paint);
      ro.observe(stage);
    }
    window.addEventListener('resize', paint, { passive: true });
    window.addEventListener('orientationchange', paint, { passive: true });

    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      paint();
      return () => {
        if (io) io.disconnect();
        if (ro) ro.disconnect();
        window.removeEventListener('resize', paint);
        window.removeEventListener('orientationchange', paint);
      };
    }

    let rafId = null;
    const tick = (ts) => {
      rafId = window.requestAnimationFrame(tick);
      if (!visibleRef.current || document.hidden) return;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000 || 0.016);
      lastTsRef.current = ts;
      timeRef.current += dt;
      paint();
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      window.removeEventListener('resize', paint);
      window.removeEventListener('orientationchange', paint);
    };
  }, []);

  return (
    <article
      id="behavioral-frequency"
      className="frequency-panel"
      data-reveal=""
      data-reveal-delay="80"
      aria-labelledby="frequency-panel-title"
    >
      <header className="frequency-panel-head">
        <div>
          <p className="mono-kicker combo-kicker">
            <span className="scan-dot" aria-hidden="true" />
            PULSE // BEHAVIORAL FREQUENCY
          </p>
          <h3 id="frequency-panel-title" className="frequency-title">Live Frequency &amp; State</h3>
        </div>
        <span
          className="emotion-status-pill"
          style={{ borderColor: emoPalette.color, color: emoPalette.color }}
        >
          <span
            className="emotion-dot"
            aria-hidden="true"
            style={{ backgroundColor: emoPalette.color }}
          />
          <span>STATE: {emo.label}</span>
        </span>
      </header>

      <div ref={stageRef} className="frequency-canvas-stage">
        <canvas
          ref={canvasRef}
          className="frequency-canvas"
          role="img"
          aria-label="Live spending frequency level meter and reactive emotion stickman"
        />
        <div className="frequency-canvas-badges" aria-hidden="true">
          <span className="frequency-hz-badge">{emo.hz}</span>
          <span className="frequency-level-badge" style={{ color: emoPalette.color }}>
            LVL {metrics.pctLevel}%
          </span>
        </div>
      </div>

      <div className="frequency-cues">
        <p className="frequency-insight">{emo.insight}</p>
        <p className="frequency-cue-line">{emo.bodyCue}</p>
        <p className="frequency-cue-line">{emo.gestureCue}</p>
      </div>

      <footer className="frequency-pills" aria-label="Emotion preview filters">
        {EMOTION_PILLS.map(([key, label]) => {
          const isMatch = selectedMode === key;
          return (
            <button
              key={key}
              type="button"
              data-emotion={key}
              aria-pressed={isMatch}
              className={`emotion-pill ${isMatch ? 'active' : ''}`}
              style={isMatch ? { borderColor: emoPalette.color, color: emoPalette.color } : undefined}
              onClick={() => setSelectedMode(key)}
            >
              {label}
            </button>
          );
        })}
      </footer>
    </article>
  );
}
