const $ = (id) => document.getElementById(id)
const format = (value) => (value === null || value === undefined ? '—' : String(value))
const short = (value, head = 10, tail = 8) =>
  value && value.length > head + tail ? `${value.slice(0, head)}…${value.slice(-tail)}` : format(value)
const time = (iso) => {
  try { return new Date(iso).toLocaleString() } catch { return format(iso) }
}

let overview = null
let copiedTimer = null

async function getJson(path) {
  const response = await fetch(path, { cache: 'no-store' })
  if (!response.ok) throw new Error(`${path} returned ${response.status}`)
  return response.json()
}

async function load() {
  try {
    overview = await getJson('/api/overview')
  } catch (error) {
    showBanner(`Cannot reach the local node app: ${error.message}`, true)
    return
  }
  const stats = overview.stats
  $('status-pill').className = `pill ${overview.running ? 'pill-live' : 'pill-off'}`
  $('status-pill').textContent = overview.running ? 'node running' : 'node stopped'
  $('height').textContent = format(stats.height)
  $('validators').textContent = `${stats.validators}`
  $('quorum').textContent = `${stats.quorum}`
  $('events').textContent = format(stats.anchoredEvents)
  $('role').textContent = overview.role
  $('validator-id').textContent = overview.validatorId ?? 'observer'
  $('mempool').textContent = format(stats.pendingEvents)
  $('uptime').textContent = `${Math.floor(overview.uptimeSeconds / 60)}m`
  $('rpc').textContent = overview.rpcUrl
  $('admin').textContent = overview.adminUrl
  $('chain-id').textContent = overview.chainId
  $('genesis').textContent = overview.genesisHash
  $('profile-tag').textContent = overview.profile
  $('node-name').textContent = overview.nodeName
  $('data-dir').textContent = overview.dataDir
  $('key-info').textContent = overview.config.validatorKey ?? 'observer — no signing key'
  $('peers').textContent = overview.peers.length ? overview.peers.join(', ') : 'none (local node)'
  $('no-funds').textContent = overview.noFunds
  $('config-path').textContent = overview.configPath
  if (overview.lastError) showBanner(overview.lastError, true)
  else hideBanner()
  $('start').disabled = overview.running
  $('stop').disabled = !overview.running

  await Promise.all([loadBlocks(), loadEvents(), loadValidators(), loadNodes(), loadCheckpoints()])
}

async function loadBlocks() {
  const body = $('blocks')
  try {
    const data = await getJson('/api/blocks?limit=12')
    if (!data.items.length) { body.innerHTML = '<tr><td colspan="6" class="empty">No blocks yet.</td></tr>'; return }
    body.innerHTML = data.items.map((block) => `
      <tr>
        <td class="mono">#${block.height}</td>
        <td><code>${short(block.hash, 12, 10)}</code></td>
        <td class="mono">${block.txCount ?? block.eventCount}</td>
        <td class="mono">${block.signatures?.length ?? 0}</td>
        <td><code>${short(block.proposer, 8, 6)}</code></td>
        <td>${time(block.createdAt)}</td>
      </tr>`).join('')
  } catch { body.innerHTML = '<tr><td colspan="6" class="empty">Blocks unavailable.</td></tr>' }
}

async function loadEvents() {
  const body = $('event-list')
  try {
    const data = await getJson('/api/events?limit=12')
    if (!data.items.length) { body.innerHTML = '<div class="empty">No notary events yet. The node is producing heartbeat blocks.</div>'; return }
    body.innerHTML = data.items.map((event) => `
      <div class="item">
        <strong>${format(event.eventType)}</strong>
        <div class="meta">${format(event.entityType)} · ${short(event.entityId, 10, 8)} · block ${event.blockHeight}</div>
        <div class="hash">${short(event.payloadHash, 16, 12)}</div>
      </div>`).join('')
  } catch { body.innerHTML = '<div class="empty">Events unavailable.</div>' }
}

