// End-to-end test of the core voice flow with REAL speech audio fed into Chromium's microphone:
// Microphone -> Transcription -> Hazard extraction -> Verification -> Risk -> Recommendations -> Voice.
//
// Env: AUDIO_DIR with te.wav / en.wav / silence.wav (spoken reports, e.g. made with espeak-ng),
//      DEMO_URL  (app with no keys; default http://localhost:5173),
//      STT_URL   (app wired to a Whisper-compatible STT; optional, e.g. http://localhost:8002),
//      STT_DOUBLE_URL (scripts/stt_test_double.py, to confirm what audio it received; optional),
//      SHOTS_DIR (screenshots).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const AUDIO = process.env.AUDIO_DIR;
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, '..', 'e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });
// Walk RIFF chunks: ffmpeg may insert a LIST chunk before 'data'.
const wavSeconds = (f) => {
  const b = fs.readFileSync(f);
  let off = 12, byteRate = 0;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4);
    if (id === 'fmt ') byteRate = b.readUInt32LE(off + 16);
    if (id === 'data') return size / byteRate;
    off += 8 + size + (size % 2);
  }
  throw new Error('no data chunk in ' + f);
};
const results = [];
const ok = (cond, msg) => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1; };

async function session(base, lang, wav, name, fn) {
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  await ctx.addInitScript((l) => { localStorage.setItem('va.lang', JSON.stringify(l)); localStorage.setItem('va.onboarded', 'true'); }, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try { await fn(page, name); } catch (e) { ok(false, `${name}: ${e.message.split('\n')[0]}`); await page.screenshot({ path: `${SHOTS}/${name}-failure.png` }); }
  ok(errors.length === 0, `${name}: no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
  await browser.close();
}

async function record(page, base, seconds) {
  await page.goto(base + '/report');
  await page.getByTestId('rec-stop').waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-testid=rec-stop]').disabled);
  await page.waitForTimeout(seconds * 1000);
  const timer = await page.getByTestId('rec-timer').textContent();
  await page.getByTestId('rec-stop').click();
  await page.getByTestId('audio-preview').waitFor();
  return timer;
}

async function submitAndCheckResult(page, name, expect) {
  // The result page speaks automatically, so listen for the voice request before submitting.
  const ttsResp = page.waitForResponse((r) => r.url().endsWith('/api/tts'), { timeout: 30000 }).catch(() => null);
  await page.getByTestId('submit-report').click();
  await page.getByTestId('processing').waitFor();
  await page.waitForURL(/\/reports\/\d+$/, { timeout: 15000 });
  await page.getByTestId('result-card').waitFor();
  const id = Number(page.url().split('/').pop());
  ok((await page.getByTestId('risk-badge').first().textContent()) === expect.level, `${name}: risk badge = ${expect.level}`);
  ok((await page.getByTestId('result-card').textContent()).includes(expect.hazard), `${name}: hazard shown "${expect.hazard}"`);
  ok((await page.getByTestId('prov-transcript').textContent()).includes(expect.transcriptLabel), `${name}: provenance transcript "${expect.transcriptLabel}"`);
  ok((await page.getByTestId('prov-analysis').textContent()).includes(expect.analysisLabel), `${name}: provenance analysis "${expect.analysisLabel}"`);
  ok((await page.getByTestId('prov-reports').textContent()).includes(expect.reportsLabel), `${name}: provenance reports "${expect.reportsLabel}"`);
  ok(!/^AI /.test(await page.getByTestId('confidence-label').textContent()), `${name}: confidence not labelled as AI when rules ran`);
  // Headless Chromium has no installed voices, so the response must come from the offline server voice.
  const resp = await ttsResp;
  ok(!!resp && resp.status() === 200 && resp.headers()['content-type'] === 'audio/wav', `${name}: spoken response auto-played via server voice (${resp ? resp.status() + ' ' + resp.headers()['content-type'] : 'no request'})`);
  if (resp) ok((await resp.body()).length > 20000, `${name}: voice audio has content (${(await resp.body()).length} bytes)`);
  await page.getByTestId('tts-stop').waitFor({ timeout: 8000 }).then(() => ok(true, `${name}: playing (Stop button shown)`)).catch(() => ok(false, `${name}: playing state`));
  ok(await page.getByTestId('server-voice-note').isVisible(), `${name}: offline voice labelled`);
  await page.getByTestId('tts-stop').click();
  await page.getByTestId('tts-listen').waitFor({ timeout: 3000 }).then(() => ok(true, `${name}: Stop works -> Replay`)).catch(() => ok(false, `${name}: Stop`));
  await page.screenshot({ path: `${SHOTS}/${name}-result.png`, fullPage: true });
  return id;
}

(async () => {
  const DEMO = process.env.DEMO_URL || 'http://localhost:5173';
  const STT = process.env.STT_URL;
  const DOUBLE = process.env.STT_DOUBLE_URL;
  const te = path.join(AUDIO, 'te.wav'), en = path.join(AUDIO, 'en.wav'), silence = path.join(AUDIO, 'silence.wav');
  const SKIP_DEMO = process.env.SKIP_DEMO === '1'  // skip scenario A (e.g. when the demo server is busy)
  if (!SKIP_DEMO) await fetch(DEMO + '/api/demo/reset', { method: 'POST' });
  if (STT) await fetch(STT + '/api/demo/reset', { method: 'POST' });

  // A. Demo mode: no STT keys -> honest fallback, labelled demo sample
  if (!SKIP_DEMO) await session(DEMO, 'te', te, 'A-demo-te', async (page, name) => {
    const timer = await record(page, DEMO, wavSeconds(te));
    ok(/^0:(09|10|11)$/.test(timer), `${name}: recorded ~${wavSeconds(te).toFixed(1)}s of Telugu speech (timer ${timer})`);
    const notice = page.getByTestId('browser-stt-failed').or(page.getByText(/ఆటోమేటిక్ లిప్యంతరణ|మాటలు వినిపించలేదు/)).first();
    await notice.waitFor();
    const msg = await notice.textContent();
    ok(!!msg, `${name}: no live transcription available -> told the user: "${msg.trim().slice(0, 60)}…"`);
    ok((await page.getByTestId('transcript-input').inputValue()) === '', `${name}: transcript left empty (nothing faked)`);
    await page.getByTestId('use-demo').click();
    ok(await page.getByTestId('demo-label').isVisible(), `${name}: demo sample clearly labelled`);
    await page.screenshot({ path: `${SHOTS}/${name}-review.png` });
    const id = await submitAndCheckResult(page, name, { level: 'ఎక్కువ', hazard: 'వాగు పొంగడం', transcriptLabel: 'డెమో మోడ్', analysisLabel: 'నియమ ఆధారిత', reportsLabel: '0 నిజమైనవి · 3 డెమో' });
    const saved = await (await fetch(`${DEMO}/api/reports/${id}`)).json();
    ok(saved.transcript_source === 'demo_sample' && saved.analysis_provider === 'rules' && saved.risk_level === 'HIGH', `${name}: saved in SQLite (source=${saved.transcript_source}, analysis=${saved.analysis_provider}, ${saved.risk_level})`);
  });

  if (STT) {
    // B. Real recorded Telugu speech -> server STT -> full pipeline
    await session(STT, 'te', te, 'B-stt-te', async (page, name) => {
      await record(page, STT, wavSeconds(te));
      await page.getByTestId('transcript-source').waitFor({ timeout: 20000 });
      const src = await page.getByTestId('transcript-source').textContent();
      const text = await page.getByTestId('transcript-input').inputValue();
      ok(src.includes('స్పీచ్ సర్వీస్'), `${name}: transcript labelled as speech-service transcription ("${src}")`);
      ok(text.includes('కల్వర్టు'), `${name}: transcript filled: "${text}"`);
      if (DOUBLE) {
        const last = await (await fetch(DOUBLE + '/_last')).json();
        ok(last.language === 'te' && last.voiced_s > 4, `${name}: STT received the recording (${last.content_type}, ${last.bytes} bytes, ${last.duration_s}s, ${last.voiced_s}s voiced, lang=${last.language})`);
      }
      await submitAndCheckResult(page, name, { level: 'ఎక్కువ', hazard: 'వాగు పొంగడం', transcriptLabel: 'స్పీచ్ సర్వీస్', analysisLabel: 'నియమ ఆధారిత', reportsLabel: '0 నిజమైనవి · 3 డెమో' });
    });
    // C. English speech, and corroboration now includes the real Telugu report from B
    await session(STT, 'en', en, 'C-stt-en', async (page, name) => {
      await record(page, STT, wavSeconds(en));
      await page.getByTestId('transcript-source').waitFor({ timeout: 20000 });
      ok((await page.getByTestId('transcript-input').inputValue()).startsWith('The stream has crossed'), `${name}: English transcript filled`);
      await submitAndCheckResult(page, name, { level: 'High', hazard: 'Stream Overflow Risk', transcriptLabel: 'speech service', analysisLabel: 'Rule-based engine', reportsLabel: '1 real · 3 demo' });
    });
    // D. Silence -> STT finds no speech -> honest failure message, nothing invented
    await session(STT, 'en', silence, 'D-stt-silence', async (page, name) => {
      await record(page, STT, 3);
      await page.getByText('Could not transcribe the recording').waitFor({ timeout: 20000 });
      ok(true, `${name}: silent recording -> "Could not transcribe" shown`);
      ok((await page.getByTestId('transcript-input').inputValue()) === '', `${name}: no transcript invented`);
    });
  }
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} checks passed`);
})();
