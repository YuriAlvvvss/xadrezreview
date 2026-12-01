import type { MoveClassification } from '../types/chess';

/**
 * Sintetizador tátil de sons de xadrez 100% via Web Audio API (zero arquivos de áudio).
 *
 * - `AudioContext` criado sob demanda (lazy) no primeiro disparo, que sempre ocorre após
 *   uma interação do usuário (tecla, clique ou toque), respeitando políticas de autoplay.
 * - Envelopes de ganho partindo/terminando em ~0 (rampas linear + exponencial) evitam estalos.
 * - Cooldown mínimo entre disparos mantém o áudio limpo ao segurar as setas do teclado.
 * - Qualquer falha (navegador restritivo, contexto bloqueado) é silenciada sem lançar erro.
 */

export type ChessSoundKind =
  | 'move'
  | 'capture'
  | 'castle'
  | 'promote'
  | 'check'
  | 'checkmate'
  | 'error'
  | 'success';

const MASTER_VOLUME = 0.55;
const COOLDOWN_MS = 50;
const SILENCE = 0.0001;

type AudioContextCtor = typeof AudioContext;

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let audioUnavailable = false;
let lastPlayedAt = Number.NEGATIVE_INFINITY;

function getAudioGraph(): { ctx: AudioContext; out: GainNode } | null {
  if (audioUnavailable || typeof window === 'undefined') return null;

  try {
    if (!audioCtx) {
      const w = window as unknown as {
        AudioContext?: AudioContextCtor;
        webkitAudioContext?: AudioContextCtor;
      };
      const Ctor = w.AudioContext || w.webkitAudioContext;
      if (!Ctor) {
        audioUnavailable = true;
        return null;
      }

      const ctx = new Ctor();

      // Compressor suave como rede de segurança contra picos ao sobrepor timbres
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 10;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.12;

      const gain = ctx.createGain();
      gain.gain.value = MASTER_VOLUME;
      gain.connect(compressor);
      compressor.connect(ctx.destination);

      audioCtx = ctx;
      masterGain = gain;
    }

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }

    return masterGain ? { ctx: audioCtx, out: masterGain } : null;
  } catch {
    audioUnavailable = true;
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/** Envelope percussivo sem estalos: ~0 → pico (ataque linear) → ~0 (decaimento exponencial). */
function applyEnvelope(
  param: AudioParam,
  t: number,
  peak: number,
  attack: number,
  decay: number,
): void {
  param.setValueAtTime(SILENCE, t);
  param.linearRampToValueAtTime(Math.max(peak, SILENCE * 2), t + attack);
  param.exponentialRampToValueAtTime(SILENCE, t + attack + decay);
}

interface TapOptions {
  freq: number;
  decay: number;
  bodyGain: number;
  noiseGain: number;
  filterFreq: number;
  q: number;
  pitchDrop?: number;
}

/** Toque de madeira: transiente de ruído filtrado (clique) + corpo senoidal curto com leve queda de afinação. */
function woodTap(ctx: AudioContext, out: AudioNode, t: number, o: TapOptions): void {
  const stopAt = t + o.decay + 0.06;

  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(o.filterFreq, t);
  bandpass.Q.setValueAtTime(o.q, t);
  const noiseEnv = ctx.createGain();
  noiseEnv.gain.value = SILENCE;
  applyEnvelope(noiseEnv.gain, t, o.noiseGain, 0.0015, o.decay * 0.55);
  noise.connect(bandpass);
  bandpass.connect(noiseEnv);
  noiseEnv.connect(out);
  noise.start(t);
  noise.stop(stopAt);

  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(o.freq, t);
  body.frequency.exponentialRampToValueAtTime(o.freq * (o.pitchDrop ?? 0.82), t + o.decay);
  const bodyEnv = ctx.createGain();
  bodyEnv.gain.value = SILENCE;
  applyEnvelope(bodyEnv.gain, t, o.bodyGain, 0.003, o.decay);
  body.connect(bodyEnv);
  bodyEnv.connect(out);
  body.start(t);
  body.stop(stopAt);
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  freq: number,
  duration: number,
  gain: number,
  type: OscillatorType = 'sine',
  endFreq?: number,
): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
  }
  const env = ctx.createGain();
  env.gain.value = SILENCE;
  applyEnvelope(env.gain, t, gain, 0.008, duration);
  osc.connect(env);
  env.connect(out);
  osc.start(t);
  osc.stop(t + duration + 0.06);
}

