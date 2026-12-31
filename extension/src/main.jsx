import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { PATTERNS } from '../../core/patterns.js'
import './popup.css'

const page = async (func, args = []) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const run = extra => chrome.scripting.executeScript({ target: { tabId: tab.id }, ...extra })
  await run({ files: ['scanner.js'] })
  return (await run({ func, args }))[0].result
}

function report(r) {
  const lines = r.findings.map(f => `${f.n}. ${PATTERNS[f.pattern].name}: "${f.text}"\n   ${f.why}`)
  return `Possible dark patterns on ${r.site}\nPage: ${r.title}\nChecked: ${new Date().toLocaleString()}\n\n${lines.join('\n\n')}\n\nFound by an automated tool. Please check each point before you act on it.\nIn India, you can report problems to the National Consumer Helpline: call 1915 or visit consumerhelpline.gov.in`
}

function Finding({ f, i, api, canAsk }) {
  const p = PATTERNS[f.pattern]
  const [ai, setAi] = useState(null)
  const ask = async () => {
    setAi({ note: 'Asking…' })
    try {
      const r = await fetch(api + '/api/explain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: f.text, pattern: f.pattern }) })
      const j = await r.json()
      setAi(r.ok ? j : { note: j.detail })
    } catch { setAi({ note: 'The server could not be reached.' }) }
  }
  return (
    <li style={{ '--i': i }}>
      <h2><b>{f.n}</b>{p.name}{f.count > 1 && <span>{f.count} times</span>}</h2>
      <q>{f.text}</q>
      <p><strong>{f.proof ? 'Strong evidence' : f.confidence === 'high' ? 'Likely' : 'Worth checking'}.</strong> {f.why}</p>
      {f.words?.length > 0 && <p className="words">Words that gave it away: {f.words.map(w => <i key={w}>{w}</i>)}</p>}
      <p>{p.advice}</p>
      {ai && <p className="ai">{ai.note || <><strong>Second opinion: {ai.verdict}.</strong> {ai.reason}</>}</p>}
      <div><button onClick={() => page(id => globalThis.unmask.show(id), [f.id])}>Show on page</button>
        {canAsk && !ai && <button onClick={ask}>Ask AI</button>}</div>
    </li>
  )
}

function App() {
  const [state, setState] = useState({ busy: true })
  const [api, setApi] = useState('http://localhost:8000')
  const [server, setServer] = useState(null)
  const [note, setNote] = useState('')

  const scan = async () => {
    setState({ busy: true })
    try { setState({ result: await page(() => globalThis.unmask.scan()) }) }
    catch { setState({ error: 'This page can’t be scanned. Browser pages and the Chrome Web Store are off limits. Open a shopping site and try again.' }) }
  }
  const connect = url => fetch(url + '/api/config').then(r => r.json()).then(setServer).catch(() => setServer(null))
  useEffect(() => {
    scan()
    chrome.storage.local.get('api').then(({ api: saved }) => { const u = saved || api; setApi(u); connect(u) })
  }, [])

  const r = state.result
  const share = async () => {
    try {
      const patterns = r.findings.map(f => ({ pattern: f.pattern, source: f.source, confidence: f.confidence }))
      const res = await fetch(api + '/api/scans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site: r.site, checked: r.checked, patterns }) })
      setNote(res.ok ? 'Shared. Thank you.' : (await res.json()).detail?.toString() || 'It could not be shared.')
    } catch { setNote('The server could not be reached.') }
  }
  const saveApi = e => {
    const u = e.target.value.trim().replace(/\/+$/, '')
    setApi(u)
    chrome.storage.local.set({ api: u })
    connect(u)
  }

  return (
    <main>
      <header><h1>Unmask</h1><button onClick={scan} disabled={state.busy}>Scan again</button></header>
      {state.busy && <div className="radar"><span><i /><i /><i /></span><p className="big">Scanning this page</p></div>}
      {state.error && <p className="big">{state.error}</p>}
      {r && <>
        <div className={'total' + (r.findings.length ? '' : ' ok')}><b>{r.findings.length}</b><p className="big">possible {r.findings.length === 1 ? 'trick' : 'tricks'} on {r.site}</p></div>
        <p className="small">{r.checked} parts of the page checked on your device.{!r.findings.length && ' This does not prove that the page is fair.'}</p>
        <ul>{r.findings.map((f, i) => <Finding key={f.id} f={f} i={i} api={api} canAsk={server?.llm} />)}</ul>
        {r.findings.length > 0 && <div className="row">
          <button onClick={() => navigator.clipboard.writeText(report(r)).then(() => setNote('Report copied.'))}>Copy report</button>
          {server && <button onClick={share}>Share result</button>}
          <button onClick={() => page(() => globalThis.unmask.clear()).then(() => setNote('Highlights removed.'))}>Clear highlights</button>
        </div>}
        <p className="small" role="status">{note}</p>
      </>}
      <details><summary>Settings and privacy</summary>
        <label>Server address<input defaultValue={api} key={api} onBlur={saveApi} /></label>
        <p className="small">{server ? 'Connected.' : 'Not connected. Scanning works without a server.'}</p>
        <p className="small">Pages are checked on your device. “Share result” sends only the site name and the types found. “Ask AI” sends that one piece of text.</p>
      </details>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
