import type { Paper } from '../types'
import { APP_NAME, getConfiguredShareUrl } from '../config/app'

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 8): number {
  const words = text.replace(/\s+/g, ' ').trim().split(' ')
  let line = ''
  let lines = 0
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i]
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y)
      y += lineHeight
      lines += 1
      line = words[i]
      if (lines >= maxLines - 1) {
        // ellipsize remainder
        let rest = line
        while (i + 1 < words.length) { i++; rest += ` ${words[i]}` }
        while (ctx.measureText(rest + '…').width > maxWidth && rest.length > 10) {
          rest = rest.slice(0, -2).trimEnd()
        }
        ctx.fillText(rest + '…', x, y)
        return y + lineHeight
      }
    } else {
      line = test
    }
  }
  if (line) {
    ctx.fillText(line, x, y)
    y += lineHeight
  }
  return y
}

function heroGradientForLabel(label: string): [string, string] {
  const key = (label || '').toLowerCase()
  if (/\b(ent|otolaryng|ear|nose|throat|hearing|vestibul)\b/.test(key)) return ['#E63946', '#9F1239']
  if (/\b(cardio|heart|cv|myocard|coronary|arrhythm)\b/.test(key)) return ['#DC2626', '#7F1D1D']
  if (/\b(emerg|icu|critical|trauma|acute)\b/.test(key)) return ['#EA580C', '#9A3412']
  if (/\b(surg|operative|periop|anesth)\b/.test(key)) return ['#2563EB', '#1E3A8A']
  if (/\b(general|internal|primary|medicine)\b/.test(key)) return ['#059669', '#065F46']
  if (/\b(pediat|neonat|child)\b/.test(key)) return ['#7C3AED', '#4C1D95']
  return ['#E11D48', '#1D4ED8']
}

export async function buildStoryCardPng(paper: Paper, opts?: { specialtyLabel?: string; appShareUrl?: string; summaryText?: string }): Promise<Blob> {
  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')

  const [g1, g2] = heroGradientForLabel(opts?.specialtyLabel || paper.studyType || '')
  const summary = (opts?.summaryText || paper.keyExcerpt || '').trim()

  // Background
  ctx.fillStyle = '#F1F2F4'
  ctx.fillRect(0, 0, W, H)

  // Hero banner
  const heroH = 470
  const grad = ctx.createLinearGradient(0, 0, W, heroH)
  grad.addColorStop(0, g1)
  grad.addColorStop(1, g2)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, heroH)

  // subtle pattern
  ctx.save()
  ctx.globalAlpha = 0.14
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2
  for (let i = -200; i < W + 200; i += 80) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.quadraticCurveTo(i + 160, heroH * 0.45, i - 40, heroH)
    ctx.stroke()
  }
  ctx.globalAlpha = 0.12
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(W - 120, 80, 220, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Hero pills
  const pill = (text: string, x: number, y: number, bg: string) => {
    ctx.font = '700 24px "Plus Jakarta Sans", Arial, sans-serif'
    const padX = 22
    const w = ctx.measureText(text).width + padX * 2
    ctx.fillStyle = bg
    const r = 26
    ctx.beginPath()
    ctx.roundRect(x, y, w, 52, r)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(text, x + padX, y + 34)
    return w
  }
  pill((paper.studyType || 'RESEARCH').toUpperCase(), 64, 56, 'rgba(255,255,255,0.22)')
  const j = (paper.journal || '').slice(0, 28)
  const yr = (paper.date || '').match(/\b(19|20)\d{2}\b/)?.[0] || ''
  ctx.font = '700 24px "Plus Jakarta Sans", Arial, sans-serif'
  const jrText = yr ? `${j} · ${yr}` : j
  const jw = ctx.measureText(jrText).width + 44
  pill(jrText, W - 64 - jw, 56, 'rgba(0,0,0,0.20)')

  // Hero big label
  ctx.fillStyle = 'rgba(255,255,255,0.24)'
  ctx.font = '800 150px "Plus Jakarta Sans", Arial, sans-serif'
  const mono = (paper.journal || 'J').replace(/[^A-Za-z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 3).map(p => p[0].toUpperCase()).join('') || 'JS'
  ctx.fillText(mono, 64, heroH - 90)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif'
  ctx.fillText('EVIDENCE SNAPSHOT', 68, heroH - 52)

  // white card body
  const cardY = heroH - 30
  const cardH = H - cardY - 120
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.roundRect(48, cardY, W - 96, cardH, 36)
  ctx.fill()
  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 1
  ctx.stroke()

  // Headline
  ctx.fillStyle = '#111827'
  ctx.font = '700 44px "Plus Jakarta Sans", Arial, sans-serif'
  let y = cardY + 72
  y = wrapText(ctx, paper.title || '', 96, y, W - 192, 56, 3)
  y += 18

  // blurb
  ctx.fillStyle = '#4B5563'
  ctx.font = '400 30px "Plus Jakarta Sans", Arial, sans-serif'
  y = wrapText(ctx, summary, 96, y, W - 192, 44, 6)
  y += 24

  // meta
  ctx.fillStyle = '#6B7280'
  ctx.font = '600 24px "Plus Jakarta Sans", Arial, sans-serif'
  const meta = `${paper.authors || 'PubMed'} • ${paper.date || ''}`
  ctx.fillText(meta.slice(0, 70), 96, cardY + cardH - 72)

  // footer brand
  ctx.fillStyle = '#E63946'
  ctx.fillRect(0, H - 90, W, 90)
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 30px "Plus Jakarta Sans", Arial, sans-serif'
  ctx.fillText(APP_NAME, 64, H - 34)
  ctx.font = '600 22px "Plus Jakarta Sans", Arial, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  const url = getConfiguredShareUrl().replace(/^https?:\/\//, '')
  const right = (url || 'PubMed research, simplified').slice(0, 42)
  const rw = ctx.measureText(right).width
  ctx.fillText(right, W - 64 - rw, H - 36)

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png')
  })
  return blob
}

export function storyCardFilename(paper: Paper): string {
  const id = (paper.pmid || 'paper').replace(/[^a-z0-9]/gi, '')
  return `journal-surfer-${id}.png`
}
