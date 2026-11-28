// Receipts T4: the one real run with an OpenRouter key, on the local stack (Development, Provider OpenRouter). The key is
// only in the app container's environment (passed from the shell, never written anywhere); this script never sees it.
//   node realrun.mjs <photo dir> <out dir> [web|bot|api] [names...]
// For each photo (<name>.jpg): the web form (New bill › From a receipt), the web text (Paste text › From a receipt),
// both in headless Chrome with the real upload (the page shrinks it), and the bot through POST dev/telegram/update.
// Writes <out dir>/results.json: per receipt and path, the model, the time, the warnings, the lines and the total.
// `api` posts each photo once as it is to POST Bills/receipt (used for the other-model try).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE, DEFAULT_ADMIN_TELEGRAM_ID, URL0, call, defaultAdminId, mint, raw, sleep, waitForApp } from '../../../../web-ui/e2e/lib/api.mjs'
import { launch } from '../../../../web-ui/e2e/lib/cdp.mjs'

const [DIR, OUT, MODE = 'all', ...ONLY] = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })
const names = readdirSync(DIR).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)).filter((n) => !ONLY.length || ONLY.includes(n)).sort()
const resultsFile = join(OUT, 'results.json')
let results = {}
try {
  results = JSON.parse(readFileSync(resultsFile))
} catch {
  /* first run */
}
const save = () => writeFileSync(resultsFile, JSON.stringify(results, null, 2))
const summary = (d) => ({
  model: d.model,
  description: d.description,
  date: d.date,
  currency: d.currencyCode,
  totalWithTips: d.totalWithTips,
  lines: d.lines.map((l) => `${l.description} = ${l.subtotal}`),
  linesSum: Math.round(d.lines.reduce((s, l) => s + l.subtotal, 0) * 100) / 100,
  warnings: d.warnings.map((w) => w.message),
})
const record = (name, path, data) => {
  results[name] ??= {}
  results[name][path] = data
  save()
  console.log(`${name} ${path}:`, JSON.stringify(data, null, 1))
}

await waitForApp()
const adminId = defaultAdminId()
const admin = mint(adminId, 'Admin', true)
const config = await call(null, 'GET', '/auth/config')
console.log('auth/config', JSON.stringify(config))

if (MODE === 'api') {
  for (const n of names) {
    const form = new FormData()
    form.append('image', new Blob([readFileSync(join(DIR, `${n}.jpg`))], { type: 'image/jpeg' }), `${n}.jpg`)
    const t0 = Date.now()
    const r = await fetch(`${BASE}/Bills/receipt`, { method: 'POST', headers: { Authorization: `Bearer ${admin}` }, body: form })
    const body = await r.json()
    record(n, `api ${config.receiptModel}`, { status: r.status, ms: Date.now() - t0, ...(r.status === 200 ? summary(body) : body) })
  }
  process.exit(0)
}

