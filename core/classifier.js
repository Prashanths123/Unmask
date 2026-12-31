// Runs the trained model in the browser. No text leaves the device.
import model from './model.json' with { type: 'json' }

const TOKEN = /[a-z]+(?:'[a-z]+)?|[0-9]+|[%!?:$£€₹]/g
export const tokens = text =>
  (text.toLowerCase().replaceAll('’', "'").match(TOKEN) || []).map(t => (t[0] >= '0' && t[0] <= '9' ? '0' : t))

// TF-IDF, then logistic regression: the same maths as ml/train.py.
export function classify(text) {
  const words = tokens(text)
  const counts = new Map()
  const add = t => Object.hasOwn(model.terms, t) && counts.set(t, (counts.get(t) || 0) + 1)
  words.forEach((w, i) => { add(w); if (i) add(words[i - 1] + ' ' + w) })
  const known = words.filter(w => Object.hasOwn(model.terms, w)).length

  const weights = [...counts].map(([t, n]) => [t, (1 + Math.log(n)) * model.terms[t][0]])
  const norm = Math.hypot(...weights.map(w => w[1])) || 1
  const raw = model.bias.map((b, c) => weights.reduce((s, [t, w]) => s + (w / norm) * model.terms[t][c + 1], b))
  const top = Math.max(...raw)
  const exp = raw.map(z => Math.exp(z - top))
  const sum = exp.reduce((a, b) => a + b, 0)
  const probs = exp.map(e => e / sum)

  const clean = model.classes.indexOf(model.clean)
  let best = clean ? 0 : 1
  probs.forEach((p, c) => { if (c !== clean && p > probs[best]) best = c })
  const score = 1 - probs[clean]
  // Which words pushed the answer? Compare the winning class with "clean".
  const why = weights
    .map(([t, w]) => [t.replaceAll('0', '#'), (w / norm) * (model.terms[t][best + 1] - model.terms[t][clean + 1])])
    .filter(([t, v]) => v > 0.3 && !/[#%!?:$£€₹]/.test(t)) // show words, not symbols
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t]) => t)
  // Mostly unknown words means the model is guessing, so don't trust it.
  const trusted = words.length > 1 && known / words.length >= 0.6
  return { category: model.classes[best], score, flagged: trusted && score >= model.threshold, why }
}
