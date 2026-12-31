// Decides what counts as a possible dark pattern. Pure functions: no page access,
// so every rule can be tested without a browser.
import { classify } from './classifier.js'
import { FROM_MODEL } from './patterns.js'

const MONEY = /(?:₹|rs\.?|inr|\$|£|€)\s?\d/i
const ADD_ON = /\b(insur\w*|protect\w*|warrant\w*|donat\w*|charity|contribut\w*|tip|add-?on|assist\w*|membership|premium|gift ?wrap|priority|care plan)\b/i
const MARKETING = /\b(newsletter|offers?|promotion\w*|marketing|updates|whatsapp|sms|partners?)\b/i
const FEE = /\b(convenience|platform|handling|service|booking|processing|internet|packaging|packing|rain|surge|protect promise|payment|cash handling)\s+(fee|charge|charges|fees)\b/i
const SAYS_NO = /^\s*(no\b|nope|nah|skip|i('| a)?m? ?(don'?t|do not|would rather|'d rather|prefer|hate|am not|'m not))/i
const SHAME = /\b(hate|don'?t (like|want|need|care|feel)|do not (like|want|need|care)|rather (pay|not)|prefer (paying|to pay|full)|pay(ing)? full|risk|unprotected|miss(ing)? out|not interested in (saving|a better|deals)|stay (broke|uninformed)|lucky|bad at|like (paying|wasting))\b/i
const TRIAL = /\b(free|trial|₹\s?1\b)[^.]{0,80}\b(auto[- ]?renew\w*|automatically (renew|charged|continue)\w*|then (₹|rs|\$|£|€)\s?\d|will be charged)/i
const HARD_EXIT = /\b(cancel|unsubscribe|end)\b[^.]{0,60}\b(call|phone|e-?mail|write to|visit|contact)\b(?![^.]{0,40}\bor online\b)/i
const FORCED = /\bby (continuing|proceeding|signing up|creating|clicking|placing)\b[^.]{0,120}\b(agree|consent)\b[^.]{0,80}\b(marketing|promotional|offers|whatsapp|sms|partners|calls)\b/i
const COLON = /\b(?:(\d{1,3})\s*d(?:ays?)?\s*:?\s*)?(\d{1,2})\s?:\s?([0-5]\d)(?:\s?:\s?([0-5]\d))?\b/i
const UNITS = /\b(?:(\d{1,3})\s*d(?:ays?)?\s*)?(?:(\d{1,2})\s*h(?:(?:ou)?rs?)?\s*)?(\d{1,2})\s*m(?:in(?:ute)?s?)?\b(?:\s*(\d{1,2})\s*s)?/i

const clean = t => t.replace(/\s+/g, ' ').trim()

/** Seconds left on a countdown such as "02:14:09", "09:32" or "1h 20m". */
export function clockSeconds(text) {
  let m = text.match(COLON)
  if (m) {
    const [, d, a, b, c] = m
    return (+d || 0) * 86400 + (c != null ? +a * 3600 + +b * 60 + +c : +a * 60 + +b)
  }
  m = text.match(UNITS)
  if (!m || (m[2] == null && m[4] == null)) return null // "4 min read" is not a clock
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + +m[3] * 60 + (+m[4] || 0)
}

/** Clocks drawn as separate boxes: "02 HRS 14 MINS 09 SECS". */
export function boxSeconds(text) {
  const n = (text.match(/\d+/g) || []).slice(-4).map(Number)
  if (n.length < 3 || n.at(-1) > 59 || n.at(-2) > 59) return null
  return n.reduce((sum, v, i) => sum + v * [86400, 3600, 60, 1][i + 4 - n.length], 0)
}

function look(item) {
  const text = clean(item.text)
  const found = (pattern, why, confidence = 'high') => ({ id: item.id, pattern, text: text.slice(0, 220), why, confidence, source: 'rule' })

  if (item.kind === 'checkbox') {
    if (!item.preTicked) return null
    if (ADD_ON.test(text) || MONEY.test(text)) return found('basket_sneaking', 'This paid extra was already ticked when the page loaded.')
    if (MARKETING.test(text)) return found('interface_interference', 'Consent to marketing was already ticked for you.')
    return null
  }
  if (item.ticking) return found('false_urgency', 'A live countdown is running next to this offer.', 'medium')
  if (text.length <= 120 && SAYS_NO.test(text) && SHAME.test(text)) return found('confirm_shaming', 'The option to refuse is worded to make you feel bad.')
  if (item.faint) return found('interface_interference', item.faint, 'medium')
  if (text.length <= 90 && FEE.test(text) && MONEY.test(text) && !/(₹|rs\.?|\$)\s?0(\.0+)?\b|\bfree\b|waived/i.test(text))
    return found('drip_pricing', 'A separate fee is added on top of the item price. Check if it was shown earlier.', 'medium')
  if (FORCED.test(text)) return found('forced_action', 'Continuing also signs you up for marketing.')
  if (TRIAL.test(text)) return found('subscription_trap', 'The free or cheap trial turns into a paid plan by itself.')
  if (text.length <= 400 && HARD_EXIT.test(text) && /\b(member|subscri|plan|trial|cancel your|cancel my)/i.test(text)) return found('subscription_trap', 'You must contact someone to cancel.', 'medium')

  // The model reads short text only. Long paragraphs are mostly reviews and articles.
  if (text.length > 160) return null
  const r = classify(text)
  const pattern = r.flagged && FROM_MODEL[r.category]
  if (!pattern) return null
  return {
    id: item.id, pattern, text, source: 'ai', score: +r.score.toFixed(2), words: r.why,
    confidence: r.score >= 0.95 ? 'high' : 'medium',
    why: { Urgency: 'It pushes you to act before a deadline.', Scarcity: 'It says stock is running out.', 'Social Proof': 'It uses other people’s activity as pressure.', Obstruction: 'It makes leaving harder than joining.' }[r.category],
  }
}

/** items: [{ id, kind: 'text' | 'button' | 'checkbox', text, preTicked?, ticking?, faint? }] */
export function detect(items) {
  const seen = new Map()
  for (const item of items) {
    if (!item.text || clean(item.text).length < 3) continue
    const f = look(item)
    if (!f) continue
    const key = f.pattern + '|' + f.text.toLowerCase().replace(/\d+/g, '#')
    const same = seen.get(key)
    if (same) same.count++
    else seen.set(key, { ...f, count: 1 })
  }
  return [...seen.values()]
}

/**
 * Timer memory. A real deadline stays put; a fake one moves when you come back.
 * Compares when the clock said it would end last time with what it says now.
 */
export function checkTimer(before, now) {
  const end = now.at + now.left * 1000
  if (!before || now.at - before.at < 5000) return { restarted: false, end }
  const moved = (end - before.end) / 1000
  // Allow for rounding: at least 15 seconds later than promised.
  return { restarted: moved > 15, end, movedBy: Math.round(moved) }
}