async function loadValidators() {
  const body = $('validator-list')
  try {
    const data = await getJson('/api/validators')
    if (!data.items.length) { body.innerHTML = '<div class="empty">No active validators.</div>'; return }
    body.innerHTML = data.items.map((validator) => `
      <div class="item">
        <strong>${validator.name}</strong>
        <div class="meta">${validator.id} · ${validator.nodeId}</div>
        <div class="hash">${short(validator.publicKey, 18, 12)}</div>
      </div>`).join('')
  } catch { body.innerHTML = '<div class="empty">Validators unavailable.</div>' }
}

async function loadNodes() {
  const body = $('node-list')
  try {
    const data = await getJson('/api/nodes')
    body.innerHTML = data.items.map((node) => `
      <div class="item">
        <strong>L${node.level} · ${node.name}</strong>
        <div class="meta">${node.operator} · ${node.status}</div>
      </div>`).join('')
  } catch { body.innerHTML = '<div class="empty">Registry unavailable.</div>' }
}

async function loadCheckpoints() {
  const body = $('checkpoints')
  try {
    const data = await getJson('/api/checkpoints')
    if (!data.items.length) { body.innerHTML = '<div class="empty">No checkpoint yet (first at block 10).</div>'; return }
    body.innerHTML = data.items.slice(-6).reverse().map((checkpoint) => `
      <div class="checkpoint">
        <b>#${checkpoint.height}</b>
        <small>${short(checkpoint.blockHash, 10, 8)}</small><br>
        <small>${checkpoint.signatures} sig · ${checkpoint.txCount} tx</small>
      </div>`).join('')
  } catch { body.innerHTML = '<div class="empty">Checkpoints unavailable.</div>' }
}

function showBanner(message, error = true) {
  const banner = $('banner')
  banner.hidden = false
  banner.className = `banner${error ? '' : ' ok'}`
  banner.textContent = message
}
function hideBanner() { $('banner').hidden = true }

async function control(action) {
  try {
    const response = await fetch(`/api/${action}`, { method: 'POST' })
    const result = await response.json()
    if (!response.ok || !result.ok) {
      showBanner(result.error ?? `${action} failed`, true)
      return
    }
    showBanner(action === 'stop' ? 'Node stopped locally. Chain state is preserved on disk.' : 'Node started. Producing blocks every few seconds.', false)
    await load()
  } catch (error) {
    showBanner(error.message, true)
  }
}

$('start').addEventListener('click', () => void control('start'))
$('stop').addEventListener('click', () => void control('stop'))
$('restart').addEventListener('click', () => void control('restart'))
$('refresh').addEventListener('click', () => void load())

$('join').addEventListener('click', async () => {
  const raw = $('join-package').value.trim()
  if (!raw) { showBanner('Paste a network package JSON first.', true); return }
  try {
    const pkg = JSON.parse(raw)
    const body = {
      name: overview?.nodeName,
      genesis: pkg.genesis,
      peers: pkg.peers ?? [],
      validatorKey: pkg.validatorKey ?? null,
      p2pToken: pkg.p2pToken,
      rpcKey: pkg.rpcKey,
    }
    const response = await fetch('/api/network/join', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error ?? 'join failed')
    $('join-result').textContent = `Joined ${result.chainId} as ${result.role}; peers=${result.peers}.`
    showBanner('Joined network and restarted the local node.', false)
    $('join-package').value = ''
    await load()
  } catch (error) {
    $('join-result').textContent = error.message
    showBanner(error.message, true)
  }
})

$('export-package').addEventListener('click', async () => {
  try {
    const pkg = await getJson('/api/network/package')
    await navigator.clipboard.writeText(JSON.stringify(pkg, null, 2))
    showBanner('Network package copied. Share only with operators you trust; it contains no private keys.', false)
  } catch (error) {
    showBanner(error.message, true)
  }
})

document.querySelectorAll('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    const target = $(button.dataset.copy)
    if (!target) return
    try {
      await navigator.clipboard.writeText(target.textContent)
      button.textContent = 'copied'
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => { button.textContent = 'copy' }, 1500)
    } catch { showBanner('Clipboard unavailable', true) }
  })
})

void load()
setInterval(() => void load(), 3500)
