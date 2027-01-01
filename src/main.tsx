import logo from '../assets/icon.svg?inline'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  CircleHelp,
  Crop,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  LockKeyhole,
  Maximize,
  Plus,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react'
import { useScanner, type Reading } from './scanner'
import { label, points, total, ranks } from './cards'
import { CanvasImage, CropDialog, PlayingCard, Editor, Modal } from './Review'
import '@fontsource-variable/dm-sans/index.css'
import './style.css'

const key = 'crowncount.scans.v1'
type Saved = { id: number; ranks: number[]; wild: number }
function getHistory(): Saved[] {
  try {
    const items = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(items)
      ? items.filter(
          (s) =>
            Number.isFinite(s?.id) &&
            Array.isArray(s.ranks) &&
            Number.isInteger(s.wild) &&
            s.ranks.every((p: number) => ranks.includes(p)),
        )
      : []
  } catch {
    return []
  }
}

function Marks({
  wild,
  readings,
  width,
  height,
  active,
  setActive,
  onClick,
  live,
}: {
  wild: number
  readings: Reading[]
  width: number
  height: number
  active: number
  setActive: (i: number) => void
  onClick: (i: number) => void
  live: boolean
}) {
  return (
    <div className="marks">
      {readings.map(({ card, rank, edited }, i) => {
        if (!card) return null
        const { angle, x, y } = card
        const a = card.width * 0.537,
          b = card.height * 0.528
        const side =
          x + Math.cos(angle) * a > width * 0.97 ||
          y + Math.sin(angle) * a > height * 0.97 ||
          y + Math.sin(angle) * a < height * 0.035
            ? -1
            : 1
        const tagX = x + Math.cos(angle) * a * side,
          tagY = y + Math.sin(angle) * a * side
        return (
          <button
            key={i}
            disabled={live}
            className={
              'mark' + (active === i ? ' selected' : '') + (card.uncertain && !edited ? ' flagged' : '')
            }
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(-1)}
            aria-label={'Edit card ' + (i + 1) + ', ' + points(rank, wild) + ' points'}
            onClick={() => onClick(i)}
            style={{
              left: ((x - a) / width) * 100 + '%',
              top: ((y - b) / height) * 100 + '%',
              width: ((a * 2) / width) * 100 + '%',
              height: ((b * 2) / height) * 100 + '%',
            }}
          >
            <span className="outline" style={{ transform: 'rotate(' + angle + 'rad)' }} />
            <span
              className="tag"
              style={{
                left: ((tagX - x + a) / (2 * a)) * 100 + '%',
                top: ((tagY - y + b) / (2 * b)) * 100 + '%',
              }}
            >
              {points(rank, wild)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function App() {
  const scanner = useScanner()
  const { result, live, opening, busy, error } = scanner
  const { width, height, source, readings, picture, warning } = result
  const [dialog, setDialog] = useState<'help' | 'history' | 'crop' | 'edit' | 'zoom' | null>(null)
  const [edit, setEdit] = useState(-1)
  const [active, setActive] = useState(-1)
  const [marks, setMarks] = useState(true)
  const [saved, setSaved] = useState<Saved[]>(getHistory)
  const [savedId, setSavedId] = useState<number | null>(null)
  const [storageError, setStorageError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [wild, setWild] = useState(0)
  const scanned = readings.map((r) => r.rank)
  const score = total(scanned, wild)
  const sample = source === 'sample'
  const hasSaved = saved.some((s) => s.id === savedId)
  const close = () => {
    setDialog(null)
    setActive(-1)
  }
  function beginEdit(i: number) {
    if (live || busy) return
    setEdit(i)
    setDialog('edit')
  }
  function change(next: Reading[]) {
    scanner.update(next)
    setSavedId(null)
    close()
  }
  function store(items: Saved[]) {
    try {
      localStorage.setItem(key, JSON.stringify(items))
      setSaved(items)
      setStorageError(false)
      return true
    } catch {
      setStorageError(true)
      return false
    }
  }
  function save() {
    if (hasSaved) {
      setDialog('history')
      return
    }
    const id = Date.now()
    if (store([{ id, ranks: scanned, wild }, ...saved])) setSavedId(id)
  }
  useEffect(() => {
    setSavedId(null)
    setActive(-1)
    setMarks(true)
    if (list.current) list.current.scrollTop = 0
  }, [picture])
  const overlay = (
    <Marks {...{ wild, readings, width, height, live, active, setActive }} onClick={beginEdit} />
  )
  const mode = live
    ? result.stable
      ? 'Steady'
      : 'Live'
    : sample
      ? 'Sample scan'
      : source === 'camera'
        ? 'Captured'
        : 'Photo'
  const busyLabel = opening ? 'Opening camera…' : 'Reading cards…'
  const countLabel = readings.length + (readings.length === 1 ? ' card' : ' cards')
  return (
    <>
      <header>
        <nav className="container">
          <div className="brand">
            <img alt="" src={logo} />
            CrownCount
          </div>
          <div className="nav-actions">
            <button className="plain" onClick={() => setDialog('history')}>
              <History />
              History
            </button>
            <button className="plain" onClick={() => setDialog('help')} aria-label="How to scan">
              <CircleHelp />
              <span>How to scan</span>
            </button>
          </div>
        </nav>
      </header>
      <main className="container">
        <div className="intro">
          <h1>Card scanner</h1>
          <p>Add up your Five Crowns cards with your camera or a photo.</p>
        </div>
        <div className="workspace">
          <section className="scanner" aria-label="Scanner">
            <div
              className={
                'stage' +
                (sample && scanner.crop.w === 1 && scanner.crop.h === 1 ? ' demo' : '') +
                (live ? ' live' : '')
              }
            >
              <div
                className={'media' + (height > width ? ' portrait' : '')}
                style={
                  {
                    '--frame': width / height,
                    width: width / height < 4 / 3 ? (width / height) * 75 + '%' : '100%',
                    aspectRatio: width / height,
                  } as React.CSSProperties
                }
              >
                <video ref={scanner.video} muted playsInline autoPlay hidden={!live} />
                {picture && !live && <CanvasImage picture={picture} />}
                {marks && !busy && !opening && overlay}
              </div>
              <div className="topbar">
                <span className="mode">
                  {live ? <i /> : sample ? <ScanLine /> : <ImageIcon />}
                  {mode}
                </span>
                <div>
                  {live && scanner.canFlip && (
                    <button className="glass" title="Switch camera" onClick={() => scanner.startCamera(true)}>
                      <SwitchCamera />
                    </button>
                  )}
                  {!live && picture && (
                    <button
                      className="glass"
                      title="Crop scan area"
                      aria-label="Crop scan area"
                      disabled={busy || opening}
                      onClick={() => setDialog('crop')}
                    >
                      <Crop />
                    </button>
                  )}
                  <button
                    className="glass"
                    title={marks ? 'Hide detections' : 'Show detections'}
                    onClick={() => setMarks((v) => !v)}
                  >
                    {marks ? <Eye /> : <EyeOff />}
                  </button>
                  {!live && picture && (
                    <button
                      className="glass"
                      title="Enlarge scan"
                      disabled={busy || opening}
                      onClick={() => setDialog('zoom')}
                    >
                      <Maximize />
                    </button>
                  )}
                </div>
              </div>
              {(busy || opening) && (
                <div className="busy" role="status">
                  <LoaderCircle className="spin" />
                  {busyLabel}
                </div>
              )}
              {live && !busy && (
                <div className="live-hint">
                  {!readings.length
                    ? 'Point the camera at your cards'
                    : !result.stable
                      ? 'Hold steady'
                      : score + ' points · ' + (warning ? 'Check cards' : countLabel)}
                </div>
              )}
            </div>
            <input
              ref={input}
              hidden
              type="file"
              accept="image/*"
              aria-label="Choose photo"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void scanner.loadPhoto(f)
                e.target.value = ''
              }}
            />
            <div className="capture-actions">
              {live ? (
                <button className="primary" onClick={scanner.capture} disabled={busy || opening}>
                  <Camera />
                  Capture scan
                </button>
              ) : (
                !opening && (
                  <button className="primary" onClick={() => scanner.startCamera()} disabled={busy}>
                    <Camera />
                    {source === 'camera' ? 'Scan again' : 'Open camera'}
                  </button>
                )
              )}
              {live || opening ? (
                <button className="secondary" disabled={busy} onClick={scanner.close}>
                  <X />
                  Cancel
                </button>
              ) : (
                <button className="secondary" disabled={busy} onClick={() => input.current?.click()}>
                  <Upload />
                  Upload photo
                </button>
              )}
            </div>
            {error && (
              <div role="alert" className="notice">
                <TriangleAlert />
                <span>{error}</span>
                <button className="icon" onClick={scanner.clearError} aria-label="Dismiss">
                  <X />
                </button>
              </div>
            )}
            <div className="private">
              <LockKeyhole />
              Photos stay on your device
            </div>
          </section>
          <section className="summary" aria-label="Scan result">
            <div className="score">
              <div>
                <h2>Total points</h2>
                <strong aria-live={live ? 'off' : 'polite'}>{busy ? '–' : score}</strong>
              </div>
              <span className="count">
                <Layers />
                {busy ? 'Scanning' : countLabel}
              </span>
            </div>
            {warning && !busy && !live && !!readings.length && (
              <div className="notice">
                <TriangleAlert />
                <span>Check each rank against the photo. Tap a card to correct it or add a missed card.</span>
              </div>
            )}
            <label className="wild">
              Wild rank
              <select
                aria-label="Wild rank"
                value={wild}
                onChange={(e) => {
                  setWild(Number(e.target.value))
                  setSavedId(null)
                }}
              >
                <option value={0}>None · face values</option>
                {ranks.slice(0, 11).map((n) => (
                  <option key={n} value={n}>
                    {label(n)} · 20 points
                  </option>
                ))}
              </select>
            </label>
            <div className="breakdown">
              <div className="list-title">
                <h2>Card breakdown</h2>
                {!live && (
                  <button className="add plain" onClick={() => beginEdit(-1)} disabled={busy}>
                    <Plus />
                    Add card
                  </button>
                )}
              </div>
              <div ref={list} className="rows">
                {!busy &&
                  readings.map((r, i) => (
                    <button
                      key={i}
                      disabled={live}
                      className={'card-row' + (active === i ? ' selected' : '')}
                      onMouseEnter={() => setActive(i)}
                      onMouseLeave={() => setActive(-1)}
                      onClick={() => beginEdit(i)}
                      aria-label={
                        'Card ' + (i + 1) + ', ' + label(r.rank) + ', ' + points(r.rank, wild) + ' points'
                      }
                    >
                      <PlayingCard reading={r} />
                      <span className="rank-name">
                        {(
                          {
                            1: 'Ace',
                            2: 'Two',
                            3: 'Three',
                            4: 'Four',
                            5: 'Five',
                            6: 'Six',
                            7: 'Seven',
                            8: 'Eight',
                            9: 'Nine',
                            10: 'Ten',
                            11: 'Jack',
                            12: 'Queen',
                            13: 'King',
                            50: 'Joker',
                          } as Record<number, string>
                        )[r.rank] || label(r.rank)}
                      </span>
                      {r.rank === wild && <small className="wild-badge">Wild</small>}
                      {r.card?.uncertain && !r.edited && <TriangleAlert className="warn" />}
                      {r.edited && <small>Edited</small>}
                      <strong>{points(r.rank, wild)}</strong>
                      {!live && <ChevronRight />}
                    </button>
                  ))}
                {!readings.length && !busy && (
                  <div className="empty">
                    <ScanLine />
                    <strong>{live ? 'Looking for cards…' : 'No cards found'}</strong>
                    <span>Move closer and keep the printed ranks and suits in view.</span>
                  </div>
                )}
              </div>
            </div>
            <div className="save">
              {live ? (
                <button className="secondary" onClick={scanner.capture} disabled={busy || opening}>
                  <ScanLine />
                  Capture to review
                </button>
              ) : (
                <button
                  className={'save-btn' + (hasSaved ? ' saved' : '')}
                  disabled={busy || !readings.length}
                  onClick={save}
                >
                  {hasSaved ? (
                    <>
                      <Check />
                      Saved to history
                      <ArrowRight />
                    </>
                  ) : (
                    <>
                      <Bookmark />
                      Save scan
                    </>
                  )}
                </button>
              )}
              {storageError && (
                <small role="alert">Device storage unavailable. This change could not be saved.</small>
              )}
            </div>
          </section>
        </div>
        {!live && !sample && (
          <button className="plain reset" disabled={busy} onClick={() => scanner.loadPhoto()}>
            <RefreshCw />
            Back to sample
          </button>
        )}
      </main>
      {dialog === 'help' && (
        <Modal title="How to scan" close={close}>
          <div className="tips">
            <div>
              <Layers />
              <div>
                <strong>Spread cards face up</strong>
                <p>
                  Use a plain surface and leave space between cards. Make sure both corner ranks and the
                  symbols below them are clear.
                </p>
              </div>
            </div>
            <div>
              <Camera />
              <div>
                <strong>Hold the camera overhead</strong>
                <p>
                  Fill the frame with the whole group in even light. Wait for “Steady” and capture the scan.
                  You can also upload a photo.
                </p>
              </div>
            </div>
            <div>
              <ScanLine />
              <div>
                <strong>Check the total</strong>
                <p>
                  Each badge shows one card’s points. Amber marks need review. Tap any card to change or
                  remove it. Add missed cards or crop out the rest of the table.
                </p>
              </div>
            </div>
          </div>
          <p>
            Jacks count as 11, queens as 12, kings as 13, and jokers as 50. Choose a wild rank to score it as
            20. All visible cards count, including cards in runs or books. The sample is an illustration.
          </p>
          <button className="primary" onClick={close}>
            Got it
          </button>
        </Modal>
      )}
      {dialog === 'history' && (
        <Modal title="Scan history" close={close}>
          {!saved.length ? (
            <div className="empty">
              <History />
              <strong>No saved scans yet</strong>
              <span>Save a scan to keep the total and card values on this device.</span>
            </div>
          ) : (
            <>
              <p>Only totals and card values are saved on this device.</p>
              {saved.map((s) => (
                <div key={s.id} className="saved-row">
                  <details>
                    <summary>
                      <strong>{total(s.ranks, s.wild)} points</strong>
                      <span>
                        {s.ranks.length} {s.ranks.length === 1 ? 'card' : 'cards'}
                      </span>
                      <time>
                        {new Date(s.id).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </time>
                    </summary>
                    <div>
                      {s.wild > 0 && <small>Wild {label(s.wild)}</small>}
                      {s.ranks.map((p, i) => (
                        <PlayingCard key={i} reading={{ rank: p }} />
                      ))}
                    </div>
                  </details>
                  <button
                    className="icon danger"
                    aria-label={'Delete scan with ' + total(s.ranks, s.wild) + ' points'}
                    onClick={() => store(saved.filter((x) => x !== s))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          )}
          {storageError && <small role="alert">Unable to update history.</small>}
        </Modal>
      )}
      {dialog === 'edit' && (
        <Editor
          picture={picture}
          wild={wild}
          reading={readings[edit]}
          close={close}
          remove={() => change(readings.filter((_, i) => i !== edit))}
          commit={(r) => {
            change(edit < 0 ? [...readings, r] : readings.map((v, i) => (i === edit ? r : v)))
            if (edit < 0) requestAnimationFrame(() => list.current?.scrollTo(0, list.current.scrollHeight))
          }}
        />
      )}
      {dialog === 'crop' && scanner.original.current && (
        <CropDialog
          picture={scanner.original.current}
          initial={scanner.crop}
          close={close}
          apply={(a) => {
            close()
            scanner.applyCrop(a)
          }}
        />
      )}
      {dialog === 'zoom' && picture && (
        <Modal wide title={'Scan · ' + score + ' points'} close={close}>
          <div
            className="zoom"
            style={{ aspectRatio: width / height, maxWidth: 'min(100%, ' + (width / height) * 72 + 'dvh)' }}
          >
            <CanvasImage picture={picture} />
            {marks && overlay}
          </div>
        </Modal>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
