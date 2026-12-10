'use client'
import { useEffect, useRef } from 'react'

/** Animated audio visualizer for audio-only releases (Visual Studio styles: bars / wave / ring). */
export default function Visualizer({ style, color, playing, className }: { style: 'bars' | 'wave' | 'ring'; color: string; playing: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const playingRef = useRef(playing)
  playingRef.current = playing

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    let raf = 0, t = 0, energy = 0
    const resize = () => {
      const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2)
      c.width = Math.max(1, r.width * d); c.height = Math.max(1, r.height * d)
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(c)
    const N = 48
    const draw = () => {
      energy += ((playingRef.current ? 1 : 0.15) - energy) * 0.05
      t += 0.016 * (0.4 + energy)
      const { width: w, height: h } = c
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color; ctx.strokeStyle = color
      ctx.shadowColor = color; ctx.shadowBlur = 18
      const amp = (i: number) => {
        const x = i / N
        return energy * (0.35 + 0.65 * Math.abs(Math.sin(t * 2.1 + x * 9) * Math.cos(t * 1.3 + x * 4.7)) * (1 - Math.abs(x - 0.5)))
      }
      if (style === 'bars') {
        const bw = w / N
        for (let i = 0; i < N; i++) {
          const bh = Math.max(4, amp(i) * h * 0.8)
          ctx.globalAlpha = 0.85
          ctx.fillRect(i * bw + bw * 0.18, h - bh, bw * 0.64, bh)
        }
      } else if (style === 'wave') {
        ctx.lineWidth = Math.max(2, w / 200); ctx.globalAlpha = 0.9
        for (let k = 0; k < 3; k++) {
          ctx.beginPath()
          for (let x = 0; x <= w; x += 4) {
            const p = x / w
            const y = h / 2 + Math.sin(p * 10 + t * 3 + k) * h * 0.25 * energy * (1 - Math.abs(p - 0.5) * 1.4) * (1 - k * 0.25)
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
          }
          ctx.globalAlpha = 0.9 - k * 0.25; ctx.stroke()
        }
      } else {
        const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.28
        ctx.lineWidth = Math.max(2, w / 160); ctx.lineCap = 'round'; ctx.globalAlpha = 0.9
        for (let i = 0; i < N * 1.5; i++) {
          const a = (i / (N * 1.5)) * Math.PI * 2, l = R * 0.12 + amp(i % N) * R * 0.7
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R)
          ctx.lineTo(cx + Math.cos(a) * (R + l), cy + Math.sin(a) * (R + l)); ctx.stroke()
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [style, color])

  return <canvas ref={ref} className={className} aria-hidden />
}
