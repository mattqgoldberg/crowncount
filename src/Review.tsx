import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { Check, Trash2, X, RotateCcw } from 'lucide-react'
import { whole, type Reading, type Crop } from './scanner'
import { points, label, ranks } from './cards'

export function PlayingCard({ reading, large = false }: { reading: Reading; large?: boolean }) {
  const { card, rank } = reading
  return (
    <span
      aria-hidden="true"
      className={
        'playing-card' + (large ? ' large' : '') + ' ' + (card?.suit || '') + (rank === 50 ? ' joker' : '')
      }
    >
      {rank === 50 ? '★' : label(rank)}
    </span>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      aria-labelledby="dialog-title"
    >
      <section>
        <div className="dialog-head">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

function Closeup({ picture, card }: { picture: HTMLCanvasElement; card: NonNullable<Reading['card']> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.resetTransform()
    ctx.clearRect(0, 0, 224, 244)
    ctx.translate(112, 122)
    const scale = Math.min(210 / card.width, 226 / card.height)
    ctx.scale(scale, scale)
    ctx.rotate(-card.angle)
    ctx.translate(-card.x, -card.y)
    ctx.drawImage(picture, 0, 0)
  }, [picture, card])
  return <canvas ref={ref} className="closeup" width={224} height={244} aria-label="Detected card close-up" />
}

export function Editor({
  picture,
  reading,
  commit,
  remove,
  close,
  wild,
}: {
  picture?: HTMLCanvasElement
  reading?: Reading
  commit: (r: Reading) => void
  remove: () => void
  close: () => void
  wild: number
}) {
  const [rank, setRank] = useState(reading?.rank ?? 3)
  const changed: Reading = { ...reading, rank, edited: true }
  return (
    <Modal title={reading ? 'Edit card' : 'Add a card'} close={close}>
      <div className="edit-preview">
        <div className="comparison">
          {reading?.card && picture && <Closeup card={reading.card} picture={picture} />}
          <PlayingCard large reading={changed} />
        </div>
        <strong>
          {rank === 50 ? 'Joker · ' : rank === wild ? 'Wild · ' : ''}
          {points(rank, wild)} {rank === 1 ? 'point' : 'points'}
        </strong>
      </div>
      <div className="rank-grid">
        {ranks.map((n) => (
          <button
            key={n}
            aria-label={'Rank ' + label(n)}
            aria-pressed={rank === n}
            onClick={() => setRank(n)}
          >
            {label(n)}
          </button>
        ))}
      </div>
      <div className="actions">
        {reading && (
          <button className="plain danger" onClick={remove}>
            <Trash2 />
            Remove
          </button>
        )}
        <button className="primary" onClick={() => commit(changed)}>
          <Check />
          {reading ? 'Apply changes' : 'Add card'}
        </button>
      </div>
    </Modal>
  )
}

export function CanvasImage({ picture }: { picture: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.width = picture.width
    el.height = picture.height
    el.getContext('2d')!.drawImage(picture, 0, 0)
  }, [picture])
  return <canvas ref={ref} aria-label="Card scan" />
}

export function CropDialog({
  picture,
  initial,
  apply,
  close,
}: {
  picture: HTMLCanvasElement
  initial: Crop
  apply: (area: Crop) => void
  close: () => void
}) {
  const [area, setArea] = useState(initial)
  const drag = useRef<{ x: number; y: number } | null>(null)
  function position(e: PointerEvent) {
    const box = e.currentTarget.getBoundingClientRect()
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    return { x: clamp((e.clientX - box.left) / box.width), y: clamp((e.clientY - box.top) / box.height) }
  }
  function begin(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const handle = (e.target as HTMLElement).dataset.handle
    drag.current = handle
      ? { x: area.x + (handle.includes('l') ? area.w : 0), y: area.y + (handle.includes('t') ? area.h : 0) }
      : position(e)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const p = drag.current
    if (!p) return
    const q = position(e)
    setArea({ x: Math.min(q.x, p.x), y: Math.min(q.y, p.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) })
  }
  return (
    <Modal wide title="Scan area" close={close}>
      <p>Drag around the cards you want to count. Keep the printed ranks in view.</p>
      <div
        className="cropper"
        style={{
          aspectRatio: picture.width / picture.height,
          maxWidth: 'min(100%, ' + (picture.width / picture.height) * 57 + 'dvh)',
        }}
        onPointerDown={begin}
        onPointerMove={move}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <CanvasImage picture={picture} />
        <div
          className="selection"
          style={{
            left: area.x * 100 + '%',
            top: area.y * 100 + '%',
            width: area.w * 100 + '%',
            height: area.h * 100 + '%',
          }}
        >
          {['tl', 'tr', 'bl', 'br'].map((c) => (
            <i key={c} data-handle={c} className={c} />
          ))}
        </div>
      </div>
      <div className="actions">
        <button className="secondary" onClick={() => setArea(whole)}>
          <RotateCcw />
          Reset
        </button>
        <button className="primary" disabled={area.w < 0.04 || area.h < 0.04} onClick={() => apply(area)}>
          Scan area
        </button>
      </div>
    </Modal>
  )
}
