import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { useState } from 'react'
import { copyText } from '../lib/clipboard'
import type { Paper, SavedArticle } from '../types'
import {
  buildPdfBlob,
  csvFilename,
  downloadBlob,
  pdfFilename,
  shareFiles,
  toCSV,
  toDigest,
  type PdfMode,
} from '../utils/exportArticles'
import { buildStoryCardPng, storyCardFilename } from '../utils/shareImage'
import {
  IconCopy,
  IconDownload,
  IconFileText,
  IconMessage,
  IconShare,
} from './Icons'
import { Sheet } from './Sheet'

interface Props {
  papers: Paper[]
  onClose: () => void
  onToast: (message: string) => void
  shareSignature?: boolean
  appShareUrl?: string
}

function asSaved(paper: Paper): SavedArticle {
  const extra = paper as Partial<SavedArticle>
  return {
    ...paper,
    savedAt: extra.savedAt ?? Date.now(),
    tag: extra.tag ?? '',
    note: extra.note ?? '',
  }
}

export function ExportSheet({ papers, onClose, onToast, shareSignature = false, appShareUrl = '' }: Props) {
  const [mode, setMode] = useState<PdfMode>('excerpt')
  const [busy, setBusy] = useState(false)
  const articles = papers.map(asSaved)
  const count = articles.length
  const shareOpts = { includeSignature: shareSignature, appShareUrl }

  const pdfBlob = () => buildPdfBlob(articles, mode, shareOpts)
  const csvBlob = () =>
    new Blob([toCSV(articles)], { type: 'text/csv;charset=utf-8' })

  const downloadPdf = () => {
    try {
      downloadBlob(pdfBlob(), pdfFilename(mode))
      onToast('PDF downloaded')
    } catch {
      onToast('Could not build the PDF. Try CSV instead.')
    }
  }

  const downloadCsv = () => {
    downloadBlob(csvBlob(), csvFilename())
    onToast('CSV downloaded')
  }

  const shareFile = async (kind: 'pdf' | 'csv') => {
    setBusy(true)
    try {
      const blob = kind === 'pdf' ? pdfBlob() : csvBlob()
      const filename = kind === 'pdf' ? pdfFilename(mode) : csvFilename()
      const file = new File([blob], filename, {
        type: kind === 'pdf' ? 'application/pdf' : 'text/csv',
      })
      const shared = await shareFiles([file])
      if (shared) {
        onToast('Handed to your share sheet')
      } else {
        downloadBlob(blob, filename)
        onToast(
          'Native file sharing unavailable here — downloaded instead. Deploy over HTTPS for native sharing.',
        )
      }
    } catch {
      onToast('Could not share the file. Try downloading instead.')
    } finally {
      setBusy(false)
    }
  }

  const copyCitations = async () => {
    const ok = await copyText(toDigest(articles, shareOpts))
    onToast(ok ? 'Citations copied to clipboard' : 'Could not copy citations')
  }

  const shareStoryCard = async () => {
    setBusy(true)
    try {
      const paper = papers[0]
      const blob = await buildStoryCardPng(paper, {
        specialtyLabel: paper.studyType,
        appShareUrl: shareOpts.appShareUrl,
        summaryText: paper.keyExcerpt,
      })
      const filename = storyCardFilename(paper)
      const file = new File([blob], filename, { type: 'image/png' })
      const shared = await shareFiles([file])
      if (shared) {
        onToast('Story card shared')
      } else {
        downloadBlob(blob, filename)
        onToast('Story card downloaded')
      }
    } catch {
      onToast('Could not create the story card')
    } finally {
      setBusy(false)
    }
  }

  const whatsapp = async () => {
    const digest = toDigest(articles, shareOpts)
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({ title: 'Journal Surfer digest', text: digest })
        return
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Journal Surfer digest', text: digest })
        return
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(digest)}`,
      '_blank',
      'noopener,noreferrer',
    )
  }

  return (
    <Sheet
      title="Share & export"
      subtitle={`${count} ${count === 1 ? 'paper' : 'papers'} · verbatim PubMed text`}
      onClose={onClose}
      className="export-sheet"
    >
      <div className="export-section">
        <span className="field-label">PDF content</span>
        <div className="segmented" role="radiogroup" aria-label="PDF content">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'excerpt'}
            className={mode === 'excerpt' ? 'is-active' : ''}
            onClick={() => setMode('excerpt')}
          >
            Key excerpts only
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'full'}
            className={mode === 'full' ? 'is-active' : ''}
            onClick={() => setMode('full')}
          >
            Excerpt + full abstract
          </button>
        </div>
      </div>

      <div className="export-actions">
        <button
          type="button"
          className="export-row primary"
          disabled={busy}
          onClick={() => void shareFile('pdf')}
        >
          <IconShare />
          <span className="export-row-text">
            <strong>Share PDF file</strong>
            <small>Native share sheet when supported</small>
          </span>
        </button>

        <button
          type="button"
          className="export-row"
          disabled={busy}
          onClick={() => void shareStoryCard()}
        >
          <IconShare />
          <span className="export-row-text">
            <strong>Share story card (PNG)</strong>
            <small>1080×1350 red editorial card for WhatsApp/Instagram</small>
          </span>
        </button>

        <button type="button" className="export-row" onClick={downloadPdf}>
          <IconFileText />
          <span className="export-row-text">
            <strong>Download selectable-text PDF</strong>
            <small>Clean, copyable text — not an image</small>
          </span>
          <IconDownload size={15} />
        </button>

        <button type="button" className="export-row" onClick={downloadCsv}>
          <IconFileText />
          <span className="export-row-text">
            <strong>Download CSV</strong>
            <small>UTF-8 BOM · opens cleanly in Excel & Sheets</small>
          </span>
          <IconDownload size={15} />
        </button>

        <button
          type="button"
          className="export-row"
          disabled={busy}
          onClick={() => void shareFile('csv')}
        >
          <IconShare />
          <span className="export-row-text">
            <strong>Share CSV file</strong>
            <small>Full metadata, tag & note</small>
          </span>
        </button>

        <button
          type="button"
          className="export-row"
          onClick={() => void copyCitations()}
        >
          <IconCopy />
          <span className="export-row-text">
            <strong>Copy citations</strong>
            <small>Plain-text digest with links</small>
          </span>
        </button>

        <button
          type="button"
          className="export-row"
          onClick={() => void whatsapp()}
        >
          <IconMessage />
          <span className="export-row-text">
            <strong>WhatsApp / plain-text digest</strong>
            <small>Share a readable summary with your group</small>
          </span>
        </button>
      </div>

      <p className="export-footnote">
        Journal Surfer never rewrites abstracts — excerpts are verbatim sentences
        from PubMed.
      </p>
    </Sheet>
  )
}
