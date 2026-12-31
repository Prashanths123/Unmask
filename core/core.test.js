import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { classify, tokens } from './classifier.js'
import { boxSeconds, checkTimer, clockSeconds, detect } from './detect.js'

const one = (text, more = {}) => detect([{ id: 1, kind: 'text', text, ...more }])[0]?.pattern

test('numbers become 0 so phrases match', () => assert.deepEqual(tokens('Only 12 LEFT!'), ['only', '0', 'left', '!']))

test('model catches pressure and explains itself', () => {
  const r = classify('Hurry, only 2 left in stock!')
  assert.ok(r.flagged && r.why.length)
})

test('JavaScript and Python give the same scores', () => {
  const cases = JSON.parse(readFileSync(new URL('./parity.json', import.meta.url)))
  for (const [text, score] of cases) assert.ok(Math.abs(classify(text).score - score) < 0.01, text)
})

test('each rule finds its pattern', () => {
  assert.equal(one('Add travel insurance for ₹199', { kind: 'checkbox', preTicked: true }), 'basket_sneaking')
  assert.equal(one('Send me offers on WhatsApp', { kind: 'checkbox', preTicked: true }), 'interface_interference')
  assert.equal(one('No thanks, I prefer paying full price', { kind: 'button' }), 'confirm_shaming')
  assert.equal(one('Convenience fee ₹49'), 'drip_pricing')
  assert.equal(one('Free for 7 days, then ₹499 per month'), 'subscription_trap')
  assert.equal(one('To cancel your membership, call our customer care team'), 'subscription_trap')
  assert.equal(one('By continuing you agree to receive marketing calls from us and our partners'), 'forced_action')
  assert.equal(one('Sale ends in 09:32', { ticking: true }), 'false_urgency')
})

test('ordinary things are left alone', () => {
  for (const t of ['Add to cart', 'No thanks', 'No, go back', '₹1,299 ₹2,999 57% off', 'Delivery fee ₹0', 'Convenience fee FREE ₹49', '1,234 ratings and 210 reviews', 'Cancel anytime online', 'Free delivery above ₹499'])
    assert.equal(one(t), undefined, t)
  assert.equal(one('Add travel insurance for ₹199', { kind: 'checkbox', preTicked: false }), undefined)
  assert.equal(one('Remember me', { kind: 'checkbox', preTicked: true }), undefined)
})

test('repeats are counted once', () => {
  const f = detect([1, 2, 3].map(n => ({ id: n, kind: 'text', text: `Only ${n + 1} left in stock` })))
  assert.equal(f.length, 1)
  assert.equal(f[0].count, 3)
})

test('clock formats', () => {
  assert.equal(clockSeconds('Ends in 02:14:09'), 8049)
  assert.equal(clockSeconds('09:32 left'), 572)
  assert.equal(clockSeconds('1h 20m'), 4800)
  assert.equal(clockSeconds('1 day 02:00:00'), 93600)
  assert.equal(clockSeconds('4 min read'), null)
  assert.equal(clockSeconds('Hello'), null)
  assert.equal(boxSeconds('02 HRS 14 MINS 09 SECS'), 8049)
})

test('timer memory: a real deadline passes, a restarted one is caught', () => {
  const start = { at: 0, end: 600_000 }
  assert.equal(checkTimer(start, { at: 300_000, left: 300 }).restarted, false)
  assert.equal(checkTimer(start, { at: 300_000, left: 600 }).restarted, true)
  assert.equal(checkTimer(null, { at: 0, left: 600 }).restarted, false)
})
