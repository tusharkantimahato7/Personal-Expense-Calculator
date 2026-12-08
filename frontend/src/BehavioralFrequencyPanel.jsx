import { useEffect, useMemo, useRef, useState } from 'react';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, x) => a + (b - a) * x;

const EMOTIONS = {
  happy: {
    label: 'HAPPINESS',
    color: '#10B981',
    secondary: '#10B981',
    hz: '1.4 Hz · STEADY',
    insight: 'Rewards good habits and steady budget rhythm.',
    bodyCue: 'BODY CUE: Duchenne smile, relaxed forehead, open chest.',
    gestureCue: 'GESTURE: Open palms facing up, light nodding, relaxed hands.',
    freq: 1.4, amp: 13, jitter: 0.0, jagged: false, speed: 2.2,
  },
  surprise: {
    label: 'SURPRISE',
    color: '#10B981',
    secondary: '#C4B5FD',
    hz: '3.2 Hz · SPIKE BLIP',
    insight: 'Grabs attention when an unexpected expense hits.',
    bodyCue: 'BODY CUE: High curved brows, wide eyes, un-tensed jaw.',
    gestureCue: 'GESTURE: Hands to cheeks, palms flashing outward, step back.',
    freq: 2.8, amp: 22, jitter: 0.15, jagged: false, speed: 3.6,
  },
  anxiety: {
    label: 'ANXIETY',
    color: '#F59E0B',
    secondary: '#8B5CF6',
    hz: '5.6 Hz · JITTER',
    insight: 'Pushes you to plan ahead and stay cautious.',
    bodyCue: 'BODY CUE: Rapid blinking, tight lips, shallow chest breath.',
    gestureCue: 'GESTURE: Rubbing neck, wringing hands, tapping feet.',
    freq: 5.2, amp: 15, jitter: 0.45, jagged: false, speed: 5.4,
  },
  anger: {
    label: 'ANGER',
    color: '#8B5CF6',
    secondary: '#EF4444',
    hz: '6.8 Hz · OVERSPEND',
    insight: 'Burst of energy to set strict spending boundaries.',
    bodyCue: 'BODY CUE: Brows pulled down, hard stare, tense jaw.',
    gestureCue: 'GESTURE: Pointing fingers, hands on hips, sharp gestures.',
    freq: 4.5, amp: 24, jitter: 0.3, jagged: true, speed: 6.2,
  },
  fear: {
    label: 'FEAR',
    color: '#EF4444',
    secondary: '#EF4444',
    hz: '8.4 Hz · CRITICAL',
    insight: 'High alert to freeze non-essential spending.',
    bodyCue: 'BODY CUE: Raised brows, lifted eyelids, horizontal lips.',
    gestureCue: 'GESTURE: Hands raised defensively at chest, stepping back.',
    freq: 7.4, amp: 20, jitter: 0.85, jagged: true, speed: 7.8,
  },
  disgust: {
    label: 'DISGUST',
    color: '#A78BFA',
    secondary: '#10B981',
    hz: '2.9 Hz · RECOIL',
    insight: 'Pulls you away from wasteful impulse habits.',
    bodyCue: 'BODY CUE: Wrinkled nose, lifted cheeks, curled upper lip.',
    gestureCue: 'GESTURE: Waving hand in dismissal, angling torso away.',
    freq: 2.9, amp: 17, jitter: 0.4, jagged: false, speed: 3.0,
  },
  guilt: {
    label: 'GUILT & SHAME',
    color: '#9CA3AF',
    secondary: '#8B5CF6',
    hz: '1.1 Hz · DROOP',
    insight: 'Nudges you to reset and adjust habits.',
    bodyCue: 'BODY CUE: Downward gaze, tucked posture, tense neck.',
    gestureCue: 'GESTURE: Hand behind neck, self-soothing arm cross.',
    freq: 1.1, amp: 9, jitter: 0.05, jagged: false, speed: 1.4,
  },
  sad: {
    label: 'SADNESS',
    color: '#64748B',
    secondary: '#8B5CF6',
    hz: '0.6 Hz · LOW DRAIN',
    insight: 'Slows you down to review and recover.',
    bodyCue: 'BODY CUE: Drooping eyelids, inner brows up, slumped torso.',
    gestureCue: 'GESTURE: Touching face, hugging oneself, slow heavy hands.',
    freq: 0.7, amp: 6, jitter: 0.02, jagged: false, speed: 0.9,
  },
};

