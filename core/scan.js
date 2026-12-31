// Reads the page, asks detect.js what looks wrong, and draws the highlights.
import { boxSeconds, checkTimer, clockSeconds, detect } from './detect.js'
import { PATTERNS } from './patterns.js'

const SKIP = 'script,style,noscript,template,svg,code,pre,textarea,select,option,[data-unmask]'
const INLINE = new Set(['A', 'ABBR', 'B', 'BDI', 'BR', 'EM', 'FONT', 'I', 'MARK', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TIME', 'U'])
const marked = new Map() // finding id -> element
let layer = null

const visible = el => {
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return false
  return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(el).visibility !== 'hidden'
}
const textOf = el => (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()

// The smallest blocks that hold a full phrase: "Only <b>2</b> left" stays together.
function blocks(root, out = []) {
  for (const el of root.children) {
    if (el.matches(SKIP)) continue
    const kids = [...el.children].filter(k => !k.matches(SKIP))
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())
    const together = kids.every(k => INLINE.has(k.tagName) && !k.children.length)
    if (!kids.length || (ownText && kids.every(k => INLINE.has(k.tagName))) || (together && textOf(el).length <= 90)) {
      if (visible(el) && textOf(el)) out.push(el)
    } else blocks(el, out)
    if (el.shadowRoot && !el.hasAttribute('data-unmask')) blocks(el.shadowRoot, out)
  }
  return out
}

function labelOf(box) {
  const byId = (box.getAttribute('aria-labelledby') || '').split(/\s+/).map(i => i && document.getElementById(i)?.innerText).filter(Boolean).join(' ')
  const near = box.closest('label') || box.labels?.[0]
  const text = near ? textOf(near) : byId || box.getAttribute('aria-label') || ''
  return text || textOf(box.parentElement || box).slice(0, 200)
}

function rgb(c) {
  const m = c.match(/[\d.]+/g)?.map(Number)
  return m && { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }
}
const light = ({ r, g, b }) => {
  const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function contrast(el) {
  const ink = rgb(getComputedStyle(el).color)
  let paper = { r: 255, g: 255, b: 255 }
  for (let n = el; n; n = n.parentElement) {
    const s = getComputedStyle(n)
    if (s.backgroundImage !== 'none') return null // can't tell over a picture
    const c = rgb(s.backgroundColor)
    if (c && c.a > 0.9) { paper = c; break }
  }
  if (!ink) return null
  const [a, b] = [light(ink), light(paper)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

// A refusal that is far smaller or paler than the button beside it.
const REFUSE = /^(no\b|no,? thanks|skip|decline|reject|not now|maybe later|continue without|cancel|unsubscribe)/i
function faintReason(el, text) {
  if (text.length > 80 || !REFUSE.test(text)) return ''
  const size = parseFloat(getComputedStyle(el).fontSize)
  let box = el.parentElement
  for (let i = 0; box && i < 3; i++, box = box.parentElement) {
    const big = [...box.querySelectorAll('button,a,[role=button]')].find(b => {
      if (b === el || b.contains(el) || el.contains(b) || !visible(b) || REFUSE.test(textOf(b))) return false
      const s = getComputedStyle(b)
      return (rgb(s.backgroundColor)?.a > 0.5 || s.backgroundImage !== 'none') && parseFloat(s.fontSize) >= size
    })
    if (!big) continue
    const c = contrast(el)
    if (c && c < 3) return 'The option to refuse is so pale that it is easy to miss.'
    if (size <= 11.5 && parseFloat(getComputedStyle(big).fontSize) >= size * 1.35) return 'The option to refuse is much smaller than the main button.'
    return ''
  }
  return ''
}

export async function scan() {
  clear()
  const els = blocks(document.body)
  const seconds = el => { const t = textOf(el); return clockSeconds(t) ?? (boxed.has(el) ? boxSeconds(t) : null) }
  // Clocks drawn as separate boxes: find the element that holds all the digits.
  const boxed = new Set()
  for (const el of els) {
    if (!/^\d{1,2}(\s?[a-z]{1,8})?$/i.test(textOf(el))) continue // "09" or "09 SECS"
    for (let up = el.parentElement, i = 0; up && i < 4; i++, up = up.parentElement) {
      const t = textOf(up)
      if (t.length > 80) break
      if (boxSeconds(t) != null) { boxed.add(up); break }
    }
  }
  els.push(...boxed)
  const first = new Map(els.map(el => [el, textOf(el)]))
  const start = new Map(els.filter(el => first.get(el).length < 160).map(el => [el, seconds(el)]).filter(([, v]) => v != null))
  if (start.size) await new Promise(r => setTimeout(r, 2100)) // is it really counting down?

  const items = []
  const byId = new Map()
  const timers = []
  const push = (el, item) => { const id = items.length + 1; byId.set(id, el); items.push({ id, ...item }); return id }

  for (const el of els) {
    const text = first.get(el)
    let ticking = false
    if (start.has(el)) {
      const passed = start.get(el) - (seconds(el) ?? Infinity)
      ticking = passed >= 1 && passed <= 5
    }
    const button = el.closest('button,a,[role=button],label')
    const id = push(el, { kind: button ? 'button' : 'text', text, ticking, faint: button ? faintReason(el, text) : '' })
    if (ticking) timers.push({ id, name: text.replace(/\d+/g, '#').slice(0, 80), left: seconds(el), at: Date.now() })
  }
  for (const box of document.querySelectorAll('input[type=checkbox],[role=checkbox],[role=switch]')) {
    // defaultChecked is what the site chose. "checked" may be the shopper's own tick.
    const preTicked = box.matches('input') ? box.defaultChecked && box.checked : box.getAttribute('aria-checked') === 'true'
    const spot = visible(box) ? box : box.closest('label') || box.parentElement
    if (spot && visible(spot)) push(box.closest('label') || spot, { kind: 'checkbox', text: labelOf(box), preTicked })
  }

  const findings = detect(items)
  // Compare this page's timers with the last visit.
  for (const t of timers) {
    const f = findings.find(x => x.id === t.id)
    if (!f) continue
    const key = `unmask:${location.pathname}:${t.name}`
    const result = checkTimer(await recall(key), t)
    if (result.restarted) Object.assign(f, { confidence: 'high', proof: true, why: 'Caught: this countdown restarted. It ended sooner on your last visit.' })
    await remember(key, { at: t.at, end: result.end })
  }
  const rank = f => (f.proof ? 0 : f.confidence === 'high' ? 1 : 2)
  findings.sort((a, b) => rank(a) - rank(b))
  findings.forEach((f, i) => { f.n = i + 1; marked.set(f.id, byId.get(f.id)) })
  draw(findings)
  return { site: location.hostname, title: document.title, checked: items.length, findings }
}

// Extension storage when there is one, otherwise the page's own storage.
const store = globalThis.chrome?.storage?.local
async function recall(key) {
  try { return store ? (await store.get(location.host + key))[location.host + key] : JSON.parse(localStorage.getItem(key)) } catch { return null }
}
async function remember(key, value) {
  try { store ? await store.set({ [location.host + key]: value }) : localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage is off */ }
}

let findingsNow = []
let timer = null
function draw(findings) {
  findingsNow = findings
  if (!findings.length) return
  const host = document.createElement('div')
  host.setAttribute('data-unmask', '')
  host.style.cssText = 'all:initial;position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647'
  layer = host.attachShadow({ mode: 'open' })
  layer.innerHTML = `<style>
    div{position:absolute;pointer-events:none;border:2px solid;border-radius:4px;box-sizing:border-box;box-shadow:0 0 0 1px #fff;animation:in .4s calc(var(--i)*40ms) ease-out both}
    b{position:absolute;right:-2px;bottom:100%;font:600 12px/1.6 system-ui,sans-serif;color:#fff;padding:1px 8px;white-space:nowrap;border-radius:4px 4px 0 0}
    .on{box-shadow:0 0 0 2px #fff,0 0 0 5px #1a1a1d}
    @keyframes in{from{opacity:0}}
    @media(prefers-reduced-motion:reduce){div{animation:none!important}}
  </style>`
  for (const f of findings) {
    const box = document.createElement('div')
    const tag = document.createElement('b')
    tag.textContent = `${f.n}. ${PATTERNS[f.pattern].name}`
    box.style.borderColor = tag.style.background = PATTERNS[f.pattern].colour
    box.dataset.id = f.id
    box.style.setProperty('--i', f.n)
    box.append(tag)
    layer.append(box)
  }
  document.documentElement.append(host)
  place()
  timer = setInterval(place, 400) // follows menus, sliders and lazy content
  addEventListener('scroll', place, { passive: true })
}
function place() {
  if (!layer) return
  const base = layer.host.getBoundingClientRect()
  for (const f of findingsNow) {
    const el = marked.get(f.id)
    const box = layer.querySelector(`[data-id="${f.id}"]`)
    const r = el?.isConnected && visible(el) ? el.getBoundingClientRect() : null
    // Hide the outline when something, such as a pop-up or sticky bar, covers the element.
    const top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    const covered = !top || (!el.contains(top) && !top.contains(el)) // no top means it is off screen
    box.style.display = r && !covered ? '' : 'none'
    if (!r || covered) continue
    Object.assign(box.style, { left: r.left - base.left - 5 + 'px', top: r.top - base.top - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px' })
  }
}
export function show(id) {
  const el = marked.get(id)
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  layer?.querySelectorAll('div').forEach(d => d.classList.toggle('on', +d.dataset.id === id))
}
export function clear() {
  clearInterval(timer)
  removeEventListener('scroll', place)
  layer?.host.remove()
  layer = null
  marked.clear()
}