if (MODE === 'all' || MODE === 'web') {
  const pw = await raw(admin, 'PUT', '/auth/password', { login: 'anna_rr', newPassword: 'anna-pass-123' })
  if (pw.status >= 300) throw new Error(`password ${pw.status}`)
  const b = await launch(9381)
  const value = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.value ?? null`)
  /** Records each receipt answer (and its time) the page gets, in window.__reads. */
  const spy = () =>
    b.eval(`(() => { if (window.__spy) return; window.__spy = true; window.__reads = []; const orig = window.fetch;
      window.fetch = async (u, init) => { const f = init && init.body instanceof FormData ? init.body.get('image') : null; const t0 = performance.now();
        const r = await orig(u, init); if (f) { const c = r.clone(); window.__reads.push({ sent: f.size, status: r.status, ms: Math.round(performance.now() - t0), body: await c.json().catch(() => null) }) } return r } })()`)
  const pick = (name) => {
    const b64 = readFileSync(join(DIR, `${name}.jpg`)).toString('base64')
    return b.eval(`(() => { const bytes = Uint8Array.from(atob(${JSON.stringify(b64)}), (c) => c.charCodeAt(0));
      const f = new File([bytes], ${JSON.stringify(name + '.jpg')}, { type: 'image/jpeg' }); const dt = new DataTransfer(); dt.items.add(f);
      const input = document.querySelector('main input[type=file]'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); return f.size })()`)
  }
  const shots = async (name) => {
    for (const theme of ['light', 'dark']) {
      await b.theme(theme === 'dark')
      await sleep(400)
      await b.shot(join(OUT, `${name}-1280-${theme}.png`))
    }
    await b.theme(false)
  }
  try {
    await b.viewport(1280, 900)
    await b.goto(`${URL0}/login`)
    await b.waitFor('document.querySelector("input[autocomplete=username]")')
    await b.fill('input[autocomplete=username]', 'anna_rr')
    await b.fill('input[autocomplete=current-password]', 'anna-pass-123')
    await b.click('button.btn-primary')
    await b.waitFor('location.pathname !== "/login"')
    for (const n of names) {
      // The form.
      await b.goto(`${URL0}/bills/new`)
      await b.waitText('People on this bill')
      if (await b.eval('[...document.querySelectorAll("main button")].some(x => x.innerText.includes("Clear form"))')) await b.click('main button', 'Clear form')
      await b.click('main a', 'From a receipt')
      await b.waitFor('location.pathname === "/bills/new/receipt"')
      await spy()
      await pick(n)
      await b.waitFor('location.pathname === "/bills/new" || document.querySelector("main [role=alert]")', 200000)
      await sleep(500)
      const formRead = (await b.eval('window.__reads')).at(-1)
      record(n, 'web form', { status: formRead?.status, ms: formRead?.ms, sentBytes: formRead?.sent, ...(formRead?.status === 200 ? summary(formRead.body) : { error: formRead?.body }), shownDescription: await value('main textarea') })
      await shots(`${n}-form`)
      // The text.
      await b.goto(`${URL0}/bills/new/paste`)
      await b.waitText('Bill text')
      await b.fill('main textarea', '')
      await b.click('main a', 'From a receipt')
      await b.waitFor('location.pathname === "/bills/new/paste/receipt"')
      await spy()
      await pick(n)
      await b.waitFor('location.search.includes("preview=1") || document.querySelector("main [role=alert]")', 200000)
      await sleep(1500)
      const textRead = (await b.eval('window.__reads')).at(-1)
      const preview = await b.eval('document.querySelector("main").innerText.includes("Looks good")')
      record(n, 'web text', { status: textRead?.status, ms: textRead?.ms, ...(textRead?.status === 200 ? summary(textRead.body) : { error: textRead?.body }), previewValid: preview })
      await shots(`${n}-text`)
    }
  } finally {
    await b.close()
  }
}

if (MODE === 'all' || MODE === 'bot') {
  const tg = Number(DEFAULT_ADMIN_TELEGRAM_ID)
  const from = { id: tg, is_bot: false, first_name: 'Anna', username: 'telegram_username' }
  let id = 500
  const update = async (message, file) => {
    const form = new FormData()
    form.append('update', JSON.stringify({ update_id: id, message: { message_id: id++, date: Math.floor(Date.now() / 1000), from, chat: { id: tg, type: 'private', first_name: 'Anna' }, ...message } }))
    if (file) form.append('file', new Blob([file], { type: 'image/jpeg' }), 'photo.jpg')
    const r = await fetch(`${BASE}/dev/telegram/update`, { method: 'POST', headers: { Authorization: `Bearer ${admin}` }, body: form })
    if (r.status !== 200) throw new Error(`dev/telegram/update ${r.status} ${await r.text()}`)
    return r.json()
  }
  await update({ text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] })
  for (const n of names) {
    const bytes = readFileSync(join(DIR, `${n}.jpg`))
    // A Telegram photo: the largest size is what the handler downloads; the caption is empty (the fake's hint isn't used).
    const photo = [{ file_id: `${n}-big`, file_unique_id: n, width: 1280, height: 1707, file_size: bytes.length }]
    const t0 = Date.now()
    const res = await update({ photo }, bytes)
    const reply = res.replies[0]
    const draftId = reply?.inlineKeyboard?.[0]?.[0]?.url?.split('receipt=')[1]
    const draft = draftId ? await call(admin, 'GET', `/Bills/receipt/${draftId}`) : null
    record(n, 'bot', { ms: Date.now() - t0, replies: res.replies.length, button: !!draftId, ...(draft ? summary(draft) : {}), reply: reply?.text })
  }
}
