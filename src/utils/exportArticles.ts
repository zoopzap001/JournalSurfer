import { jsPDF } from 'jspdf'
import { APP_NAME, DEFAULT_SHARE_TAGLINE, getConfiguredShareUrl } from '../config/app'
import type { SavedArticle } from '../types'

export type PdfMode = 'excerpt' | 'full'

export interface ShareOptions {
  includeSignature?: boolean
  appShareUrl?: string
}

function shareSignature(opts?: ShareOptions): string {
  if (!opts?.includeSignature) return ''
  const url = getConfiguredShareUrl()
  const lines = [
    '—',
    `Shared via ${APP_NAME} — ${DEFAULT_SHARE_TAGLINE}`,
  ]
  if (url) lines.push(url)
  return lines.join('\n')
}

const CSV_HEADERS = [
  'PMID',
  'Title',
  'Authors',
  'Journal',
  'Publication Date',
  'Study Type',
  'Key Excerpt',
  'Full Abstract',
  'PubMed URL',
  'Saved Date',
  'Tag/Note',
]

function csvCell(value: string): string {
  const safe = value.replace(/\r\n|\r|\n/g, ' ')
  return /[",]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** RFC-4180 CSV with UTF-8 BOM for Excel/Sheets compatibility. */
export function toCSV(articles: SavedArticle[]): string {
  const rows = [CSV_HEADERS.join(',')]
  for (const a of articles) {
    const tagNote = [a.tag, a.note].filter(Boolean).join(' — ')
    const cells = [
      a.pmid,
      a.title,
      a.authorsFull || a.authors,
      a.journalFull || a.journal,
      a.date,
      a.studyType,
      a.keyExcerpt,
      a.abstract,
      a.url,
      new Date(a.savedAt).toISOString(),
      tagNote,
    ]
    rows.push(cells.map(csvCell).join(','))
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`
}

/** Plain-text citation digest for WhatsApp, email, or clipboard. */
export function toDigest(articles: SavedArticle[], opts?: ShareOptions): string {
  const body = articles
    .map((a, i) => {
      const tagNote = [a.tag, a.note].filter(Boolean).join(' — ')
      return [
        `${i + 1}. ${a.authorsFull || a.authors} (${a.date}). ${a.title}.`,
        `${a.journalFull || a.journal}. PMID: ${a.pmid}. ${a.url}`,
        a.keyExcerpt ? `Key excerpt: ${a.keyExcerpt}` : '',
        tagNote ? `Note: ${tagNote}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n\n')
  const sig = shareSignature(opts)
  return sig ? `${body}\n\n${sig}` : body
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10)
}

export function csvFilename(): string {
  return `journal-surfer-${dateStamp()}.csv`
}

export function pdfFilename(mode: PdfMode): string {
  return `journal-surfer-${mode}-${dateStamp()}.pdf`
}

/**
 * Selectable-text PDF built with jsPDF text primitives only
 * (no html2canvas, no doc.html(), no addJS()).
 */
export function buildPdfBlob(articles: SavedArticle[], mode: PdfMode, opts?: ShareOptions): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 48
  const contentWidth = pageWidth - margin * 2
  const bottomLimit = pageHeight - 52
  let y = margin + 10

  const ensureSpace = (needed: number) => {
    if (y + needed <= bottomLimit) return
    doc.addPage()
    y = margin
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(15, 23, 42)
  doc.text('Journal Surfer — Saved PubMed Papers', margin, y)
  y += 20
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `${articles.length} ${articles.length === 1 ? 'paper' : 'papers'} · ${mode === 'full' ? 'Key excerpt + full abstract' : 'Key excerpts only'} · Exported ${dateStamp()}`,
    margin,
    y,
  )
  y += 14
  doc.setDrawColor(203, 213, 225)
  doc.line(margin, y, pageWidth - margin, y)
  y += 22

  articles.forEach((a, index) => {
    const tagNote = [a.tag, a.note].filter(Boolean).join(' — ')
    ensureSpace(90)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(13, 148, 136)
    doc.text(
      `${String(index + 1).padStart(2, '0')}  ·  ${a.journal}  ·  ${a.date}  ·  ${a.studyType}  ·  PMID ${a.pmid}`,
      margin,
      y,
    )
    y += 16

    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    const titleLines = doc.splitTextToSize(a.title, contentWidth) as string[]
    for (const line of titleLines) {
      ensureSpace(16)
      doc.text(line, margin, y)
      y += 16
    }
    y += 3

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(100, 116, 139)
    const authorsLines = doc.splitTextToSize(
      a.authorsFull || a.authors,
      contentWidth,
    ) as string[]
    for (const line of authorsLines) {
      ensureSpace(12)
      doc.text(line, margin, y)
      y += 12
    }
    y += 8

    const writeBlock = (heading: string, body: string, accent = false) => {
      if (!body) return
      ensureSpace(30)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.setTextColor(accent ? 13 : 71, accent ? 148 : 85, accent ? 136 : 105)
      doc.text(heading.toUpperCase(), margin, y)
      y += 13

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.setTextColor(30, 41, 59)
      const lines = doc.splitTextToSize(body, contentWidth) as string[]
      for (const line of lines) {
        ensureSpace(14)
        doc.text(line, margin, y)
        y += 14
      }
      y += 8
    }

    writeBlock('Key excerpt', a.keyExcerpt, true)
    if (mode === 'full') writeBlock('Full abstract', a.abstract)
    if (tagNote) writeBlock('Tag / Note', tagNote)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(13, 148, 136)
    ensureSpace(24)
    doc.text(a.url, margin, y)
    y += 22
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, y - 8, pageWidth - margin, y - 8)
    y += 6
  })

  const pages = doc.getNumberOfPages()
  const footerUrl = getConfiguredShareUrl()
  const footerLeft = opts?.includeSignature
    ? `${APP_NAME} — ${DEFAULT_SHARE_TAGLINE}${footerUrl ? ` · ${footerUrl}` : ''}`
    : 'PubMed content · verbatim excerpts, no AI rewriting'
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(footerLeft, margin, pageHeight - 24, { maxWidth: contentWidth - 40 })
    doc.text(`${page} / ${pages}`, pageWidth - margin, pageHeight - 24, {
      align: 'right',
    })
  }

  return doc.output('blob')
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Use native file share when available (Web Share API Level 2).
 * Ignores AbortError; returns true if handed to the native share sheet,
 * false when the caller should fall back to a download.
 */
export async function shareFiles(files: File[]): Promise<boolean> {
  if (files.length === 0 || typeof navigator.canShare !== 'function' || !navigator.share) {
    return false
  }
  try {
    if (!navigator.canShare({ files })) return false
    await navigator.share({
      title: 'Journal Surfer export',
      files,
    })
    return true
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return true
    return false
  }
}
