import { useState } from 'react'
import type { Settings, AiProviderId } from '../types'
import type { PersistenceStatus } from '../db/savedStore'
import { AI_PRESETS, detectLocalModels, testAiConnection } from '../services/aiSummarizer'
import {
  IconChevronDown,
  IconDatabase,
  IconShield,
  IconTrash,
} from './Icons'

interface Props {
  settings: Settings
  specialtyLabel: string
  onOpenSelect: (field: 'specialty', rect: DOMRect) => void
  onSettingsChange: (patch: Partial<Settings>) => void
  persistence: PersistenceStatus
  onRequestPersistence: () => void
  cacheCount: number
  onClearCache: () => void
  savedCount: number
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes < 0) return '—'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const PROVIDER_OPTIONS: { id: AiProviderId; label: string }[] = [
  { id: 'openai', label: 'OpenAI-Compatible' },
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'groq', label: 'Groq' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'custom', label: 'Custom Endpoint' },
]

export function SettingsView({
  settings,
  specialtyLabel,
  onOpenSelect,
  onSettingsChange,
  persistence,
  onRequestPersistence,
  cacheCount,
  onClearCache,
  savedCount,
}: Props) {
  const [testStatus, setTestStatus] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [localModels, setLocalModels] = useState<string[]>([])
  const [detecting, setDetecting] = useState(false)

  const onProviderChange = (provider: AiProviderId) => {
    const preset = AI_PRESETS[provider]
    onSettingsChange({
      aiProvider: provider,
      aiBaseUrl: preset.defaultBaseUrl,
      aiModel: preset.defaultModel,
    })
  }

  const runTest = async () => {
    setTesting(true)
    setTestStatus(null)
    const res = await testAiConnection(settings)
    setTestStatus(res.ok ? (res.message ?? 'Connection OK') : (res.message ?? 'Connection failed'))
    setTesting(false)
  }

  const runDetect = async () => {
    setDetecting(true)
    const models = await detectLocalModels(settings.aiLocalUrl)
    setLocalModels(models)
    if (models[0] && !settings.aiLocalModel) onSettingsChange({ aiLocalModel: models[0] })
    setDetecting(false)
  }

  return (
    <div className="settings-view-scroll">
      <div className="settings-inner">
        <div className="settings-head">
          <h2>Settings</h2>
          <p>Preferences stay on this device. No account, no analytics.</p>
        </div>

        <section className="settings-card">
          <h3>Appearance</h3>
          <div className="setting-row">
            <div>
              <strong>Theme</strong>
              <small>Dark, OLED pure black, or Light</small>
            </div>
            <div className="segmented compact">
              {(['dark', 'oled', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={settings.theme === t ? 'is-active' : ''}
                  onClick={() => onSettingsChange({ theme: t })}
                >
                  {t === 'oled' ? 'OLED' : t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="setting-row">
            <div>
              <strong>Default specialty</strong>
              <small>Used when the Feed opens</small>
            </div>
            <button
              type="button"
              className="mini-filter"
              onClick={(e) => onOpenSelect('specialty', e.currentTarget.getBoundingClientRect())}
            >
              {specialtyLabel} <IconChevronDown size={13} />
            </button>
          </div>
        </section>

        <section className="settings-card">
          <h3>Summary Engine &amp; AI (Optional)</h3>
          <p className="settings-note">
            Default is <strong>Verbatim Excerpt</strong> (no AI). Key excerpts are deterministic sentences
            selected from the PubMed abstract — never rewritten. You can optionally connect your own AI.
          </p>

          <div className="setting-row">
            <div>
              <strong>Summary mode</strong>
              <small>Choose what the card shows by default</small>
            </div>
            <div className="segmented compact">
              <button
                type="button"
                className={settings.summaryMode === 'verbatim' ? 'is-active' : ''}
                onClick={() => onSettingsChange({ summaryMode: 'verbatim', aiEngine: 'off' })}
              >
                Verbatim
              </button>
              <button
                type="button"
                className={settings.summaryMode === 'ai' ? 'is-active' : ''}
                onClick={() => onSettingsChange({ summaryMode: 'ai', aiEngine: settings.aiEngine === 'off' ? 'byok' : settings.aiEngine })}
              >
                AI
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <strong>AI engine</strong>
              <small>Only used when Summary mode is AI</small>
            </div>
            <select
              className="mini-filter"
              value={settings.aiEngine}
              onChange={(e) => onSettingsChange({ aiEngine: e.target.value as Settings['aiEngine'] })}
            >
              <option value="off">Off (Verbatim)</option>
              <option value="byok">Connect Your Own AI (BYOK)</option>
              <option value="local">Connect Local AI (Ollama / LM Studio)</option>
              <option value="builtin">Built-in (on-device, opt-in)</option>
            </select>
          </div>

          {settings.aiEngine === 'byok' && (
            <div className="ai-config-block">
              <label className="field">
                <span className="field-label">Provider preset</span>
                <select
                  value={settings.aiProvider}
                  onChange={(e) => onProviderChange(e.target.value as AiProviderId)}
                >
                  {PROVIDER_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Base URL</span>
                <input
                  type="text"
                  value={settings.aiBaseUrl}
                  onChange={(e) => onSettingsChange({ aiBaseUrl: e.target.value })}
                  placeholder={AI_PRESETS[settings.aiProvider].defaultBaseUrl || 'https://...'}
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span className="field-label">API key (stored on this device only)</span>
                <input
                  type="password"
                  value={settings.aiApiKey}
                  onChange={(e) => onSettingsChange({ aiApiKey: e.target.value })}
                  placeholder="Paste your key"
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span className="field-label">Model name</span>
                <input
                  type="text"
                  value={settings.aiModel}
                  onChange={(e) => onSettingsChange({ aiModel: e.target.value })}
                  placeholder={AI_PRESETS[settings.aiProvider].defaultModel || 'model-id'}
                  autoComplete="off"
                />
              </label>
              <div className="setting-row">
                <button type="button" className="button-ghost" onClick={() => void runTest()} disabled={testing}>
                  {testing ? 'Testing…' : 'Test connection'}
                </button>
                {testStatus && <small className="test-status">{testStatus}</small>}
              </div>
              <p className="settings-note privacy-note">
                Only the public PubMed abstract text is sent to your chosen provider. API keys remain stored on this device.
              </p>
            </div>
          )}

          {settings.aiEngine === 'local' && (
            <div className="ai-config-block">
              <label className="field">
                <span className="field-label">Server URL</span>
                <input
                  type="text"
                  value={settings.aiLocalUrl}
                  onChange={(e) => onSettingsChange({ aiLocalUrl: e.target.value })}
                  placeholder="http://localhost:11434"
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span className="field-label">Model name</span>
                <input
                  type="text"
                  value={settings.aiLocalModel}
                  onChange={(e) => onSettingsChange({ aiLocalModel: e.target.value })}
                  placeholder="llama3"
                  autoComplete="off"
                />
              </label>
              <div className="setting-row">
                <button type="button" className="button-ghost" onClick={() => void runDetect()} disabled={detecting}>
                  {detecting ? 'Detecting…' : 'Detect models'}
                </button>
                <button type="button" className="button-ghost" onClick={() => void runTest()} disabled={testing}>
                  {testing ? 'Testing…' : 'Test connection'}
                </button>
              </div>
              {localModels.length > 0 && (
                <div className="detected-models">
                  {localModels.map((m) => (
                    <button key={m} type="button" className="pill-button" onClick={() => onSettingsChange({ aiLocalModel: m })}>
                      {m}
                    </button>
                  ))}
                </div>
              )}
              {testStatus && <small className="test-status">{testStatus}</small>}
              <p className="settings-note">
                Note: web dev builds may need a proxy (e.g. <code>/ollama-api</code>) or <code>OLLAMA_ORIGINS</code>.
                Android APK calls to plain <code>http://</code> LAN Ollama need a network security config (cleartext) or an HTTPS tunnel.
              </p>
            </div>
          )}

          {settings.aiEngine === 'builtin' && (
            <div className="ai-config-block">
              <p className="settings-note">
                Built-in on-device AI is <strong>off by default</strong>. When a native Summarizer API is available it will be used;
                otherwise an optional small WASM/ONNX model could be downloaded with your confirmation (not auto-downloaded).
              </p>
              <p className="settings-note">
                Status: {settings.aiBuiltinAvailable ? 'Native summarizer detected.' : 'No native built-in summarizer detected on this device.'}
              </p>
              <p className="settings-note privacy-note">
                No API key, no cloud. Model weights (if used) stay on this device. You can delete the local model cache at any time.
              </p>
            </div>
          )}
        </section>

        <section className="settings-card">
          <h3>Share Settings</h3>
          <div className="setting-row">
            <div>
              <strong>Include Journal Surfer footer when sharing</strong>
              <small>Adds a small Journal Surfer credit to shared text/exports</small>
            </div>
            <button
              type="button"
              className={`pill-button ${settings.shareSignature ? 'is-good' : ''}`}
              onClick={() => onSettingsChange({ shareSignature: !settings.shareSignature })}
              aria-pressed={settings.shareSignature}
            >
              {settings.shareSignature ? 'On' : 'Off'}
            </button>
          </div>
        </section>

        <section className="settings-card">
          <h3>NCBI E-utilities (optional)</h3>
          <p className="settings-note">
            Requests are identified as <code>JournalSurfer</code>. Add your own
            email or NCBI API key for a higher personal rate limit — stored only
            in this browser.
          </p>
          <label className="field">
            <span className="field-label">Contact email</span>
            <input
              type="email"
              value={settings.email}
              onChange={(e) => onSettingsChange({ email: e.target.value })}
              placeholder="developer@example.com"
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span className="field-label">API key (optional)</span>
            <input
              type="password"
              value={settings.apiKey}
              onChange={(e) => onSettingsChange({ apiKey: e.target.value })}
              placeholder="Leave blank to use the default limit"
              autoComplete="off"
            />
          </label>
        </section>

        <section className="settings-card">
          <h3>Offline storage</h3>
          <div className="persistence-box">
            <span className={`status-dot ${persistence.persisted ? 'good' : ''}`} />
            <div>
              <strong>
                {!persistence.supported
                  ? 'Storage status unavailable'
                  : persistence.persisted
                    ? 'Persistent storage granted'
                    : 'Saved vault active · standard persistence'}
              </strong>
              <small>
                {savedCount} saved {savedCount === 1 ? 'paper' : 'papers'} in
                IndexedDB · {formatBytes(persistence.usage)} used
                {persistence.quota ? ` of ${formatBytes(persistence.quota)}` : ''}
              </small>
            </div>
          </div>
          {persistence.supported && !persistence.persisted && (
            <button
              type="button"
              className="button-ghost"
              onClick={onRequestPersistence}
            >
              <IconDatabase size={15} />
              Request persistent storage
            </button>
          )}
          <div className="setting-row">
            <div>
              <strong>Feed cache</strong>
              <small>
                {cacheCount} cached {cacheCount === 1 ? 'query' : 'queries'} ·
                expires after 30 minutes
              </small>
            </div>
            <button
              type="button"
              className="button-ghost"
              onClick={onClearCache}
              disabled={cacheCount === 0}
            >
              <IconTrash size={14} />
              Clear cache
            </button>
          </div>
        </section>

        <section className="settings-card disclaimer">
          <h3>
            <IconShield size={16} /> About the summaries
          </h3>
          <p>
            Journal Surfer reads PubMed E-utilities directly. Key excerpts are
            deterministic, verbatim sentences selected from structured NlmCategory
            sections or unstructured abstracts — never AI-generated, rewritten,
            or paraphrased.
          </p>
          <p>
            Optional AI summaries are off by default. When you enable them, only the public abstract
            text is sent to the engine you choose. AI summaries are labeled and can be toggled back to
            the original verbatim excerpt at any time.
          </p>
          <p>
            Research summaries are for education and discovery only, not medical
            advice. Always read the full paper and consult a clinician before
            making clinical decisions.
          </p>
        </section>
      </div>
    </div>
  )
}
