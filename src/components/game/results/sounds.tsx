'use client';

// Sounds from the owner's v0 design (branch v0/guess-screen-gearbox, Chat 12), made in the browser (no audio files):
// a bright chime when the best car's row lands, and a drumroll with a crash just before the score reveals. Phones
// only play sound after a tap; the tap on "Piyasa Bilgini Gör" that opens the results is that tap.

import { useEffect } from "react";

let audioContext: AudioContext | null = null
let lastChimeAt = 0

function getContext() {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  audioContext ??= new Ctor()
  return audioContext
}

function playChime() {
  const ctx = getContext()
  if (!ctx) return
  // The demo board renders the same screen several times; one chime is enough.
  if (performance.now() - lastChimeAt < 400) return
  lastChimeAt = performance.now()
  if (ctx.state === 'suspended') void ctx.resume()

  const now = ctx.currentTime
  const master = ctx.createGain()
  master.gain.value = 0.22
  master.connect(ctx.destination)

  const notes = [1046.5, 1318.5, 1568, 2093]
  notes.forEach((freq, i) => {
    const start = now + i * 0.07
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.9, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.001, start + (i === notes.length - 1 ? 1.1 : 0.45))
    osc.connect(gain).connect(master)
    osc.start(start)
    osc.stop(start + 1.2)
  })

  const shimmerStart = now + 0.28
  const shimmer = ctx.createOscillator()
  const shimmerGain = ctx.createGain()
  shimmer.type = 'sine'
  shimmer.frequency.setValueAtTime(3136, shimmerStart)
  shimmer.frequency.exponentialRampToValueAtTime(4186, shimmerStart + 0.5)
  shimmerGain.gain.setValueAtTime(0, shimmerStart)
  shimmerGain.gain.linearRampToValueAtTime(0.25, shimmerStart + 0.02)
  shimmerGain.gain.exponentialRampToValueAtTime(0.001, shimmerStart + 0.8)
  shimmer.connect(shimmerGain).connect(master)
  shimmer.start(shimmerStart)
  shimmer.stop(shimmerStart + 0.85)
}

let noiseBuffer: AudioBuffer | null = null
let lastDrumAt = 0

function getNoise(ctx: AudioContext) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer
  const length = ctx.sampleRate * 1.5
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return noiseBuffer
}

function snareHit(ctx: AudioContext, out: AudioNode, start: number, level: number) {
  const noise = ctx.createBufferSource()
  noise.buffer = getNoise(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1800
  filter.Q.value = 0.7
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(level, start + 0.003)
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09)
  noise.connect(filter).connect(gain).connect(out)
  noise.start(start, Math.random() * 1.2, 0.1)

  const body = ctx.createOscillator()
  const bodyGain = ctx.createGain()
  body.type = 'triangle'
  body.frequency.setValueAtTime(220, start)
  body.frequency.exponentialRampToValueAtTime(140, start + 0.05)
  bodyGain.gain.setValueAtTime(level * 0.5, start)
  bodyGain.gain.exponentialRampToValueAtTime(0.001, start + 0.06)
  body.connect(bodyGain).connect(out)
  body.start(start)
  body.stop(start + 0.07)
}

function crash(ctx: AudioContext, out: AudioNode, start: number) {
  const noise = ctx.createBufferSource()
  noise.buffer = getNoise(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 4500
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(0.55, start + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.001, start + 1.4)
  noise.connect(filter).connect(gain).connect(out)
  noise.start(start, 0, 1.45)

  const boom = ctx.createOscillator()
  const boomGain = ctx.createGain()
  boom.type = 'sine'
  boom.frequency.setValueAtTime(110, start)
  boom.frequency.exponentialRampToValueAtTime(45, start + 0.35)
  boomGain.gain.setValueAtTime(0.9, start)
  boomGain.gain.exponentialRampToValueAtTime(0.001, start + 0.45)
  boom.connect(boomGain).connect(out)
  boom.start(start)
  boom.stop(start + 0.5)
}

function playDrumroll(durationMs: number) {
  const ctx = getContext()
  if (!ctx) return
  // The demo board renders the same screen several times; one drumroll is enough.
  if (performance.now() - lastDrumAt < 400) return
  lastDrumAt = performance.now()
  if (ctx.state === 'suspended') void ctx.resume()

  const master = ctx.createGain()
  master.gain.value = 0.35
  master.connect(ctx.destination)

  const now = ctx.currentTime + 0.02
  const duration = durationMs / 1000
  let t = 0
  while (t < duration) {
    const progress = t / duration
    const level = 0.12 + progress * progress * 0.55
    snareHit(ctx, master, now + t, level * (0.85 + Math.random() * 0.3))
    t += 0.075 - progress * 0.042
  }
  crash(ctx, master, now + duration)
}

/** Plays the chime `at` ms after mounting. */
export function BestRowChime({ at }: { at: number }) {
  useEffect(() => {
    const unlock = () => {
      const ctx = getContext();
      if (ctx?.state === "suspended") void ctx.resume();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    const timer = window.setTimeout(playChime, at);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", unlock);
    };
  }, [at]);
  return null;
}

/** Plays the drumroll from `startAt` ms after mounting, for `duration` ms, ending on a crash. */
export function DrumrollCue({ startAt, duration }: { startAt: number; duration: number }) {
  useEffect(() => {
    const timer = window.setTimeout(() => playDrumroll(duration), startAt);
    return () => window.clearTimeout(timer);
  }, [startAt, duration]);
  return null;
}
