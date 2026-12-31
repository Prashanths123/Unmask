import { createRoot } from 'react-dom/client'
import { useRef } from 'react'
import './app.css'

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const SHOP = import.meta.env.VITE_SHOP_URL || '/demo/'
const SAMPLE = [['Only 2 left in stock', '', 'False urgency'], ['Damage protection, already ticked', '₹149', 'Basket sneaking'], ['Convenience fee', '₹49', 'Drip pricing']]

function Preview() {
  const el = useRef(null)
  const lean = e => {
    if (calm || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    el.current.style.transform = `rotateY(${((e.clientX - r.left) / r.width - 0.5) * 8}deg) rotateX(${(0.5 - (e.clientY - r.top) / r.height) * 6}deg)`
  }
  return (
    <div className="preview" onPointerMove={lean} onPointerLeave={() => { el.current.style.transform = '' }}>
      <div ref={el}>
        <p className="cap">Example scan</p>
        {SAMPLE.map(([a, price, tag]) => <div className="line" key={a}><span>{a}</span><span>{price}</span><b>{tag}</b></div>)}
        <div className="line sum"><span>Total</span><span>₹1,497</span></div>
        <p className="cap">Headphones ₹1,299, plus ₹198 you did not choose.</p>
      </div>
    </div>
  )
}

const STEPS = [
  ['Click the icon', 'Open a shopping page and click Unmask. It reads only that page, and only after you click.'],
  ['It checks the page', 'Rules look for ticked boxes, late fees and running timers. An AI model on your device reads the wording.'],
  ['You see what it found', 'Each possible trick is outlined on the page, with the reason and what to do about it.'],
]

createRoot(document.getElementById('root')).render(<main>
  <section className="hero">
    <h1>Unmask</h1>
    <div>
      <p className="tag">See the tricks shopping sites use</p>
      <p>A Chrome extension that finds fake timers, hidden fees and pre-ticked extras, and explains each one.</p>
      <div className="row"><a className="main" href="#install">Add it to Chrome</a><a href={SHOP}>Try the test shop</a></div>
    </div>
    <Preview />
  </section>
  <section>
    <h2>How it works</h2>
    <ol className="how">{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
  </section>
  <section id="install">
    <h2>Add it to Chrome</h2>
    <ol className="steps">
      <li>Download the project on a computer and unzip it.</li>
      <li>Open <code>chrome://extensions</code> in Chrome.</li>
      <li>Turn on Developer mode, at the top right.</li>
      <li>Choose “Load unpacked” and select the <code>extension/dist</code> folder.</li>
      <li>Open a shopping site and click the Unmask icon.</li>
    </ol>
  </section>
</main>)
