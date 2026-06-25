import './style.css'

// API base comes from the build/deploy env (VITE_API_BASE_URL); falls back to a
// local backend for dev. Trailing slash trimmed so we can concatenate paths.
const BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8088').replace(/\/+$/, '')

const $ = (sel) => document.querySelector(sel)
const PLAYER_KEY = 'coinkeep.player'

let pollTimer = null

// --- helpers ---------------------------------------------------------------

// uuid generates an idempotency key. Uses crypto.randomUUID where available
// (secure contexts) and falls back to a random hex string otherwise.
function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  const b = new Uint8Array(16)
  ;(globalThis.crypto ?? { getRandomValues: (a) => a.map(() => (Math.random() * 256) | 0) }).getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

function playerId() {
  return $('#playerId').value.trim()
}

async function api(method, path, { body, key } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (key) headers['Idempotency-Key'] = key
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  let data = null
  try { data = await res.json() } catch { /* empty/non-json body */ }
  return { status: res.status, ok: res.ok, data, replay: res.headers.get('Idempotent-Replay') === 'true' }
}

function badgeClass(status) {
  if (status >= 200 && status < 300) return 'ok'
  if (status === 409 || status === 422) return 'warn'
  return 'err'
}

function log(method, path, result) {
  const entry = document.createElement('div')
  entry.className = 'log-entry'
  const time = new Date().toLocaleTimeString()
  const msg = result.ok ? JSON.stringify(result.data) : `${result.data?.error ?? 'error'}: ${result.data?.message ?? ''}`
  entry.innerHTML = `
    <span class="time">${time}</span>
    <span class="badge ${badgeClass(result.status)}">${result.status}</span>
    ${result.replay ? '<span class="badge replay">replay</span>' : ''}
    <span class="desc">${method} ${path} — ${escapeHtml(msg)}</span>`
  $('#log').prepend(entry)
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}

function renderChips(el, items, empty) {
  el.innerHTML = ''
  if (!items || items.length === 0) {
    el.innerHTML = `<span class="muted">${empty}</span>`
    return
  }
  for (const it of items) {
    const chip = document.createElement('span')
    chip.className = 'chip'
    chip.textContent = it
    el.appendChild(chip)
  }
}

// --- wallet (live) ---------------------------------------------------------

async function refreshWallet({ silent = false } = {}) {
  const p = playerId()
  if (!p) return
  try {
    const res = await api('GET', `/v1/wallets/${encodeURIComponent(p)}`)
    if (!res.ok) {
      if (!silent) log('GET', `/v1/wallets/${p}`, res)
      return
    }
    $('#balance').textContent = res.data.balance.toLocaleString()
    renderChips($('#inventory'), res.data.inventory, 'empty')
    renderChips($('#claimedRewards'), res.data.claimedRewards, 'none')
    $('#lastUpdated').textContent = `updated ${new Date().toLocaleTimeString()}`
  } catch (err) {
    $('#lastUpdated').textContent = `unreachable: ${err.message}`
  }
}

function startPolling() {
  stopPolling()
  if ($('#autoRefresh').checked) {
    pollTimer = setInterval(() => {
      if (!document.hidden) refreshWallet({ silent: true })
    }, 1500)
  }
}
function stopPolling() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
}

// After a mutation: regenerate the form's key unless "reuse key" is ticked. This
// is what lets you click a button twice with the same key to see exactly-once.
function rotateKey(form) {
  if (!form.querySelector('.reuse').checked) {
    form.querySelector('.key').value = uuid()
  }
}

// --- wiring ----------------------------------------------------------------

function loadPlayer() {
  const p = playerId()
  if (!p) return
  localStorage.setItem(PLAYER_KEY, p)
  refreshWallet()
  startPolling()
}

$('#loadBtn').addEventListener('click', loadPlayer)
$('#playerId').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadPlayer() })
$('#autoRefresh').addEventListener('change', startPolling)
$('#clearLog').addEventListener('click', () => { $('#log').innerHTML = '' })

document.querySelectorAll('.regen').forEach((btn) => {
  btn.addEventListener('click', () => { $(`#${btn.dataset.form} .key`).value = uuid() })
})

$('#creditForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const p = playerId()
  if (!p) return alert('Load a player first')
  const f = e.target
  const res = await api('POST', `/v1/wallets/${encodeURIComponent(p)}/credit`, {
    body: { amount: Number(f.amount.value), reason: f.reason.value },
    key: f.key.value,
  })
  log('POST', `/v1/wallets/${p}/credit`, res)
  rotateKey(f)
  refreshWallet()
})

$('#purchaseForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const p = playerId()
  if (!p) return alert('Load a player first')
  const f = e.target
  const res = await api('POST', `/v1/wallets/${encodeURIComponent(p)}/purchase`, {
    body: { itemId: f.itemId.value, price: Number(f.price.value) },
    key: f.key.value,
  })
  log('POST', `/v1/wallets/${p}/purchase`, res)
  rotateKey(f)
  refreshWallet()
})

$('#claimForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const p = playerId()
  if (!p) return alert('Load a player first')
  const f = e.target
  const res = await api('POST', `/v1/rewards/${encodeURIComponent(f.rewardId.value)}/claim`, {
    body: { playerId: p },
  })
  log('POST', `/v1/rewards/${f.rewardId.value}/claim`, res)
  refreshWallet()
})

// --- init ------------------------------------------------------------------

$('#apiBadge').textContent = `API: ${BASE}`
$('#creditForm').querySelector('.key').value = uuid()
$('#purchaseForm').querySelector('.key').value = uuid()

const saved = localStorage.getItem(PLAYER_KEY)
if (saved) {
  $('#playerId').value = saved
  loadPlayer()
}
