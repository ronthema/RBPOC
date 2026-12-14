import { ref, computed } from 'vue'

const state = ref({
  loading: true,
  accounts: [],
  activeAccount: null,
  dcs: [],
  skus: [],
  caseStudies: [],
  pilot: null,
  pilotMilestones: [],
  pilotSignoffs: [],
  orders: [],
  deliveries: [],
  supplierPickups: [],
  quarterlyImpact: [],
})

const persona = ref('rep') // 'rep' | 'buyer' | 'supplier'
const activeStage = ref('plan') // 'plan' | 'pilot' | 'manage' | 'impact'
const toast = ref(null)
let toastTimer = null

// Shared Stage 1 plan parameters & calibrated estimate so Stage 4 stays synced
const stage1Plan = ref({
  additional_locations: 0,
  additional_lines: 0,
  rollout_cadence: 'standard',
  custom_months_per_dc: 2,
  dcs: 1,
  linesPerDc: 1,
  totalLines: 1,
  perDcSavings: 94200,
  perDcBoxes: 750000,
  perDcCo2: 42.5,
  perDcWater: 185000,
  total5Year: 447450,
  savingsPct: 36,
})

function showToast(message, type = 'success') {
  toast.value = { message, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3200)
}

async function fetchBootstrap(accountId) {
  state.value.loading = true
  try {
    const qs = accountId ? `?accountId=${encodeURIComponent(accountId)}` : ''
    const res = await fetch(`/api/bootstrap${qs}`)
    const data = await res.json()
    state.value = {
      loading: false,
      ...data,
    }
  } catch (err) {
    console.error(err)
    state.value.loading = false
    showToast('Failed to load workspace data', 'error')
  }
}

async function updateAccount(accountId, patch) {
  const res = await fetch(`/api/accounts/${accountId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  const updated = await res.json()
  state.value.activeAccount = updated
  const idx = state.value.accounts.findIndex((a) => a.id === updated.id)
  if (idx !== -1) state.value.accounts[idx] = updated
  return updated
}

async function updatePilot(id, patch) {
  const res = await fetch(`/api/pilots/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  const updated = await res.json()
  state.value.pilot = updated
  showToast('Pilot details saved to SQLite')
  return updated
}

async function updateMilestone(id, patch) {
  const res = await fetch(`/api/pilots/milestones/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  const updated = await res.json()
  const idx = state.value.pilotMilestones.findIndex((m) => m.id === id)
  if (idx !== -1) state.value.pilotMilestones[idx] = updated
  showToast(`Milestone "${updated.title}" updated`)
  return updated
}

async function toggleSignoff(id, approved) {
  const res = await fetch(`/api/pilots/signoffs/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approved }),
  })
  const updated = await res.json()
  const idx = state.value.pilotSignoffs.findIndex((s) => s.id === id)
  if (idx !== -1) state.value.pilotSignoffs[idx] = updated
  showToast(
    approved
      ? `${updated.department} sign-off recorded`
      : `${updated.department} sign-off reopened`
  )
  return updated
}

async function updateSignoffNotes(id, notes) {
  const res = await fetch(`/api/pilots/signoffs/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes }),
  })
  const updated = await res.json()
  const idx = state.value.pilotSignoffs.findIndex((s) => s.id === id)
  if (idx !== -1) state.value.pilotSignoffs[idx] = updated
  showToast(`${updated.department} notes saved`)
  return updated
}

async function createOrder(payload) {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await res.json()
  state.value.orders.unshift(data.order)
  state.value.deliveries.push(data.delivery)
  const skuIdx = state.value.skus.findIndex((s) => s.sku_code === data.sku.sku_code)
  if (skuIdx !== -1) state.value.skus[skuIdx] = data.sku
  showToast(`Order ${data.order.po_number} placed (${data.order.qty.toLocaleString()} units)`)
  return data
}

async function createDelivery(payload) {
  const res = await fetch('/api/deliveries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const created = await res.json()
  state.value.deliveries.push(created)
  showToast(`${created.type} scheduled (${created.trailer_id})`)
  return created
}

async function createSupplierPickup(payload) {
  const res = await fetch('/api/supplier-pickups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const created = await res.json()
  state.value.supplierPickups.unshift(created)
  showToast(`Drop-trailer pickup requested (${created.trailer_id})`)
  return created
}

async function resetDemo() {
  await fetch('/api/reset', { method: 'POST' })
  await fetchBootstrap(state.value.activeAccount?.id)
  showToast('Demo SQLite database reset to factory seed')
}

function setPersona(nextPersona) {
  persona.value = nextPersona
  if (nextPersona === 'supplier') {
    activeStage.value = 'manage'
  }
}

export function useWorkspace() {
  const assignedDc = computed(() => {
    if (!state.value.activeAccount) return null
    return state.value.dcs.find((d) => d.id === state.value.activeAccount.assigned_dc_id) || state.value.dcs[0]
  })

  return {
    state,
    persona,
    activeStage,
    toast,
    assignedDc,
    stage1Plan,
    showToast,
    fetchBootstrap,
    updateAccount,
    updatePilot,
    updateMilestone,
    toggleSignoff,
    updateSignoffNotes,
    createOrder,
    createDelivery,
    createSupplierPickup,
    resetDemo,
    setPersona,
  }
}