const LIGHT_EMOTION_COLORS = {
  happy: { color: '#059669', secondary: '#059669' },
  surprise: { color: '#059669', secondary: '#7C3AED' },
  anxiety: { color: '#D97706', secondary: '#7C3AED' },
  anger: { color: '#7C3AED', secondary: '#DC2626' },
  fear: { color: '#DC2626', secondary: '#B91C1C' },
  disgust: { color: '#7C3AED', secondary: '#059669' },
  guilt: { color: '#475569', secondary: '#7C3AED' },
  sad: { color: '#475569', secondary: '#64748B' },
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

function computeStickmanTargetPose(cx, baseY, emoKey, t) {
  let bounceY = 0;
  let leanX = 0;
  let headTilt = 0;
  let shakeX = 0;
  let seated = false;

  if (emoKey === 'happy') bounceY = -Math.abs(Math.sin(t * 4.2)) * 8;
  else if (emoKey === 'surprise') { leanX = -6; bounceY = -4; }
  else if (emoKey === 'anxiety') shakeX = Math.sin(t * 14) * 1.6;
  else if (emoKey === 'anger') { bounceY = Math.sin(t * 9) * 1.5; leanX = 3; }
  else if (emoKey === 'fear') { shakeX = Math.sin(t * 28) * 2.8; bounceY = Math.abs(Math.sin(t * 18)) * 2; }
  else if (emoKey === 'disgust') leanX = -8;
  else if (emoKey === 'guilt') headTilt = 5;
  else if (emoKey === 'sad') { seated = true; bounceY = 18; }

  const hipX = cx + leanX * 0.4 + shakeX;
  const hipY = baseY - 26 + bounceY;
  const shoulderX = cx + leanX + shakeX;
  const shoulderY = hipY - 26;
  const headX = shoulderX + (emoKey === 'guilt' ? 4 : 0);
  const headY = shoulderY - 14 + headTilt;

  let lElbowX = shoulderX - 6; let lElbowY = shoulderY + 12;
  let lHandX = shoulderX - 9; let lHandY = hipY + 4;
  let rElbowX = shoulderX + 6; let rElbowY = shoulderY + 12;
  let rHandX = shoulderX + 9; let rHandY = hipY + 4;

  if (emoKey === 'happy') {
    const wave = Math.sin(t * 6) * 4;
    lElbowX = shoulderX - 8; lElbowY = shoulderY - 5 + wave * 0.5;
    lHandX = shoulderX - 16; lHandY = shoulderY - 14 + wave;
    rElbowX = shoulderX + 8; rElbowY = shoulderY - 5 - wave * 0.5;
    rHandX = shoulderX + 16; rHandY = shoulderY - 14 - wave;
  } else if (emoKey === 'surprise') {
    lElbowX = shoulderX - 8; lElbowY = shoulderY - 2; lHandX = shoulderX - 14; lHandY = shoulderY - 8;
    rElbowX = shoulderX + 8; rElbowY = shoulderY - 2; rHandX = shoulderX + 14; rHandY = shoulderY - 8;
  } else if (emoKey === 'anxiety') {
    rElbowX = shoulderX + 10; rElbowY = shoulderY + 6; rHandX = headX + 4; rHandY = headY + 7;
    lElbowX = shoulderX - 6; lElbowY = shoulderY + 10; lHandX = shoulderX - 11; lHandY = shoulderY + 18;
  } else if (emoKey === 'anger') {
    lElbowX = shoulderX - 13; lElbowY = shoulderY + 13; lHandX = hipX - 4; lHandY = hipY;
    rElbowX = shoulderX + 13; rElbowY = shoulderY + 13; rHandX = hipX + 4; rHandY = hipY;
  } else if (emoKey === 'fear') {
    const vib = Math.sin(t * 24) * 2;
    lElbowX = shoulderX - 9; lElbowY = shoulderY - 3 + vib; lHandX = shoulderX - 14; lHandY = shoulderY - 10 + vib;
    rElbowX = shoulderX + 9; rElbowY = shoulderY - 3 - vib; rHandX = shoulderX + 14; rHandY = shoulderY - 10 - vib;
  } else if (emoKey === 'disgust') {
    rElbowX = shoulderX + 16; rElbowY = shoulderY - 4; rHandX = shoulderX + 20; rHandY = shoulderY - 10;
    lElbowX = shoulderX - 5; lElbowY = shoulderY + 10; lHandX = shoulderX - 10; lHandY = shoulderY + 16;
  } else if (emoKey === 'guilt') {
    lElbowX = shoulderX - 11; lElbowY = shoulderY - 4; lHandX = headX - 6; lHandY = headY;
    rElbowX = shoulderX + 5; rElbowY = shoulderY + 11; rHandX = shoulderX + 9; rHandY = shoulderY + 18;
  }

  let lKneeX; let lKneeY; let lFootX; let lFootY;
  let rKneeX; let rKneeY; let rFootX; let rFootY;

  if (seated) {
    rKneeX = hipX + 12; rKneeY = hipY + 6; rFootX = hipX + 16; rFootY = baseY;
    lKneeX = hipX - 10; lKneeY = hipY + 8; lFootX = hipX - 12; lFootY = baseY;
  } else {
    const tap = emoKey === 'anxiety' ? Math.abs(Math.sin(t * 10)) * 4 : 0;
    const kneeShake = emoKey === 'fear' ? Math.sin(t * 30) * 3 : 0;
    lKneeX = hipX - 8 + kneeShake; lKneeY = hipY + 14; lFootX = hipX - 11; lFootY = baseY;
    rKneeX = hipX + 8 - kneeShake; rKneeY = hipY + 14; rFootX = hipX + 11; rFootY = baseY - tap;
  }

  return {
    headX, headY, shoulderX, shoulderY, hipX, hipY,
    lElbowX, lElbowY, lHandX, lHandY,
    rElbowX, rElbowY, rHandX, rHandY,
    lKneeX, lKneeY, lFootX, lFootY,
    rKneeX, rKneeY, rFootX, rFootY,
  };
}

function drawRadarReticle(ctx, cx, cy, radius, t, light, accentColor) {
  ctx.save();
  const ringCol = light ? 'rgba(15, 23, 42, 0.11)' : 'rgba(255, 255, 255, 0.09)';
  const tickCol = light ? 'rgba(124, 58, 237, 0.28)' : 'rgba(139, 92, 246, 0.34)';

  [radius, radius * 0.68, radius * 0.38].forEach((r, idx) => {
    ctx.beginPath();
    ctx.strokeStyle = idx === 0 ? tickCol : ringCol;
    ctx.lineWidth = 1;
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.strokeStyle = ringCol;
  ctx.beginPath();
  ctx.moveTo(cx - radius - 6, cy);
  ctx.lineTo(cx + radius + 6, cy);
  ctx.moveTo(cx, cy - radius - 6);
  ctx.lineTo(cx, cy + radius + 6);
  ctx.stroke();

  ctx.strokeStyle = tickCol;
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? radius - 5 : radius - 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.stroke();
  }

  const sweep = (t * 0.85) % (Math.PI * 2);
  ctx.beginPath();
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = light ? 0.35 : 0.45;
  ctx.lineWidth = 1.5;
  ctx.arc(cx, cy, radius, sweep, sweep + 0.65);
  ctx.stroke();
  ctx.restore();
}

export default function BehavioralFrequencyPanel({ expenses, budget, animationTick = 0, theme = 'dark' }) {
  const [selectedMode, setSelectedMode] = useState('auto');
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const visibleRef = useRef(true);
  const timeRef = useRef(0.8);
  const lastTsRef = useRef(0);
  const poseRef = useRef(null);

  useEffect(() => {
    if (animationTick > 0) setSelectedMode('auto');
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
    const effectiveBudget = budget > 0 ? budget : Math.max(50000, total * 1.4);
    const ratio = total / Math.max(1, effectiveBudget);
    const last = items[items.length - 1] || null;
    const avg = total / Math.max(1, items.length);

    let autoEmotion = 'happy';
    if (!items.length) autoEmotion = 'happy';
    else if (ratio >= 1.2) autoEmotion = 'sad';
    else if (ratio >= 0.95) autoEmotion = 'fear';
    else if (last && last.impulse && ratio >= 0.65) autoEmotion = 'disgust';
    else if (last && last.amount > avg * 1.85 && ratio >= 0.7) autoEmotion = 'anger';
    else if (last && last.amount > avg * 1.75) autoEmotion = 'surprise';
    else if (ratio >= 0.85) autoEmotion = 'guilt';
    else if (ratio >= 0.65) autoEmotion = 'anxiety';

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

    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const paint = (dt = 0.016) => {
      const width = Math.max(240, Math.round(stage.clientWidth || 360));
      const height = Math.max(196, Math.round(stage.clientHeight || 236));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(width * dpr);
      const targetH = Math.floor(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const { activeEmotionKey: emoKey, emo: currentEmo, emoPalette: pal, isLight: light, ratio } = liveRef.current;
      const t = timeRef.current;
      const intensity = clamp(0.32 + ratio * 0.7, 0.32, 1.25);
      const mintBar = light ? '#059669' : '#10B981';
      const violetMid = light ? 'rgba(124, 58, 237, 0.72)' : 'rgba(139, 92, 246, 0.68)';
      const violetBase = light ? 'rgba(124, 58, 237, 0.14)' : 'rgba(139, 92, 246, 0.16)';

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const baseY = height - 26;
      const reticleCx = Math.max(70, Math.min(92, width * 0.24));
      const reticleCy = baseY - 38;
      const reticleRadius = Math.min(54, height * 0.28);

      drawRadarReticle(ctx, reticleCx, reticleCy, reticleRadius, t, light, pal.color);

      ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(14, baseY);
      ctx.lineTo(width - 14, baseY);
      ctx.stroke();

      const specStartX = reticleCx + reticleRadius + 16;
      const specEndX = width - 14;
      const specWidth = Math.max(70, specEndX - specStartX);
      const barCount = width < 340 ? 12 : 16;
      const barGap = 4;
      const barW = Math.max(3, (specWidth - barGap * (barCount - 1)) / barCount);
      const maxBarH = Math.max(58, baseY - 46);

      for (let i = 0; i < barCount; i += 1) {
        const pct = i / Math.max(1, barCount - 1);
        const envelope = 0.4 + 0.6 * Math.sin(pct * Math.PI);
        const waveA = 0.5 + 0.5 * Math.sin(pct * Math.PI * 2.2 * currentEmo.freq - t * (currentEmo.speed * 1.15));
        const waveB = 0.5 + 0.5 * Math.cos(pct * Math.PI * 4.1 + t * (currentEmo.speed * 0.85));
        const jitterTerm = currentEmo.jitter > 0 ? Math.abs(Math.sin(i * 11.7 + t * 18)) * 0.25 * currentEmo.jitter : 0;
        const level = clamp((0.18 + (waveA * 0.52 + waveB * 0.3 + jitterTerm) * envelope) * intensity, 0.12, 1);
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

      const waveMidY = baseY - maxBarH * 0.44;
      ctx.save();
      const grad = ctx.createLinearGradient(specStartX, 0, specEndX, 0);
      grad.addColorStop(0, pal.color);
      grad.addColorStop(0.55, pal.secondary);
      grad.addColorStop(1, pal.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.1;
      ctx.shadowColor = pal.color;
      ctx.shadowBlur = light ? 3 : 9;
      ctx.beginPath();

      const steps = 84;
      const dynamicAmp = currentEmo.amp * clamp(0.75 + ratio * 0.45, 0.75, 1.3);
      for (let i = 0; i <= steps; i += 1) {
        const pct = i / steps;
        const x = specStartX + (specEndX - specStartX) * pct;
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

      const target = computeStickmanTargetPose(reticleCx, baseY, emoKey, t);
      if (!poseRef.current || reduced) {
        poseRef.current = { ...target };
      } else {
        const alpha = clamp(1 - Math.exp(-11 * Math.max(0.016, dt)), 0.14, 0.6);
        Object.keys(target).forEach((key) => {
          poseRef.current[key] = lerp(poseRef.current[key], target[key], alpha);
        });
      }

      const p = poseRef.current;
      ctx.save();
      ctx.strokeStyle = pal.color;
      ctx.fillStyle = pal.color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = pal.color;
      ctx.shadowBlur = light ? 4 : 10;

      ctx.beginPath();
      ctx.arc(p.headX, p.headY, 9.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.6;
      if (emoKey === 'happy') {
        ctx.beginPath();
        ctx.arc(p.headX, p.headY + 1, 4.3, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (emoKey === 'surprise') {
        ctx.beginPath();
        ctx.arc(p.headX - 3, p.headY - 1, 1.4, 0, Math.PI * 2);
        ctx.arc(p.headX + 3, p.headY - 1, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.fillText('!', p.headX + 14, p.headY - 9 + Math.sin(t * 8) * 2);
      } else if (emoKey === 'anger') {
        ctx.beginPath();
        ctx.moveTo(p.headX - 5, p.headY - 3); ctx.lineTo(p.headX - 1, p.headY - 1);
        ctx.moveTo(p.headX + 5, p.headY - 3); ctx.lineTo(p.headX + 1, p.headY - 1);
        ctx.stroke();
      } else if (emoKey === 'sad' || emoKey === 'guilt') {
        ctx.beginPath();
        ctx.arc(p.headX, p.headY + 5, 3.4, 1.15 * Math.PI, 1.85 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(p.shoulderX, p.shoulderY); ctx.lineTo(p.hipX, p.hipY);
      ctx.moveTo(p.shoulderX, p.shoulderY + 3); ctx.lineTo(p.lElbowX, p.lElbowY); ctx.lineTo(p.lHandX, p.lHandY);
      ctx.moveTo(p.shoulderX, p.shoulderY + 3); ctx.lineTo(p.rElbowX, p.rElbowY); ctx.lineTo(p.rHandX, p.rHandY);
      ctx.moveTo(p.hipX, p.hipY); ctx.lineTo(p.lKneeX, p.lKneeY); ctx.lineTo(p.lFootX, p.lFootY);
      ctx.moveTo(p.hipX, p.hipY); ctx.lineTo(p.rKneeX, p.rKneeY); ctx.lineTo(p.rFootX, p.rFootY);
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    };

    let io = null;
    if ('IntersectionObserver' in window) {
      io = new window.IntersectionObserver(
        (entries) => { visibleRef.current = Boolean(entries[0]?.isIntersecting); },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    let ro = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(() => paint(0.016));
      ro.observe(stage);
    }

    if (reduced) {
      paint(0.016);
      return () => {
        if (io) io.disconnect();
        if (ro) ro.disconnect();
      };
    }

    let rafId = null;
    const tick = (ts) => {
      rafId = window.requestAnimationFrame(tick);
      if (!visibleRef.current || document.hidden) return;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000 || 0.016);
      lastTsRef.current = ts;
      timeRef.current += dt;
      paint(dt);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
    };
  }, []);

  return (
    <article id="behavioral-frequency" className="glass-card frequency-panel" aria-labelledby="frequency-panel-title">
      <header className="panel-head">
        <div>
          <p className="card-kicker">
            <span className="live-dot-violet" aria-hidden="true" />
            PULSE // 8-EMOTION TELEMETRY
          </p>
          <h3 id="frequency-panel-title" className="card-heading">Frequency &amp; Stickman</h3>
        </div>
        <span
          className="emotion-status-pill mono-num"
          style={{ borderColor: emoPalette.color, color: emoPalette.color }}
        >
          <span className="emotion-dot" aria-hidden="true" style={{ backgroundColor: emoPalette.color }} />
          <span>STATE: {emo.label}</span>
        </span>
      </header>

      <div ref={stageRef} className="frequency-canvas-stage">
        <canvas
          ref={canvasRef}
          className="frequency-canvas"
          role="img"
          aria-label="Live frequency level bars and reactive 8-emotion stickman inside circular radar reticle"
        />
        <div className="frequency-canvas-badges mono-num" aria-hidden="true">
          <span className="freq-badge">{emo.hz}</span>
          <span className="freq-badge freq-badge-lvl" style={{ color: emoPalette.color }}>
            LVL {metrics.pctLevel}%
          </span>
        </div>
      </div>

      <div className="frequency-cues">
        <p className="frequency-insight">{emo.insight}</p>
        <p className="frequency-cue-line mono-num">{emo.bodyCue}</p>
        <p className="frequency-cue-line mono-num">{emo.gestureCue}</p>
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
