'use client'

// From the owner's v0 design (Chat 8): a short canvas confetti burst in the game's indigo and yellow.

import { useEffect, useRef } from 'react'

type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  angle: number
  spin: number
  tilt: number
  tiltSpeed: number
  color: string
  round: boolean
}

const COUNT = 140
const DURATION_MS = 3600
const GRAVITY = 0.32
const DRAG = 0.985

const COLORS = ['#4f46e5', '#4f46e5', '#facc15', '#facc15', '#a5b4fc']

function createPieces(width: number, height: number, colors: string[]): Piece[] {
  const originY = height * 0.18
  return Array.from({ length: COUNT }, (_, i) => {
    const fromLeft = i % 2 === 0
    const originX = fromLeft ? width * 0.08 : width * 0.92
    const spread = (Math.random() - 0.5) * 0.9
    const direction = fromLeft ? -Math.PI / 3.2 + spread : -Math.PI + Math.PI / 3.2 + spread
    const speed = (Math.min(width, 520) / 520) * (9 + Math.random() * 9)
    return {
      x: originX,
      y: originY,
      vx: Math.cos(direction) * speed,
      vy: Math.sin(direction) * speed - 3,
      w: 6 + Math.random() * 5,
      h: 9 + Math.random() * 7,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.3,
      tilt: Math.random() * Math.PI,
      tiltSpeed: 0.08 + Math.random() * 0.12,
      color: colors[i % colors.length],
      round: Math.random() < 0.25,
    }
  })
}

export function Confetti({ delayMs = 350 }: { delayMs?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    const pieces = createPieces(width, height, COLORS)
    let frame = 0
    let start = 0

    const tick = (now: number) => {
      if (!start) start = now
      const elapsed = now - start
      const fade = Math.max(0, 1 - Math.max(0, elapsed - DURATION_MS * 0.65) / (DURATION_MS * 0.35))
      ctx.clearRect(0, 0, width, height)
      ctx.globalAlpha = fade

      for (const p of pieces) {
        p.vx *= DRAG
        p.vy = p.vy * DRAG + GRAVITY
        p.x += p.vx + Math.sin(p.tilt) * 0.6
        p.y += p.vy
        p.angle += p.spin
        p.tilt += p.tiltSpeed
        if (p.y > height + 20) continue

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.fillStyle = p.color
        if (p.round) {
          ctx.beginPath()
          ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillRect(-p.w / 2, (-p.h / 2) * Math.cos(p.tilt), p.w, p.h * Math.cos(p.tilt))
        }
        ctx.restore()
      }

      if (elapsed < DURATION_MS) frame = requestAnimationFrame(tick)
      else ctx.clearRect(0, 0, width, height)
    }

    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(tick)
    }, delayMs)

    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [delayMs])

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 size-full" />
}
