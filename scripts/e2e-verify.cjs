// Full UI verification for VaaniAlert (routes, every visible button, languages, responsive layout,
// loading/empty/error states, the Telugu core flow with real recorded speech, and failure scenarios).
//
// Usage (backend + frontend running, no API keys):
//   AUDIO_DIR=./audio BASE_URL=http://localhost:5173 node scripts/e2e-verify.cjs
// AUDIO_DIR must contain te.wav (spoken Telugu report) and silence.wav. Writes results JSON to RESULTS (optional).
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const AUDIO = process.env.AUDIO_DIR
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, '..', 'e2e-shots')
fs.mkdirSync(SHOTS, { recursive: true })
const results = []
const check = (section, name, pass, actual) => {
  results.push({ section, name, pass: !!pass, actual: String(actual ?? '') })
  console.log(`${pass ? 'PASS' : 'FAIL'}  [${section}] ${name} — ${actual ?? ''}`)
  if (process.env.RESULTS) fs.writeFileSync(process.env.RESULTS, JSON.stringify(results, null, 1))
}
const wavSeconds = (f) => {
  const b = fs.readFileSync(f)
  let off = 12, rate = 0
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4)
    if (id === 'fmt ') rate = b.readUInt32LE(off + 16)
    if (id === 'data') return size / rate
    off += 8 + size + (size % 2)
  }
}

let browser
async function newPage({ lang = 'te', onboarded = true, wav, init, geo, clientId, width = 390, height = 844 } = {}) {
  const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']
  if (wav) args.push(`--use-file-for-fake-audio-capture=${wav}`)
  const b = await chromium.launch({ args })
  const ctx = await b.newContext({
    viewport: { width, height },
    permissions: ['microphone', 'clipboard-read', 'clipboard-write', ...(geo ? ['geolocation'] : [])],
    geolocation: geo,
  })
  await ctx.addInitScript(
    ({ lang, onboarded, clientId }) => {
      try {
        if (lang) localStorage.setItem('va.lang', JSON.stringify(lang))
        if (onboarded) localStorage.setItem('va.onboarded', 'true')
        if (clientId) localStorage.setItem('va.clientId', clientId)
      } catch {
        /* non-app documents (e.g. about:blank) have no storage */
      }
    },
    { lang, onboarded, clientId },
  )
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
  page.requests = []
  page.on('request', (r) => page.requests.push(r.method() + ' ' + new URL(r.url()).pathname))
  page.close2 = () => b.close()
  return page
}

async function record(page, seconds) {
  await page.goto(BASE + '/report')
  await page.getByTestId('rec-stop').waitFor()
  await page.waitForFunction(() => !document.querySelector('[data-testid=rec-stop]')?.disabled, null, { timeout: 10000 })
  await page.waitForTimeout(seconds * 1000)
  await page.getByTestId('rec-stop').click()
  await page.getByTestId('audio-preview').waitFor()
}

const ONLY = (process.env.SECTIONS || '').split(',').filter(Boolean)
async function safe(section, name, fn) {
  if (ONLY.length && !ONLY.includes(section)) return
  const t0 = Date.now()
  try {
    await fn()
  } catch (e) {
    check(section, name, false, 'exception: ' + e.message.split('\n')[0])
  }
  console.log(`      (${section} / ${name}: ${((Date.now() - t0) / 1000).toFixed(0)}s)`)
}

async function apiReset() {
  await fetch(BASE + '/api/demo/reset', { method: 'POST' })
}