const MOVE_TAP: TapOptions = {
  freq: 440,
  decay: 0.075,
  bodyGain: 0.5,
  noiseGain: 0.55,
  filterFreq: 1900,
  q: 1.4,
};

const CAPTURE_TAP: TapOptions = {
  freq: 320,
  decay: 0.11,
  bodyGain: 0.62,
  noiseGain: 0.85,
  filterFreq: 2600,
  q: 0.9,
  pitchDrop: 0.75,
};

type SoundRecipe = (ctx: AudioContext, out: AudioNode, t: number) => void;

const RECIPES: Record<ChessSoundKind, SoundRecipe> = {
  move: (ctx, out, t) => {
    woodTap(ctx, out, t, MOVE_TAP);
  },
  capture: (ctx, out, t) => {
    woodTap(ctx, out, t, CAPTURE_TAP);
    woodTap(ctx, out, t + 0.014, {
      freq: 560,
      decay: 0.05,
      bodyGain: 0.22,
      noiseGain: 0.35,
      filterFreq: 3400,
      q: 1.6,
    });
  },
  castle: (ctx, out, t) => {
    woodTap(ctx, out, t, MOVE_TAP);
    woodTap(ctx, out, t + 0.075, { ...MOVE_TAP, freq: 400 });
  },
  promote: (ctx, out, t) => {
    woodTap(ctx, out, t, MOVE_TAP);
    tone(ctx, out, t + 0.04, 659.25, 0.12, 0.11);
    tone(ctx, out, t + 0.1, 830.61, 0.12, 0.1);
    tone(ctx, out, t + 0.16, 987.77, 0.18, 0.1);
  },
  check: (ctx, out, t) => {
    woodTap(ctx, out, t, { ...MOVE_TAP, noiseGain: 0.65 });
    tone(ctx, out, t + 0.012, 880, 0.16, 0.12, 'triangle');
    tone(ctx, out, t + 0.012, 1320, 0.12, 0.045);
  },
  checkmate: (ctx, out, t) => {
    woodTap(ctx, out, t, CAPTURE_TAP);
    tone(ctx, out, t + 0.03, 261.63, 0.42, 0.06);
    tone(ctx, out, t + 0.03, 523.25, 0.42, 0.07);
    tone(ctx, out, t + 0.03, 659.25, 0.42, 0.07);
    tone(ctx, out, t + 0.03, 783.99, 0.42, 0.07);
  },
  error: (ctx, out, t) => {
    woodTap(ctx, out, t, MOVE_TAP);
    tone(ctx, out, t + 0.03, 311.13, 0.24, 0.11, 'sine', 185);
  },
  success: (ctx, out, t) => {
    // Dois tons ascendentes curtos e discretos (C5 -> G5) para acerto no modo "Tentar novamente"
    tone(ctx, out, t, 523.25, 0.11, 0.095, 'sine');
    tone(ctx, out, t + 0.075, 783.99, 0.16, 0.11, 'sine');
  },
};

/**
 * Dispara um timbre curto. Nunca lança erro; respeita cooldown mínimo entre disparos.
 */
export function playChessSound(kind: ChessSoundKind): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowMs - lastPlayedAt < COOLDOWN_MS) return;

  const graph = getAudioGraph();
  if (!graph) return;

  lastPlayedAt = nowMs;

  try {
    RECIPES[kind](graph.ctx, graph.out, graph.ctx.currentTime + 0.005);
  } catch {
    // Ignora falhas pontuais de agendamento de nós de áudio
  }
}

/**
 * Prioridade ao avançar/saltar para um lance:
 * xeque-mate/xeque > erro (mistake/blunder, apenas partida principal) > promoção > roque > captura > movimento.
 */
export function getMoveSoundKind(
  san: string,
  classification?: MoveClassification,
): ChessSoundKind {
  if (san.includes('#')) return 'checkmate';
  if (san.includes('+')) return 'check';
  if (classification === 'mistake' || classification === 'blunder') return 'error';
  if (san.includes('=')) return 'promote';
  if (san.startsWith('O-O') || san.startsWith('0-0')) return 'castle';
  if (san.includes('x')) return 'capture';
  return 'move';
}