;(async () => {
  await apiReset()
  const te = path.join(AUDIO, 'te.wav'), silence = path.join(AUDIO, 'silence.wav')

  // ------------------------------------------------------------------ PHASE 2: routes
  await safe('Routes', 'all routes render', async () => {
    const own = await (await fetch(BASE + '/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'verify-owner' }, body: JSON.stringify({ transcript: 'Tree fell on the school road', language: 'en' }) })).json()
    const routes = ['/', '/language', '/welcome', '/home', '/report', '/report?mode=type', '/map', '/alerts', '/reports', `/reports/${own.report.id}`, '/tips', '/profile', '/answer', '/does-not-exist']
    const page = await newPage({ clientId: 'verify-owner' })
    for (const r of routes) {
      await page.goto(BASE + r)
      await page.waitForTimeout(r === '/' ? 300 : 1200)
      const h = await page.evaluate(() => (document.querySelector('h1')?.textContent || document.querySelector('img[alt=VaaniAlert]')?.alt || '').trim())
      const url = new URL(page.url())
      check('Routes', `GET ${r}`, h.length > 0 && page.errors.length === 0, `heading "${h.slice(0, 40)}" at ${url.pathname}${url.search}${page.errors.length ? ' errors: ' + page.errors.join(';') : ''}`)
    }
    await page.close2()
  })

  // ------------------------------------------------------------------ PHASE 2: every visible button
  await safe('Buttons', 'every visible button', async () => {
    await apiReset()
    const mk = async () => (await (await fetch(BASE + '/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'btn-owner' }, body: JSON.stringify({ transcript: 'Tree fell on the school road', language: 'en' }) })).json()).report.id
    const pages = ['/home', '/map', '/alerts', '/reports', 'OWN_REPORT', '/tips', '/profile', '/language', '/welcome', '/report?mode=type', '/does-not-exist']
    let total = 0
    const noop = []
    for (const p of pages) {
      const page = await newPage({ clientId: 'btn-owner' })
      const target = async () => (p === 'OWN_REPORT' ? `/reports/${await mk()}` : p)
      const ready = async () => {
        await page.goto(BASE + (await target()), { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
      }
      await ready()
      const sel = 'button:visible, a[href]:visible'
      const n = await page.locator(sel).count()
      for (let i = 0; i < n; i++) {
        await ready()
        const el = page.locator(sel).nth(i)
        if (!(await el.count())) continue
        const info = await el.evaluate((e) => ({
          label: (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
          href: e.getAttribute('href'),
          disabled: e.disabled === true,
          current: e.getAttribute('aria-current') === 'page',
          selected: e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-checked') === 'true',
          inMap: !!e.closest('.leaflet-container'),
        }))
        total++
        if (info.href && /^(https?:|tel:)/.test(info.href)) {
          check('Buttons', `${p} › ${info.label || info.href}`, true, `link to ${info.href}`)
          continue
        }
        if (info.current) {
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
          await page.waitForTimeout(200)
          const scrolled = await page.evaluate(() => window.scrollY)
          await el.click()
          await page.waitForTimeout(900)
          const top = await page.evaluate(() => window.scrollY)
          const effect = scrolled > 0 ? (top === 0 ? 'active tab: scrolled back to top' : null) : 'active tab (page not scrollable)'
          if (!effect) noop.push(`${p} › ${info.label}`)
          check('Buttons', `${p} › ${info.label}`, !!effect, effect || `scrollY ${scrolled} → ${top}`)
          continue
        }
        if (info.selected) {
          check('Buttons', `${p} › ${info.label}`, true, 'already-selected option (aria-selected/checked); re-selecting is a no-op by design')
          continue
        }
        if (info.disabled) {
          check('Buttons', `${p} › ${info.label}`, true, 'disabled in this state')
          continue
        }
        const before = { url: page.url(), dom: await page.evaluate(() => document.body.innerHTML.length + ':' + document.body.innerText) }
        const ttsReq = page.waitForRequest((r) => r.url().includes('/api/tts'), { timeout: 2500 }).catch(() => null)
        await el.click({ timeout: 3000 }).catch(() => {})
        await page.waitForTimeout(700)
        const after = { url: page.url(), dom: await page.evaluate(() => document.body.innerHTML.length + ':' + document.body.innerText) }
        const tts = await ttsReq
        if (!after.url.startsWith(BASE)) {
          noop.push(`${p} › ${info.label} (left the app)`)
          check('Buttons', `${p} › ${info.label}`, false, `left the app: ${after.url}`)
          continue
        }
        const effect = before.url !== after.url ? `navigated to ${new URL(after.url).pathname}${new URL(after.url).search}` : before.dom !== after.dom ? 'updated the screen' : tts ? 'requested speech audio' : null
        if (!effect) noop.push(`${p} › ${info.label}`)
        check('Buttons', `${p} › ${info.label}`, !!effect, effect || 'no visible effect')
      }
      check('Buttons', `${p}: no page errors`, page.errors.length === 0, page.errors.join('; ') || 'none')
      await page.close2()
    }
    check('Buttons', 'summary', noop.length === 0, `${total} buttons/links exercised; no-ops: ${noop.length ? noop.join(', ') : 'none'}`)
  })

  // ------------------------------------------------------------------ PHASE 2: language selection
  await safe('Language', 'switching', async () => {
    const greet = { te: 'నమస్తే!', hi: 'नमस्ते!', mr: 'नमस्कार!', en: 'Namaste!' }
    const native = { te: 'తెలుగు', hi: 'हिन्दी', mr: 'मराठी', en: 'English' }
    const page = await newPage({ lang: null, onboarded: true })
    for (const l of ['te', 'hi', 'mr', 'en']) {
      await page.goto(BASE + '/language')
      await page.getByRole('radio', { name: new RegExp(native[l]) }).click()
      await page.getByTestId('language-continue').click()
      await page.goto(BASE + '/home')
      await page.reload()
      const h = (await page.locator('h1').first().textContent()).trim()
      const htmlLang = await page.evaluate(() => document.documentElement.lang)
      const nav = await page.getByRole('navigation', { name: 'Main' }).innerText()
      check('Language', `select ${native[l]} → UI, persistence, <html lang>`, h.startsWith(greet[l]) && htmlLang === l, `h1 "${h}", lang="${htmlLang}", nav "${nav.replace(/\n/g, ' ')}"`)
    }
    await page.close2()
  })

  // ------------------------------------------------------------------ PHASE 2: responsive
  await safe('Responsive', 'layout', async () => {
    const routes = ['/', '/language', '/welcome', '/home', '/report', '/report?mode=type', '/map', '/alerts', '/reports', '/tips', '/profile']
    for (const [w, h] of [[320, 640], [360, 740], [390, 844], [768, 1024], [1280, 800], [1920, 1080]]) {
      const page = await newPage({ width: w, height: h })
      const issues = []
      for (const r of routes) {
        await page.goto(BASE + r)
        await page.waitForTimeout(r === '/map' ? 1500 : 800)
        const res = await page.evaluate(() => {
          const over = document.documentElement.scrollWidth - document.documentElement.clientWidth
          const small = [...document.querySelectorAll('button, a[href], [role=radio], [role=tab]')].filter((e) => {
            const b = e.getBoundingClientRect()
            return e.offsetParent && b.width > 0 && b.height < 36 && !e.closest('.leaflet-container')
          }).map((e) => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20))
          return { over, small }
        })
        if (res.over > 0) issues.push(`${r}: ${res.over}px horizontal overflow`)
        if (res.small.length) issues.push(`${r}: targets <36px: ${res.small.join('|')}`)
      }
      if (w === 320 || w === 1920) await page.screenshot({ path: `${SHOTS}/resp-${w}-last.png` })
      check('Responsive', `${w}×${h} (${routes.length} screens)`, issues.length === 0, issues.join('; ') || 'no overflow, all tap targets ≥36px')
      await page.close2()
    }
  })

  // ------------------------------------------------------------------ PHASE 2: loading / empty / error states
  await safe('States', 'loading', async () => {
    const page = await newPage()
    for (const [route, api] of [['/alerts', '/api/alerts'], ['/reports', '/api/reports'], ['/map', '/api/nearby-risks']]) {
      await page.route(`**${api}*`, async (r) => { await new Promise((res) => setTimeout(res, 1500)); await r.continue() })
      await page.goto(BASE + route)
      const loading = await page.getByRole('status').filter({ hasText: 'లోడ్ అవుతోంది' }).first().isVisible().catch(() => false)
      await page.waitForTimeout(2200)
      const gone = !(await page.getByRole('status').filter({ hasText: 'లోడ్ అవుతోంది' }).first().isVisible().catch(() => false))
      check('States', `loading state ${route}`, loading && gone, `spinner shown while ${api} pending: ${loading}; replaced by content: ${gone}`)
      await page.unroute(`**${api}*`)
    }
    await page.close2()
  })
  await safe('States', 'empty', async () => {
    const page = await newPage({ clientId: 'brand-new-user' })
    await page.goto(BASE + '/reports')
    await page.getByText('ఇంకా నివేదికలు లేవు').waitFor({ timeout: 5000 })
    const cta = page.getByRole('link', { name: 'ప్రమాదాన్ని తెలియజేయండి' })
    await cta.click()
    check('States', 'empty My Reports + call to action', page.url().endsWith('/report'), `empty message shown; CTA → ${new URL(page.url()).pathname}`)
    await page.close2()
    const far = await newPage({ geo: { latitude: 28.6139, longitude: 77.209 } })
    await far.addInitScript(() => localStorage.setItem('va.locationMode', '"device"'))
    await far.goto(BASE + '/map')
    const emptyMap = await far.getByText('సమీపంలో ప్రమాద నివేదికలు లేవు').waitFor({ timeout: 8000 }).then(() => true).catch(() => false)
    await far.goto(BASE + '/alerts')
    const emptyAlerts = await far.getByText('ప్రస్తుతం హెచ్చరికలు లేవు').waitFor({ timeout: 8000 }).then(() => true).catch(() => false)
    await far.goto(BASE + '/home')
    await far.getByTestId('risk-summary').filter({ hasText: /\S/ }).waitFor({ timeout: 8000 })
    const summary = await far.getByTestId('risk-summary').innerText()
    check('States', 'empty Nearby / Alerts with device location far from any report (Delhi)', emptyMap && emptyAlerts && summary.includes('5 కి.మీ.'), `map empty: ${emptyMap}; alerts empty: ${emptyAlerts}; home: "${summary.replace(/\n/g, ' ')}"`)
    await far.close2()
  })
  await safe('States', 'error', async () => {
    const page = await newPage()
    for (const route of ['/reports', '/alerts', '/map', '/home']) {
      await page.route('**/api/**', (r) => r.abort('internetdisconnected'))
      await page.goto(BASE + route)
      const errEl = route === '/home' ? page.getByTestId('risk-summary').filter({ hasText: 'చేరుకోలేకపోయాం' }) : page.getByRole('alert').filter({ hasText: 'చేరుకోలేకపోయాం' })
      const shown = await errEl.first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false)
      await page.unroute('**/api/**')
      let recovered = route === '/home'
      if (route !== '/home') {
        await page.getByRole('button', { name: 'మళ్ళీ' }).click()
        recovered = await page.getByRole('alert').waitFor({ state: 'detached', timeout: 6000 }).then(() => true).catch(() => false)
      }
      check('States', `error state ${route} (API unreachable) + retry`, shown && recovered, `network error message: ${shown}; recovered after Retry: ${recovered}`)
    }
    await page.close2()
  })

  // ------------------------------------------------------------------ PHASE 3: Telugu core flow from a fresh install
  await safe('Core flow', 'Telugu', async () => {
    await apiReset()
    const page = await newPage({ lang: null, onboarded: false, wav: te })
    await page.goto(BASE + '/')
    await page.waitForURL('**/language', { timeout: 5000 })
    check('Core flow', '1. launch → splash → language screen', true, new URL(page.url()).pathname)
    await page.getByRole('radio', { name: /తెలుగు/ }).click()
    await page.getByTestId('language-continue').click()
    await page.waitForURL('**/welcome')
    for (let i = 0; i < 3; i++) await page.getByTestId('onboarding-next').click()
    await page.waitForURL('**/home')
    await page.locator('h1', { hasText: 'నమస్తే' }).waitFor({ timeout: 5000 }).catch(() => {})
    check('Core flow', '2. select Telugu → onboarding → home', (await page.locator('h1').first().textContent()).includes('నమస్తే'), await page.locator('h1').first().textContent())
    await page.getByTestId('speak-now').click()
    await page.getByTestId('rec-stop').waitFor()
    await page.waitForFunction(() => !document.querySelector('[data-testid=rec-stop]')?.disabled)
    const secs = wavSeconds(te)
    await page.waitForTimeout(secs * 1000)
    const timer = await page.getByTestId('rec-timer').textContent()
    await page.getByTestId('rec-stop').click()
    await page.getByTestId('audio-preview').waitFor()
    check('Core flow', '3. open voice reporting → record real Telugu speech', /^0:(09|10|11)$/.test(timer), `recorded ${secs.toFixed(1)}s file, timer ${timer}`)
    const msg = await page.getByTestId('browser-stt-failed').or(page.getByText(/ఆటోమేటిక్ లిప్యంతరణ|మాటలు వినిపించలేదు/)).first().textContent()
    const empty = (await page.getByTestId('transcript-input').inputValue()) === ''
    const sttCalled = page.requests.some((r) => r.includes('/api/reports/transcribe'))
    check('Core flow', '4. transcription (no STT key, headless browser recognizer) → honest message, nothing invented', empty && !sttCalled, `"${msg.trim()}"; transcript empty: ${empty}; server STT called: ${sttCalled}`)
    await page.getByRole('button', { name: 'ప్లే' }).click()
    await page.waitForTimeout(1200)
    const playing = await page.getByRole('button', { name: 'పాజ్' }).isVisible()
    check('Core flow', '5. transcript review: play back recording', playing, `preview playing: ${playing}`)
    await page.getByTestId('use-demo').click()
    const demoLabel = await page.getByTestId('demo-label').textContent()
    check('Core flow', '6. demo fallback clearly labelled', demoLabel.includes('డెమో మోడ్') && demoLabel.includes('రాలేదు'), demoLabel)
    const tts = page.waitForResponse((r) => r.url().endsWith('/api/tts'), { timeout: 30000 }).catch(() => null)
    const submit = page.waitForResponse((r) => r.url().endsWith('/api/reports') && r.request().method() === 'POST')
    await page.getByTestId('submit-report').click()
    await page.getByTestId('processing').waitFor()
    const sub = await (await submit).json()
    const a = sub.analysis
    check('Core flow', '7. submit → processing screen', true, 'processing steps shown')
    check('Core flow', '8. hazard extraction', a.hazard_detail === 'culvert_overtopped' && a.location_key === 'village_culvert_road', `${a.hazard_type}/${a.hazard_detail} at ${a.location_key}, confidence ${a.confidence}`)
    check('Core flow', '9. corroboration', a.verification_status === 'verified_hotspot' && a.corroboration_count === 3, `${a.verification_status}, ${a.corroboration_count} supporting (${a.provenance.live_reports} real, ${a.provenance.demo_reports} demo)`)
    check('Core flow', '10. risk assessment', a.risk_level === 'HIGH' && a.risk_score === 79, `${a.risk_level} ${a.risk_score}/100: ${a.risk_factors.map((f) => f.label + ' ' + f.points).join(', ')}`)
    await page.waitForURL(/\/reports\/\d+$/, { timeout: 15000 })
    await page.getByTestId('result-card').waitFor()
    const badge = await page.getByTestId('risk-badge').first().textContent()
    const prov = await page.getByTestId('provenance').innerText()
    check('Core flow', '11. result screen', badge === 'ఎక్కువ' && prov.includes('నియమ ఆధారిత ఇంజిన్ (డెమో మోడ్') && prov.includes('0 నిజమైనవి · 3 డెమో'), `badge ${badge}; provenance: ${prov.replace(/\n/g, ' | ').slice(0, 160)}`)
    const r = await tts
    const spoken = await page.getByTestId('voice-player').locator('blockquote').textContent()
    await page.getByTestId('server-voice-note').waitFor({ timeout: 8000 }).catch(() => {})
    const note = await page.getByTestId('server-voice-note').textContent().catch(() => '')
    check('Core flow', '12. Telugu voice response (auto-play, offline espeak — device has no Telugu voice)', r && r.status() === 200 && r.headers()['content-type'] === 'audio/wav' && spoken.includes('కల్వర్టు') && note.includes('ఆఫ్‌లైన్'), `${r ? r.status() + ' ' + r.headers()['content-type'] + ' ' + (await r.body()).length + ' bytes' : 'no audio'}; label "${note}"; text "${spoken.slice(0, 60)}…"`)
    const id = Number(page.url().split('/').pop())
    const saved = await (await fetch(`${BASE}/api/reports/${id}`)).json()
    check('Core flow', '13. report saved (SQLite)', saved.id === id && saved.transcript_source === 'demo_sample' && saved.language === 'te', `id ${id}, source ${saved.transcript_source}, lang ${saved.language}, ${saved.risk_level}`)
    await page.getByTestId('done').click()
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'నివేదికలు' }).click()
    await page.getByTestId('my-report').first().waitFor()
    const items = await page.getByTestId('my-report').count()
    const text = await page.getByTestId('my-report').first().innerText()
    await page.getByTestId('my-report').first().click()
    await page.getByTestId('result-card').waitFor()
    const canResolve = await page.getByRole('button', { name: 'పరిష్కారమైనట్లు గుర్తించండి' }).isVisible()
    check('Core flow', '14. retrieve report in My Reports → detail', items === 1 && text.includes('కల్వర్టు') && page.url().endsWith(`/reports/${id}`) && canResolve, `${items} report listed; opens /reports/${id}; owner can resolve: ${canResolve}`)
    check('Core flow', 'no page errors', page.errors.length === 0, page.errors.join('; ') || 'none')
    await page.screenshot({ path: `${SHOTS}/core-detail.png`, fullPage: true })
    await page.close2()
  })

  // ------------------------------------------------------------------ PHASE 3: scenarios
  await safe('Scenarios', 'safety question', async () => {
    const page = await newPage({ clientId: 'q-user' })
    await page.goto(BASE + '/report?mode=type')
    await page.getByTestId('transcript-input').fill('కల్వర్టు రోడ్డుకు వెళ్ళవచ్చా?')
    await page.getByTestId('submit-report').click()
    await page.waitForURL('**/answer', { timeout: 10000 })
    const ans = await page.getByTestId('voice-player').locator('blockquote').textContent()
    const mine = await (await fetch(BASE + '/api/reports', { headers: { 'X-Client-Id': 'q-user' } })).json()
    check('Scenarios', 'safety-question intent → spoken answer, nothing saved', ans.includes('కల్వర్టు') && mine.length === 0, `answer "${ans.slice(0, 70)}…"; saved reports: ${mine.length}`)
    await page.close2()
  })
  await safe('Scenarios', 'mic denied', async () => {
    const page = await newPage({ init: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')) } })
    await page.goto(BASE + '/report')
    const t = await page.getByTestId('mic-blocked').innerText()
    await page.getByRole('button', { name: 'టైప్ చేయండి' }).click()
    const review = await page.getByTestId('transcript-input').isVisible()
    check('Scenarios', 'microphone permission denied → explanation, Try again, Type instead', t.includes('నిరాకరించబడింది') && review, `"${t.split('\n')[0]}"; type-instead opens review: ${review}`)
    await page.close2()
  })
  await safe('Scenarios', 'no MediaRecorder', async () => {
    const page = await newPage({ init: () => { delete window.MediaRecorder } })
    await page.goto(BASE + '/report')
    const t = await page.getByTestId('mic-blocked').innerText()
    check('Scenarios', 'browser cannot record → unsupported message', t.includes('రికార్డ్ చేయలేదు'), t.split('\n').slice(1, 3).join(' '))
    await page.close2()
  })
  await safe('Scenarios', 'no speech recognition API', async () => {
    const page = await newPage({ wav: te, init: () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition } })
    await record(page, 3)
    const msg = await page.getByText('ఆటోమేటిక్ లిప్యంతరణ అందుబాటులో లేదు').isVisible()
    const empty = (await page.getByTestId('transcript-input').inputValue()) === ''
    check('Scenarios', 'browser speech recognition unavailable → "not available", type or demo sample', msg && empty, `message shown: ${msg}; transcript empty: ${empty}`)
    await page.close2()
  })
  await safe('Scenarios', 'speech recognition error', async () => {
    const page = await newPage({ wav: te, init: () => {
      window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onerror?.({ error: 'network' }); this.onend?.() }, 200) } stop() {} abort() {} }
    } })
    await record(page, 2)
    const t = await page.getByTestId('browser-stt-failed').textContent()
    check('Scenarios', 'browser recognizer fails (network error) → specific message', t.includes('లిప్యంతరీకరించలేకపోయింది'), t)
    await page.close2()
  })
  await safe('Scenarios', 'speech recognition works (stubbed recognizer)', async () => {
    const page = await newPage({ wav: te, init: () => {
      window.SpeechRecognition = window.webkitSpeechRecognition = class {
        start() { setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది' }], { isFinal: true })] }), 400) }
        stop() {} abort() {}
      }
    } })
    await page.goto(BASE + '/report')
    await page.getByTestId('rec-stop').waitFor()
    await page.waitForTimeout(1500)
    const live = await page.getByText('“కల్వర్టు మీదుగా').isVisible()
    await page.getByTestId('rec-stop').click()
    await page.getByTestId('audio-preview').waitFor()
    const src = await page.getByTestId('transcript-source').textContent()
    const val = await page.getByTestId('transcript-input').inputValue()
    check('Scenarios', 'browser recognizer result → live transcript + "Transcribed by your browser" (recognizer stubbed; real one needs Chrome speech service)', live && src.includes('బ్రౌజర్') && val.startsWith('కల్వర్టు'), `live text shown: ${live}; source "${src}"; transcript "${val}"`)
    await page.close2()
  })
  await safe('Scenarios', 'silent recording', async () => {
    const page = await newPage({ wav: silence })
    await record(page, 3)
    const empty = (await page.getByTestId('transcript-input').inputValue()) === ''
    const msg = await page.getByTestId('browser-stt-failed').or(page.getByText(/మాటలు వినిపించలేదు|ఆటోమేటిక్ లిప్యంతరణ/)).first().textContent()
    await page.getByTestId('submit-report').click()
    const val = await page.getByRole('alert').textContent()
    check('Scenarios', 'empty/silent recording → no transcript, message, submit blocked', empty && val.includes('కొన్ని పదాల్లో'), `transcript empty: ${empty}; "${msg.trim()}"; submit → "${val}"`)
    await page.close2()
  })
  await safe('Scenarios', 'network failure on submit', async () => {
    const page = await newPage({ clientId: 'net-user' })
    await page.goto(BASE + '/report?mode=type')
    await page.getByTestId('use-demo').click()
    await page.route('**/api/reports', (r) => r.abort('internetdisconnected'))
    await page.getByTestId('submit-report').click()
    const err = await page.getByRole('alert').filter({ hasText: 'చేరుకోలేకపోయాం' }).textContent({ timeout: 8000 })
    const kept = (await page.getByTestId('transcript-input').inputValue()).length > 10
    await page.unroute('**/api/reports')
    await page.getByTestId('submit-report').click()
    const ok = await page.waitForURL(/\/reports\/\d+$/, { timeout: 15000 }).then(() => true).catch(() => false)
    check('Scenarios', 'network/API failure on submit → message, transcript kept, retry succeeds', kept && ok, `"${err}"; transcript kept: ${kept}; resubmit ok: ${ok}`)
    await page.close2()
  })
  await safe('Scenarios', 'server errors on submit', async () => {
    const page = await newPage()
    await page.goto(BASE + '/report?mode=type')
    await page.getByTestId('use-demo').click()
    const out = []
    for (const [code, expect] of [[500, 'ఏదో పొరపాటు'], [429, 'ఒక నిమిషం ఆగి']]) {
      await page.route('**/api/reports', (r) => r.fulfill({ status: code, contentType: 'application/json', body: '{"detail":"x"}' }))
      await page.getByTestId('submit-report').click()
      const t = await page.getByRole('alert').filter({ hasText: expect }).textContent({ timeout: 8000 }).catch(() => '')
      out.push(`${code} → "${t}"`)
      await page.unroute('**/api/reports')
    }
    check('Scenarios', 'API 500 and 429 on submit → readable messages (responses mocked)', out.every((o) => !o.endsWith('""')), out.join('; '))
    await page.close2()
  })
  await safe('Scenarios', 'no AI / no STT key', async () => {
    const cfg = await (await fetch(BASE + '/api/config')).json()
    check('Scenarios', 'no AI key → rule engine, labelled; no STT key → no server transcription offered', cfg.ai_provider === 'rules' && !cfg.stt_server_available && cfg.demo_mode, JSON.stringify({ ai: cfg.ai_provider, stt: cfg.stt_provider, demo_mode: cfg.demo_mode }))
  })
  await safe('Scenarios', 'offline TTS from Safety Tips & Profile', async () => {
    const page = await newPage()
    await page.goto(BASE + '/profile')
    const status = await page.getByText('ఆఫ్‌లైన్ వాయిస్ అందుబాటులో ఉంది').waitFor({ timeout: 5000 }).then(() => true).catch(() => false)
    const req = page.waitForResponse((r) => r.url().endsWith('/api/tts'), { timeout: 15000 }).catch(() => null)
    await page.getByRole('button', { name: 'వాయిస్ పరీక్షించండి' }).click()
    const r = await req
    await page.goto(BASE + '/tips')
    const req2 = page.waitForResponse((r) => r.url().endsWith('/api/tts'), { timeout: 15000 }).catch(() => null)
    await page.getByRole('button', { name: 'వినండి' }).first().click()
    const r2 = await req2
    check('Scenarios', 'offline TTS fallback (Profile test voice, Safety Tips listen)', status && r?.status() === 200 && r2?.status() === 200, `profile shows offline voice: ${status}; test voice ${r?.status()} ${r?.headers()['content-type']}; tips ${r2?.status()}`)
    await page.close2()
  })
  await safe('Scenarios', 'reset demo data', async () => {
    const page = await newPage({ clientId: 'reset-user' })
    await page.goto(BASE + '/report?mode=type')
    await page.getByTestId('use-demo').click()
    await page.getByTestId('submit-report').click()
    await page.waitForURL(/\/reports\/\d+$/, { timeout: 15000 })
    const before = (await (await fetch(BASE + '/api/reports', { headers: { 'X-Client-Id': 'reset-user' } })).json()).length
    await page.goto(BASE + '/profile')
    await page.getByTestId('reset-demo').click()
    await page.getByText('డెమో డేటా పునరుద్ధరించబడింది').waitFor({ timeout: 6000 })
    await page.goto(BASE + '/reports')
    const emptyShown = await page.getByText('ఇంకా నివేదికలు లేవు').waitFor({ timeout: 6000 }).then(() => true).catch(() => false)
    const risks = await (await fetch(BASE + '/api/nearby-risks')).json()
    check('Scenarios', 'reset demo data (Profile)', before === 1 && emptyShown && risks.length === 8 && risks.every((x) => x.is_demo), `reports before ${before}; My Reports empty after: ${emptyShown}; nearby = ${risks.length} demo reports`)
    await page.close2()
  })

  const pass = results.filter((r) => r.pass).length
  console.log(`\n${pass}/${results.length} checks passed`)
  if (process.env.RESULTS) fs.writeFileSync(process.env.RESULTS, JSON.stringify(results, null, 1))
  if (pass !== results.length) process.exitCode = 1
})()
