<script setup>
import { ref, computed, watch } from 'vue'
import { useWorkspace } from '../composables/useWorkspace'
import {
  Sliders,
  MapPin,
  CheckCircle2,
  ArrowRight,
  Leaf,
  Droplets,
  Trees,
  PackageCheck,
  Sparkles,
  Save,
  ChevronDown,
  ChevronUp,
  Box,
} from 'lucide-vue-next'

const { state, persona, activeStage, assignedDc, stage1Plan, updateAccount, showToast } = useWorkspace()

const form = ref({
  target_l: 19,
  target_w: 15,
  target_h: 10,
  target_ect: 32,
  wall_type: 'Single Wall',
  annual_volume: 750000,
  line_type: 'High-Speed Automated',
  postal_code: 'L5T 1R4',
  assigned_dc_id: 'dc-mississauga',
  tolerance_in: 2,
  additional_locations: 0,
  additional_lines: 0,
  rollout_cadence: 'standard', // 'aggressive' (1mo) | 'standard' (3mo) | 'conservative' (6mo) | 'custom'
  custom_months_per_dc: 2,
})

// Progressive discovery state (not a rigid wizard — user can open any block freely)
const activeBlock = ref(1) // 1 | 2 | 3 | 4
const confirmedBlocks = ref({ 1: true, 2: false, 3: false, 4: false })

// Right-column expandable proof & supply panels
const rightPanels = ref({ skus: true, cases: true })
const expandedCaseId = ref(null)
const selectedIndustry = ref('All')
const saving = ref(false)

watch(
  () => state.value.activeAccount,
  (acc) => {
    if (!acc) return
    form.value = {
      target_l: acc.target_l,
      target_w: acc.target_w,
      target_h: acc.target_h,
      target_ect: acc.target_ect,
      wall_type: acc.wall_type,
      annual_volume: acc.annual_volume,
      line_type: acc.line_type,
      postal_code: acc.postal_code,
      assigned_dc_id: acc.assigned_dc_id,
      tolerance_in: acc.tolerance_in,
      additional_locations: 0,
      additional_lines: 0,
      rollout_cadence: 'standard',
      custom_months_per_dc: 2,
    }
    selectedIndustry.value = 'All'
    activeBlock.value = 1
    confirmedBlocks.value = { 1: true, 2: false, 3: false, 4: false }
    expandedCaseId.value = null
  },
  { immediate: true }
)

function openBlock(num) {
  activeBlock.value = activeBlock.value === num ? 0 : num
}

function confirmAndNext(num) {
  confirmedBlocks.value[num] = true
  if (num < 4) activeBlock.value = num + 1
  else activeBlock.value = 0
}

function matchNearestDc() {
  const code = (form.value.postal_code || '').trim().toUpperCase()
  if (!code || state.value.dcs.length === 0) return
  const prefix3 = code.slice(0, 3)
  const exactPrefix = state.value.dcs.find((d) => d.postal_prefix.toUpperCase() === prefix3)
  if (exactPrefix) {
    form.value.assigned_dc_id = exactPrefix.id
    showToast(`Matched nearest hub: ${exactPrefix.name} (${exactPrefix.code})`)
    return
  }
  const prefix1 = code.slice(0, 1)
  const regionMatch = state.value.dcs.find((d) => d.postal_prefix.toUpperCase().startsWith(prefix1))
  if (regionMatch) {
    form.value.assigned_dc_id = regionMatch.id
    showToast(`Matched regional hub: ${regionMatch.name} (${regionMatch.code})`)
  }
}

const currentDc = computed(() => {
  return state.value.dcs.find((d) => d.id === form.value.assigned_dc_id) || assignedDc.value
})

const shippingLane = computed(() => {
  const dc = currentDc.value
  const code = (form.value.postal_code || '').trim().toUpperCase()
  if (!dc) {
    return { tier: 'Local Lane', palletRate: 145, freightPerBox: 0.021, deltaPerBox: 0, label: 'Local' }
  }
  const dcPrefix = (dc.postal_prefix || '').toUpperCase()
  const isCanadianPostal = /^[A-Z]/.test(code)
  const sameCountry = (isCanadianPostal && dc.country === 'CA') || (!isCanadianPostal && dc.country === 'US')

  let multiplier = 1.65
  let tier = 'Long-Haul Lane'
  if (code.startsWith(dcPrefix)) {
    multiplier = 1.0
    tier = 'Local Lane'
  } else if (sameCountry && code.slice(0, 1) === dcPrefix.slice(0, 1)) {
    multiplier = 1.15
    tier = 'Regional Lane'
  } else if (sameCountry) {
    multiplier = 1.35
    tier = 'Inter-Regional Lane'
  }

  const palletRate = Math.round(dc.base_freight_per_pallet * multiplier)
  // ~7,000 flat RSCs per pallet-equivalent / ~18k boxes per 53' trailer -> $145 baseline = $0.021/box
  const freightPerBox = Number(((palletRate / 145) * 0.021).toFixed(3))
  const deltaPerBox = freightPerBox - 0.021
  return {
    tier,
    palletRate,
    freightPerBox,
    deltaPerBox,
    code: dc.code,
    dest: code || 'Facility',
  }
})

const matchedSkus = computed(() => {
  const tol = Number(form.value.tolerance_in)
  const L = Number(form.value.target_l)
  const W = Number(form.value.target_w)
  const H = Number(form.value.target_h)
  const minEct = Number(form.value.target_ect)

  return state.value.skus.filter((sku) => {
    if (sku.category === 'Gaylord Bulk Bin') return false
    const dL = Math.abs(sku.length_in - L)
    const dW = Math.abs(sku.width_in - W)
    const dH = Math.abs(sku.height_in - H)
    const dimOk = dL <= tol && dW <= tol && dH <= tol
    const ectOk = sku.ect >= minEct
    const lineOk =
      form.value.line_type === 'Semi-Automatic / Manual' ||
      sku.line_fit === 'All Lines' ||
      sku.line_fit === 'High-Speed Automated'
    return dimOk && ectOk && lineOk
  })
})

const totalMatchedUnitsInStock = computed(() =>
  matchedSkus.value.reduce((sum, s) => sum + (s.stock_qty || 0), 0)
)

const catalogMatchCount = computed(() => {
  const tol = Number(form.value.tolerance_in)
  const base = matchedSkus.value.length
  if (tol === 0) return Math.max(18, base * 12)
  if (tol === 1) return Math.max(145, base * 19)
  return Math.max(380, base * 24)
})

const availabilityConfidence = computed(() => {
  const tol = Number(form.value.tolerance_in)
  if (tol === 0) return 78.4
  if (tol === 1) return 94.1
  return 99.2
})

const economics = computed(() => {
  const vol = Math.max(10000, Number(form.value.annual_volume) || 0)
  const tol = Number(form.value.tolerance_in)
  const isDouble = form.value.wall_type === 'Double Wall' || Number(form.value.target_ect) >= 44

  // Calibrated to NorthStar PACK EXPO benchmark:
  // 750k boxes @ ±2" on Local Lane (YYZ-1 -> L5T 1R4) = $94,200/yr landed (36% below new corrugated)
  // Widening tolerance (0" -> ±1" -> ±2") strictly increases savings & supply pool.
  // Shipping lane freight delta adjusts net landed unit cost & savings.
  const newUnitBase = isDouble ? 0.44 : 0.35
  const tolDiscount = tol === 0 ? 0.31 : tol === 1 ? 0.34 : 0.36
  const baseUsedUnit = newUnitBase * (1 - tolDiscount)
  const usedUnit = Number(Math.max(0.12, baseUsedUnit + shippingLane.value.deltaPerBox).toFixed(3))
  const baseBenchmarkPerBox = 94200 / 750000 // $0.1256/box at 36% lift on local lane
  const wallMultiplier = isDouble ? 1.22 : 1.0
  const savingsPerBox = Math.max(
    0.04,
    baseBenchmarkPerBox * (tolDiscount / 0.36) * wallMultiplier - shippingLane.value.deltaPerBox
  )

  const extraLocs = Math.max(0, Number(form.value.additional_locations) || 0)
  const extraLines = Math.max(0, Number(form.value.additional_lines) || 0)
  const dcs = 1 + extraLocs
  const linesPerDc = 1 + extraLines
  const totalLines = dcs * linesPerDc

  const perDcSavings = Math.round(vol * savingsPerBox)
  const annualSavings = perDcSavings * totalLines
  const savingsPct = Math.round(tolDiscount * 100)
  const newAnnualSpend = Math.round(vol * newUnitBase) * totalLines
  const reboxAnnualSpend = Math.max(0, newAnnualSpend - annualSavings)

  const perDcCo2 = Number(((vol / 750000) * 42.5).toFixed(1))
  const perDcWater = Math.round((vol / 750000) * 185000)
  const perDcTrees = Math.round((vol / 750000) * 725)

  const co2Tons = Number((perDcCo2 * totalLines).toFixed(1))
  const waterGal = perDcWater * totalLines
  const treesPreserved = perDcTrees * totalLines

  return {
    dcs,
    extraLocs,
    extraLines,
    linesPerDc,
    totalLines,
    perDcSavings,
    perDcMonthly: Math.round(perDcSavings / 12),
    perDcCo2,
    perDcWater,
    perDcTrees,
    newUnitBase: newUnitBase.toFixed(2),
    usedUnit: usedUnit.toFixed(2),
    savingsPct,
    annualSavings,
    newAnnualSpend,
    reboxAnnualSpend,
    co2Tons,
    waterGal,
    treesPreserved,
  }
})

// 5-Year (60-Month) Savings Estimator:
// Month 1-3: POC (implementing Location #1, Line #1 -> 0 active).
// Month 4: POC Location #1 (1 line) goes live.
// Month 5+: POC Location #1 scales to linesPerDc if additional_lines > 0.
// Subsequent locations launch every `monthsPerDc` months after Month 4, each running `linesPerDc`.
const monthsPerDc = computed(() => {
  if (form.value.rollout_cadence === 'aggressive') return 1
  if (form.value.rollout_cadence === 'standard') return 3
  if (form.value.rollout_cadence === 'conservative') return 6
  return Math.max(1, Math.min(12, Number(form.value.custom_months_per_dc) || 2))
})

const hoveredMonth = ref(null)
const savingsTimeline = computed(() => {
  const totalDcs = economics.value.dcs
  const linesPerDc = economics.value.linesPerDc
  const stepMonths = monthsPerDc.value
  const perLineMonthly = economics.value.perDcSavings / 12
  const months = []
  let cumulative = 0

  for (let m = 1; m <= 60; m++) {
    let activeDcs = 0
    let activeLines = 0
    if (m >= 4) {
      activeDcs = Math.min(totalDcs, 1 + Math.floor((m - 4) / stepMonths))
      const pocLines = m >= 5 ? linesPerDc : 1
      const otherDcs = Math.max(0, activeDcs - 1)
      activeLines = pocLines + otherDcs * linesPerDc
    }
    const monthly = Math.round(activeLines * perLineMonthly)
    cumulative += monthly
    months.push({
      month: m,
      year: Math.ceil(m / 12),
      activeDcs,
      activeLines,
      monthly,
      cumulative,
    })
  }

  const maxMonthly = Math.max(1, ...months.map((x) => x.monthly))
  const maxCumulative = Math.max(1, cumulative)
  const fullLiveMonth = Math.min(60, 4 + Math.max(0, totalDcs - 1) * stepMonths)

  const yearlyTotals = [1, 2, 3, 4, 5].map((y) => {
    const slice = months.filter((x) => x.year === y)
    const annual = slice.reduce((s, x) => s + x.monthly, 0)
    const endCum = slice[slice.length - 1]?.cumulative || 0
    return { year: y, annual, cumulative: endCum }
  })

  return {
    months,
    maxMonthly,
    maxCumulative,
    total5Year: cumulative,
    steadyMonthly: Math.round(economics.value.totalLines * perLineMonthly),
    fullLiveMonth,
    yearlyTotals,
  }
})

watch(
  [economics, savingsTimeline, form],
  () => {
    stage1Plan.value = {
      additional_locations: form.value.additional_locations,
      additional_lines: form.value.additional_lines,
      rollout_cadence: form.value.rollout_cadence,
      custom_months_per_dc: form.value.custom_months_per_dc,
      dcs: economics.value.dcs,
      linesPerDc: economics.value.linesPerDc,
      totalLines: economics.value.totalLines,
      perDcSavings: economics.value.perDcSavings,
      perDcBoxes: Number(form.value.annual_volume) || 750000,
      perDcCo2: economics.value.perDcCo2,
      perDcWater: economics.value.perDcWater,
      total5Year: savingsTimeline.value.total5Year,
      savingsPct: economics.value.savingsPct,
    }
  },
  { immediate: true, deep: true }
)

const cumulativePolylinePoints = computed(() => {
  const { months, maxCumulative } = savingsTimeline.value
  return months
    .map((m, idx) => {
      const x = 48 + (idx / 59) * 600
      const y = 140 - (m.cumulative / maxCumulative) * 124
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
})

function formatCompactCurrency(val) {
  if (val >= 1000000) return `$${(val / 1000000).toFixed(1)}M`
  if (val >= 1000) return `$${Math.round(val / 1000)}k`
  return `$${val}`
}

const filteredCaseStudies = computed(() => {
  if (selectedIndustry.value === 'All') return state.value.caseStudies
  return state.value.caseStudies.filter((c) => c.industry === selectedIndustry.value)
})

async function saveConfiguration() {
  if (!state.value.activeAccount) return
  saving.value = true
  try {
    await updateAccount(state.value.activeAccount.id, form.value)
    showToast('Discovery configuration saved to SQLite ERP')
  } finally {
    saving.value = false
  }
}

async function advanceToPilot() {
  await saveConfiguration()
  activeStage.value = 'pilot'
}
</script>

<template>
  <div class="space-y-6">
    <!-- Calm Header -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="flex items-center gap-2">
          <span class="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            STAGE 01 · DISCOVERY &amp; SIZING
          </span>
          <span v-if="persona === 'rep'" class="rounded border border-[#EAEAEA] bg-white px-2 py-0.5 text-[11px] font-medium text-[#666666]">
            Live Call Mode · Rep: {{ state.activeAccount?.rep_name }}
          </span>
        </div>
        <h1 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0A0A]">
          Size Your Circular Packaging Potential
        </h1>
        <p class="mt-0.5 text-sm text-[#666666]">
          Walk through four quick operational inputs together to turn your initial estimate into a regional supply plan.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="saveConfiguration"
          :disabled="saving"
          class="flex items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2 text-xs font-medium text-[#0A0A0A] transition hover:border-[#CCCCCC] hover:bg-[#FAFAFA]"
        >
          <Save class="h-3.5 w-3.5" />
          <span>{{ saving ? 'Saving...' : 'Save Spec' }}</span>
        </button>
        <button
          @click="advanceToPilot"
          class="flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#222222]"
        >
          <span>Lock Spec &amp; Launch Pilot</span>
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- Main 3-Column Progressive Discovery Workspace -->
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      <!-- COL 1: Control Panel / Discovery Inputs -->
      <div class="rounded-2xl border border-[#D4D4D8] bg-[#E4E4E7]/75 p-4 space-y-3 lg:col-span-4">
        <div class="flex items-center justify-between px-1 pb-1.5 border-b border-[#D4D4D8]">
          <div class="flex items-center gap-2">
            <span class="flex h-5 w-5 items-center justify-center rounded bg-[#18181B] text-white">
              <Sliders class="h-3 w-3" />
            </span>
            <span class="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[#18181B]">
              Inputs · Discovery Parameters
            </span>
          </div>
          <span class="rounded bg-[#18181B] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-white">
            4 STEPS
          </span>
        </div>

        <!-- BLOCK 1: Facility & Volume -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white transition" :class="activeBlock === 1 ? 'ring-1 ring-[#0A0A0A]/10' : ''">
          <button
            type="button"
            @click="openBlock(1)"
            class="flex w-full items-center justify-between gap-3 p-4 text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                :class="[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-semibold',
                  confirmedBlocks[1] ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-[#FAFAFA] text-[#0A0A0A] ring-1 ring-[#EAEAEA]',
                ]"
              >
                <CheckCircle2 v-if="confirmedBlocks[1] && activeBlock !== 1" class="h-3.5 w-3.5" />
                <span v-else>1</span>
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <p class="text-xs font-semibold text-[#0A0A0A]">POC · First Facility &amp; Volume</p>
                  <span class="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[#525252] ring-1 ring-[#D1D5DB]">
                    POC
                  </span>
                </div>
                <p class="truncate font-mono-tabular text-[11px] text-[#666666]">
                  {{ form.postal_code }} ({{ currentDc?.code }}) · {{ Number(form.annual_volume).toLocaleString() }} boxes/yr
                </p>
              </div>
            </div>
            <ChevronUp v-if="activeBlock === 1" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="activeBlock === 1" class="border-t border-[#EAEAEA] px-4 pb-4 pt-3.5 space-y-3.5">
            <div>
              <label class="flex items-center gap-1.5 text-[11px] font-medium text-[#666666]">
                <MapPin class="h-3.5 w-3.5" />
                <span>Where are you shipping from? (ZIP / Postal Code)</span>
              </label>
              <div class="mt-1.5 flex gap-2">
                <input
                  v-model="form.postal_code"
                  @blur="matchNearestDc"
                  @keyup.enter="matchNearestDc"
                  placeholder="L5T 1R4"
                  class="w-28 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-xs font-medium uppercase text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
                <select
                  v-model="form.assigned_dc_id"
                  class="min-w-0 flex-1 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                >
                  <option v-for="dc in state.dcs" :key="dc.id" :value="dc.id">
                    {{ dc.code }} · {{ dc.city }}, {{ dc.region }}
                  </option>
                </select>
              </div>
              <div v-if="currentDc" class="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-1.5 font-mono-tabular text-[11px]">
                <span class="font-medium text-[#0A0A0A]">
                  Lane: {{ shippingLane.code }} → {{ shippingLane.dest }}
                </span>
                <span
                  :class="[
                    'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                    shippingLane.tier === 'Local Lane'
                      ? 'bg-emerald-50 text-emerald-700'
                      : shippingLane.tier === 'Regional Lane'
                      ? 'bg-sky-50 text-sky-700'
                      : 'bg-amber-50 text-amber-700',
                  ]"
                >
                  {{ shippingLane.tier }} · ${{ shippingLane.palletRate }}/plt (${{ shippingLane.freightPerBox.toFixed(3) }}/box)
                </span>
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-medium text-[#666666]">Annual Carton Volume</label>
              <input
                v-model.number="form.annual_volume"
                type="number"
                step="25000"
                min="25000"
                class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
              />
            </div>

            <div class="flex justify-end pt-1">
              <button
                type="button"
                @click="confirmAndNext(1)"
                class="rounded-md bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#222222]"
              >
                Next: Box Spec &amp; Line Fit →
              </button>
            </div>
          </div>
        </div>

        <!-- BLOCK 2: Box Spec & Line Fit -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white transition" :class="activeBlock === 2 ? 'ring-1 ring-[#0A0A0A]/10' : ''">
          <button
            type="button"
            @click="openBlock(2)"
            class="flex w-full items-center justify-between gap-3 p-4 text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                :class="[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-semibold',
                  confirmedBlocks[2] ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-[#FAFAFA] text-[#0A0A0A] ring-1 ring-[#EAEAEA]',
                ]"
              >
                <CheckCircle2 v-if="confirmedBlocks[2] && activeBlock !== 2" class="h-3.5 w-3.5" />
                <span v-else>2</span>
              </span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-[#0A0A0A]">Box Spec &amp; Packing Line</p>
                <p class="truncate font-mono-tabular text-[11px] text-[#666666]">
                  {{ form.target_l }}×{{ form.target_w }}×{{ form.target_h }}″ · {{ form.target_ect }} ECT · {{ form.line_type }}
                </p>
              </div>
            </div>
            <ChevronUp v-if="activeBlock === 2" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="activeBlock === 2" class="border-t border-[#EAEAEA] px-4 pb-4 pt-3.5 space-y-3.5">
            <div class="grid grid-cols-3 gap-2.5">
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Length (in)</label>
                <input
                  v-model.number="form.target_l"
                  type="number"
                  min="6"
                  max="48"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Width (in)</label>
                <input
                  v-model.number="form.target_w"
                  type="number"
                  min="6"
                  max="48"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Height (in)</label>
                <input
                  v-model.number="form.target_h"
                  type="number"
                  min="4"
                  max="40"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-medium text-[#666666]">Board Strength / ECT</label>
              <select
                v-model.number="form.target_ect"
                @change="form.wall_type = form.target_ect >= 44 ? 'Double Wall' : 'Single Wall'"
                class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
              >
                <option :value="32">32 ECT · Single Wall</option>
                <option :value="44">44 ECT · Heavy / Double Wall</option>
              </select>
            </div>

            <div>
              <label class="block text-[11px] font-medium text-[#666666]">How are boxes erected &amp; packed?</label>
              <div class="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  v-for="lt in ['High-Speed Automated', 'Semi-Automatic / Manual']"
                  :key="lt"
                  type="button"
                  @click="form.line_type = lt"
                  :class="[
                    'rounded-lg border px-3 py-2 text-left text-xs font-medium transition',
                    form.line_type === lt
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#EAEAEA] bg-[#FAFAFA] text-[#666666] hover:text-[#0A0A0A]',
                  ]"
                >
                  {{ lt }}
                </button>
              </div>
            </div>

            <div class="flex justify-end pt-1">
              <button
                type="button"
                @click="confirmAndNext(2)"
                class="rounded-md bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#222222]"
              >
                Next: Size Flexibility →
              </button>
            </div>
          </div>
        </div>

        <!-- BLOCK 3: Dimensional Tolerance -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white transition" :class="activeBlock === 3 ? 'ring-1 ring-[#0A0A0A]/10' : ''">
          <button
            type="button"
            @click="openBlock(3)"
            class="flex w-full items-center justify-between gap-3 p-4 text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                :class="[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-semibold',
                  confirmedBlocks[3] ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-[#FAFAFA] text-[#0A0A0A] ring-1 ring-[#EAEAEA]',
                ]"
              >
                <CheckCircle2 v-if="confirmedBlocks[3] && activeBlock !== 3" class="h-3.5 w-3.5" />
                <span v-else>3</span>
              </span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-[#0A0A0A]">Dimensional Flexibility (The Supply Lever)</p>
                <p class="truncate font-mono-tabular text-[11px] text-emerald-700 font-medium">
                  {{ form.tolerance_in === 0 ? 'Exact 0″' : `±${form.tolerance_in}″ L/W/H` }} · {{ catalogMatchCount }} SKUs ({{ availabilityConfidence }}% confidence)
                </p>
              </div>
            </div>
            <ChevronUp v-if="activeBlock === 3" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="activeBlock === 3" class="border-t border-[#EAEAEA] px-4 pb-4 pt-3.5 space-y-3.5">
            <p class="text-xs text-[#666666]">
              Can your pack-out line accept boxes within ±1″ or ±2″ of your target dimensions? Even ±1″ unlocks 5× more regional supply.
            </p>

            <div>
              <input
                v-model.number="form.tolerance_in"
                type="range"
                min="0"
                max="2"
                step="1"
                class="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#EAEAEA] accent-[#0A0A0A]"
              />
              <div class="mt-2 flex justify-between font-mono-tabular text-[11px] font-medium text-[#666666]">
                <button type="button" @click="form.tolerance_in = 0" :class="form.tolerance_in === 0 ? 'text-[#0A0A0A] font-semibold' : ''">
                  0″ (Exact)
                </button>
                <button type="button" @click="form.tolerance_in = 1" :class="form.tolerance_in === 1 ? 'text-[#0A0A0A] font-semibold' : ''">
                  ±1″ Flex
                </button>
                <button type="button" @click="form.tolerance_in = 2" :class="form.tolerance_in === 2 ? 'text-emerald-700 font-semibold' : ''">
                  ±2″ Optimal
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5 pt-1">
              <div class="rounded-lg bg-[#FAFAFA] p-2.5">
                <p class="text-[10px] font-medium uppercase tracking-wider text-[#666666]">Catalog Match</p>
                <p class="mt-0.5 font-mono-tabular text-sm font-semibold text-[#0A0A0A]">{{ catalogMatchCount }} SKUs</p>
              </div>
              <div class="rounded-lg bg-[#FAFAFA] p-2.5">
                <p class="text-[10px] font-medium uppercase tracking-wider text-[#666666]">Regional Confidence</p>
                <p class="mt-0.5 font-mono-tabular text-sm font-semibold text-emerald-600">{{ availabilityConfidence }}%</p>
              </div>
            </div>

            <div class="flex justify-end pt-1">
              <button
                type="button"
                @click="confirmAndNext(3)"
                class="rounded-md bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#222222]"
              >
                Next: Multi-DC Rollout →
              </button>
            </div>
          </div>
        </div>

        <!-- BLOCK 4: Multi-DC Rollout -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white transition" :class="activeBlock === 4 ? 'ring-1 ring-[#0A0A0A]/10' : ''">
          <button
            type="button"
            @click="openBlock(4)"
            class="flex w-full items-center justify-between gap-3 p-4 text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                :class="[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-semibold',
                  confirmedBlocks[4] ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-[#FAFAFA] text-[#0A0A0A] ring-1 ring-[#EAEAEA]',
                ]"
              >
                <CheckCircle2 v-if="confirmedBlocks[4] && activeBlock !== 4" class="h-3.5 w-3.5" />
                <span v-else>4</span>
              </span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-[#0A0A0A]">Rollout Schedule &amp; Scale</p>
                <p class="truncate font-mono-tabular text-[11px] text-[#666666]">
                  +{{ form.additional_locations }} loc · +{{ form.additional_lines }} lines/DC · {{ monthsPerDc }}mo cadence
                </p>
              </div>
            </div>
            <ChevronUp v-if="activeBlock === 4" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="activeBlock === 4" class="border-t border-[#EAEAEA] px-4 pb-4 pt-3.5 space-y-4">
            <p class="text-xs text-[#666666]">
              Model expansion beyond the initial 3-month POC (1 location, 1 line) by adding facilities, lines per facility, and a rollout cadence.
            </p>

            <!-- Additional Locations & Additional Lines -->
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Additional Locations</label>
                <input
                  v-model.number="form.additional_locations"
                  type="number"
                  min="0"
                  max="24"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
                <p class="mt-1 font-mono-tabular text-[10px] text-[#666666]">
                  Total: {{ economics.dcs }} {{ economics.dcs === 1 ? 'DC' : 'DCs' }}
                </p>
              </div>
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Additional Lines / DC</label>
                <input
                  v-model.number="form.additional_lines"
                  type="number"
                  min="0"
                  max="4"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
                <p class="mt-1 font-mono-tabular text-[10px] text-[#666666]">
                  {{ economics.linesPerDc }} {{ economics.linesPerDc === 1 ? 'line' : 'lines' }}/DC ({{ economics.totalLines }} total)
                </p>
              </div>
            </div>

            <!-- Rollout Schedule Presets -->
            <div>
              <label class="block text-[11px] font-medium text-[#666666]">Rollout Schedule</label>
              <div class="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  v-for="opt in [
                    { id: 'aggressive', label: 'Aggressive', sub: '1 DC / month' },
                    { id: 'standard', label: 'Standard', sub: '1 DC / quarter' },
                    { id: 'conservative', label: 'Conservative', sub: '1 DC / 6 mos' },
                    { id: 'custom', label: 'Custom', sub: 'Set months / DC' },
                  ]"
                  :key="opt.id"
                  type="button"
                  @click="form.rollout_cadence = opt.id"
                  :class="[
                    'rounded-lg border px-2.5 py-2 text-left transition',
                    form.rollout_cadence === opt.id
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#EAEAEA] bg-[#FAFAFA] text-[#0A0A0A] hover:border-[#CCCCCC]',
                  ]"
                >
                  <div class="text-xs font-medium">{{ opt.label }}</div>
                  <div
                    :class="[
                      'font-mono-tabular text-[10px]',
                      form.rollout_cadence === opt.id ? 'text-neutral-300' : 'text-[#666666]',
                    ]"
                  >
                    {{ opt.sub }}
                  </div>
                </button>
              </div>

              <div v-if="form.rollout_cadence === 'custom'" class="mt-2.5 flex items-center gap-2">
                <label class="text-[11px] text-[#666666]">Months between new DCs:</label>
                <input
                  v-model.number="form.custom_months_per_dc"
                  type="number"
                  min="1"
                  max="12"
                  class="w-20 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-1 font-mono-tabular text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
            </div>

            <div class="flex justify-end pt-1">
              <button
                type="button"
                @click="confirmAndNext(4)"
                class="rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-700"
              >
                Confirm Discovery Inputs ✓
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- COL 2: Executive Output Canvas (Bold Elevated White + Emerald Accent Surface) -->
      <div class="rounded-2xl border border-[#D4D4D8] border-t-4 border-t-emerald-500 bg-white p-4 shadow-md space-y-3 lg:col-span-5">
        <div class="flex items-center justify-between border-b border-[#EAEAEA] pb-3.5">
          <div class="flex items-center gap-2.5">
            <span class="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
            <span class="font-mono-tabular text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">
              Outputs · Live Potential &amp; 5-Year Model
            </span>
          </div>
          <span class="rounded-full bg-emerald-600 px-3 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider text-white">
            LIVE MODEL
          </span>
        </div>

        <!-- Two-Card Split: Pilot (First DC) vs All DCs Total -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <!-- Pilot (First DC) -->
          <div class="flex flex-col justify-between rounded-xl border border-[#EAEAEA] bg-white p-4">
            <div>
              <div class="flex min-h-[26px] items-center justify-between gap-2">
                <span class="whitespace-nowrap rounded bg-[#FAFAFA] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#0A0A0A] ring-1 ring-[#EAEAEA]">
                  Pilot · 1st DC
                </span>
                <span class="whitespace-nowrap font-mono-tabular text-[11px] text-[#666666]">
                  ${{ economics.usedUnit }} vs ${{ economics.newUnitBase }}
                </span>
              </div>
              <div class="mt-3 flex items-baseline gap-1.5">
                <span class="font-mono-tabular text-2xl font-semibold tracking-tight text-emerald-600 xl:text-[26px]">
                  ${{ economics.perDcSavings.toLocaleString() }}
                </span>
                <span class="text-xs text-[#666666]">/yr</span>
              </div>
              <p class="mt-1 min-h-[32px] font-mono-tabular text-[11px] leading-snug text-[#666666]">
                ${{ economics.perDcMonthly.toLocaleString() }}/mo · -{{ economics.savingsPct }}% · Lane ${{ shippingLane.freightPerBox.toFixed(3) }}/box
              </p>
            </div>
            <div class="mt-3 grid grid-cols-3 gap-2 border-t border-[#EAEAEA] pt-3 text-[11px]">
              <div>
                <p class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ economics.perDcCo2 }}t</p>
                <p class="mt-0.5 flex items-center gap-1 text-[#666666]">
                  <Leaf class="h-3 w-3 text-emerald-600" />
                  <span>CO₂/yr</span>
                </p>
              </div>
              <div>
                <p class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ (economics.perDcWater / 1000).toFixed(0) }}k gal</p>
                <p class="mt-0.5 flex items-center gap-1 text-[#666666]">
                  <Droplets class="h-3 w-3 text-sky-600" />
                  <span>Water/yr</span>
                </p>
              </div>
              <div>
                <p class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ economics.perDcTrees }}</p>
                <p class="mt-0.5 flex items-center gap-1 text-[#666666]">
                  <Trees class="h-3 w-3 text-emerald-600" />
                  <span>Trees</span>
                </p>
              </div>
            </div>
          </div>

          <!-- All DCs Total -->
          <div
            :class="[
              'flex flex-col justify-between rounded-xl border p-4 transition',
              economics.totalLines > 1
                ? 'border-emerald-200 bg-emerald-50/30'
                : 'border-[#EAEAEA] bg-white',
            ]"
          >
            <div>
              <div class="flex min-h-[26px] items-center justify-between gap-2">
                <span
                  :class="[
                    'whitespace-nowrap rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                    economics.totalLines > 1
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#FAFAFA] text-[#666666] ring-1 ring-[#EAEAEA]',
                  ]"
                >
                  All · {{ economics.dcs }} DC · {{ economics.totalLines }}L
                </span>
                <span class="whitespace-nowrap font-mono-tabular text-[11px] text-[#666666]">
                  {{ (totalMatchedUnitsInStock / 1000).toFixed(0) }}k stock
                </span>
              </div>
              <div class="mt-3 flex items-baseline gap-1.5">
                <span class="font-mono-tabular text-2xl font-semibold tracking-tight text-[#0A0A0A] xl:text-[26px]">
                  ${{ economics.annualSavings.toLocaleString() }}
                </span>
                <span class="text-xs text-[#666666]">/yr</span>
              </div>
              <p class="mt-1 min-h-[32px] font-mono-tabular text-[11px] leading-snug text-[#666666]">
                <template v-if="economics.totalLines === 1">
                  Adjust Step 4 to model DCs &amp; lines
                </template>
                <template v-else>
                  ${{ savingsTimeline.steadyMonthly.toLocaleString() }}/mo full · {{ availabilityConfidence }}% conf.
                </template>
              </p>
            </div>
            <div class="mt-3 grid grid-cols-3 gap-2 border-t border-[#EAEAEA] pt-3 text-[11px]">
              <div>
                <p class="font-mono-tabular font-semibold text-emerald-700">{{ economics.co2Tons }}t</p>
                <p class="mt-0.5 flex items-center gap-1 text-[#666666]">
                  <Leaf class="h-3 w-3 text-emerald-600" />
                  <span>CO₂/yr</span>
                </p>
              </div>
              <div>
                <p class="font-mono-tabular font-semibold text-emerald-700">{{ (economics.waterGal / 1000).toFixed(0) }}k gal</p>
                <p class="mt-0.5 flex items-center gap-1 text-[#666666]">
                  <Droplets class="h-3 w-3 text-sky-600" />
                  <span>Water/yr</span>
                </p>
              </div>
              <div>
                <p class="font-mono-tabular font-semibold text-emerald-700">{{ economics.treesPreserved.toLocaleString() }}</p>
                <p class="mt-0.5 flex items-center gap-1 text-[#666666]">
                  <Trees class="h-3 w-3 text-emerald-600" />
                  <span>Trees</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- 5-Year (60-Month) Monthly & Cumulative Cost Savings Estimator (Compact Card Format) -->
        <div class="rounded-xl border border-emerald-200 bg-white p-4">
          <!-- Header row matching top cards -->
          <div class="flex min-h-[24px] items-center justify-between gap-2">
            <span class="whitespace-nowrap rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
              5-Year Total · 60 Mos
            </span>
            <span class="truncate font-mono-tabular text-[11px] text-[#666666]">
              3-mo POC · 1 DC/{{ monthsPerDc }}mo · Full M{{ savingsTimeline.fullLiveMonth }}
            </span>
          </div>

          <!-- Highlighted 5-Year Savings Headline + Inline Legend/Hover -->
          <div class="mt-2 flex flex-wrap items-baseline justify-between gap-2">
            <div class="flex items-baseline gap-2">
              <span class="font-mono-tabular text-3xl font-bold tracking-tight text-emerald-600">
                ${{ savingsTimeline.total5Year.toLocaleString() }}
              </span>
              <span class="text-xs font-medium text-[#666666]">5-yr savings</span>
            </div>

            <div class="flex items-center gap-3 text-[10px] text-[#666666]">
              <span class="flex items-center gap-1">
                <span class="inline-block h-2 w-2 rounded-xs bg-emerald-400" />
                Monthly
              </span>
              <span class="flex items-center gap-1">
                <span class="inline-block h-0.5 w-2.5 bg-[#0A0A0A]" />
                Cumulative
              </span>
            </div>
          </div>

          <!-- Single-line Hover Readout -->
          <p class="mt-1 truncate font-mono-tabular text-[11px] text-[#666666]">
            <template v-if="hoveredMonth">
              <span class="font-semibold text-[#0A0A0A]">M{{ hoveredMonth.month }}</span>
              ({{ hoveredMonth.activeDcs }} DC, {{ hoveredMonth.activeLines }}L):
              <span class="font-semibold text-emerald-600">+${{ hoveredMonth.monthly.toLocaleString() }}/mo</span>
              · Cumulative: <span class="font-semibold text-[#0A0A0A]">${{ hoveredMonth.cumulative.toLocaleString() }}</span>
            </template>
            <template v-else>
              Hover chart to inspect monthly &amp; cumulative ramp
            </template>
          </p>

          <!-- Compact Interactive 60-Month SVG Chart with Axes & POC Window -->
          <div class="relative mt-1.5">
            <svg viewBox="0 0 680 162" class="h-32 w-full overflow-visible">
              <!-- Subtle horizontal gridlines -->
              <line x1="48" y1="140" x2="648" y2="140" stroke="#D4D4D4" stroke-width="1" />
              <line x1="48" y1="78" x2="648" y2="78" stroke="#F3F3F3" stroke-width="1" stroke-dasharray="3 3" />
              <line x1="48" y1="16" x2="648" y2="16" stroke="#F3F3F3" stroke-width="1" stroke-dasharray="3 3" />

              <!-- Left Y-Axis (Monthly Savings) -->
              <line x1="48" y1="16" x2="48" y2="140" stroke="#D4D4D4" stroke-width="1" />
              <text x="42" y="143" text-anchor="end" class="fill-[#666666] font-mono-tabular text-[9px]">$0</text>
              <text x="42" y="81" text-anchor="end" class="fill-[#666666] font-mono-tabular text-[9px]">
                {{ formatCompactCurrency(Math.round(savingsTimeline.maxMonthly / 2)) }}
              </text>
              <text x="42" y="19" text-anchor="end" class="fill-[#666666] font-mono-tabular text-[9px]">
                {{ formatCompactCurrency(savingsTimeline.maxMonthly) }}
              </text>

              <!-- Gray POC Box over First 3 Months (M1-M3) -->
              <rect
                x="48"
                y="16"
                width="30"
                height="124"
                fill="#F3F4F6"
                stroke="#D1D5DB"
                stroke-width="1"
                stroke-dasharray="2 2"
              />
              <text
                x="63"
                y="30"
                text-anchor="middle"
                class="fill-[#525252] font-mono-tabular text-[9px] font-semibold tracking-wider"
              >
                POC
              </text>

              <!-- Monthly Savings Bars (60 months) -->
              <g v-for="(m, idx) in savingsTimeline.months" :key="m.month">
                <rect
                  :x="48 + idx * 10 + 1"
                  :y="140 - (m.monthly / savingsTimeline.maxMonthly) * 116"
                  width="7.5"
                  :height="Math.max(0, (m.monthly / savingsTimeline.maxMonthly) * 116)"
                  rx="1.5"
                  :fill="hoveredMonth?.month === m.month ? '#059669' : '#6EE7B7'"
                  class="transition-colors duration-100"
                />
                <!-- Invisible full-height hover target -->
                <rect
                  :x="48 + idx * 10"
                  y="16"
                  width="10"
                  height="128"
                  fill="transparent"
                  @mouseenter="hoveredMonth = m"
                  @mouseleave="hoveredMonth = null"
                  class="cursor-crosshair"
                />
              </g>

              <!-- Cumulative Savings Line Overlay -->
              <polyline
                fill="none"
                stroke="#0A0A0A"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                :points="cumulativePolylinePoints"
                class="pointer-events-none"
              />

              <!-- X-Axis Ticks & Labels -->
              <g v-for="tick in [
                { m: 1, label: 'M1' },
                { m: 12, label: 'Y1 (M12)' },
                { m: 24, label: 'Y2 (M24)' },
                { m: 36, label: 'Y3 (M36)' },
                { m: 48, label: 'Y4 (M48)' },
                { m: 60, label: 'Y5 (M60)' },
              ]" :key="tick.m">
                <line
                  :x1="48 + (tick.m - 1) * 10 + 5"
                  y1="140"
                  :x2="48 + (tick.m - 1) * 10 + 5"
                  y2="145"
                  stroke="#A3A3A3"
                  stroke-width="1"
                />
                <text
                  :x="48 + (tick.m - 1) * 10 + 5"
                  y="157"
                  :text-anchor="tick.m === 1 ? 'start' : tick.m === 60 ? 'end' : 'middle'"
                  class="fill-[#666666] font-mono-tabular text-[9px]"
                >
                  {{ tick.label }}
                </text>
              </g>
            </svg>
          </div>

          <!-- Year 1 to Year 5 Cumulative Savings Strip -->
          <div class="mt-1.5 grid grid-cols-5 gap-1.5 border-t border-[#EAEAEA] pt-2.5 text-center">
            <div v-for="y in savingsTimeline.yearlyTotals" :key="y.year" class="rounded-md bg-[#FAFAFA] px-1.5 py-1.5">
              <p class="font-mono-tabular text-[10px] font-semibold text-[#666666]">YEAR {{ y.year }}</p>
              <p class="mt-0.5 font-mono-tabular text-xs font-semibold text-emerald-700">
                {{ formatCompactCurrency(y.cumulative) }}
              </p>
              <p class="text-[9px] text-[#666666]">Cumulative Savings</p>
            </div>
          </div>
        </div>
      </div>

      <!-- COL 3: Thin Right Rail — Supporting Material (Proof & Supply) -->
      <div class="rounded-2xl border border-dashed border-[#D4D4D8] bg-[#F8FAFC]/90 p-3 space-y-2.5 lg:col-span-3">
        <div class="flex items-center justify-between px-1 pb-1 border-b border-[#E4E4E7]">
          <span class="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
            Supporting Material
          </span>
          <span class="rounded bg-white px-1.5 py-0.5 font-mono-tabular text-[9px] font-medium text-[#71717A] ring-1 ring-[#E4E4E7]">
            PROOF &amp; SUPPLY
          </span>
        </div>
        <!-- Expandable Panel 1: Peer Case Studies -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white overflow-hidden">
          <button
            type="button"
            @click="rightPanels.cases = !rightPanels.cases"
            class="flex w-full items-center justify-between gap-2 p-2.5 text-left transition hover:bg-[#FAFAFA]"
          >
            <div class="flex items-center gap-2 min-w-0">
              <Sparkles class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <div class="min-w-0">
                <p class="truncate text-xs font-semibold text-[#0A0A0A]">
                  Peer Case Studies ({{ filteredCaseStudies.length }})
                </p>
                <p class="truncate text-[10px] text-[#666666]">
                  Verified trial-to-scale proof
                </p>
              </div>
            </div>
            <ChevronUp v-if="rightPanels.cases" class="h-3.5 w-3.5 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-3.5 w-3.5 shrink-0 text-[#666666]" />
          </button>

          <div v-if="rightPanels.cases" class="border-t border-[#EAEAEA] p-2.5 space-y-2">
            <div class="flex flex-wrap gap-1">
              <button
                v-for="ind in ['All', 'Retail DC', 'Food & Beverage', '3PL']"
                :key="ind"
                type="button"
                @click="selectedIndustry = ind"
                :class="[
                  'rounded px-1.5 py-0.5 text-[10px] font-medium transition',
                  selectedIndustry === ind
                    ? 'bg-[#0A0A0A] text-white'
                    : 'border border-[#EAEAEA] bg-[#FAFAFA] text-[#666666] hover:text-[#0A0A0A]',
                ]"
              >
                {{ ind }}
              </button>
            </div>

            <div class="space-y-1.5">
              <div
                v-for="cs in filteredCaseStudies.slice(0, 3)"
                :key="cs.id"
                class="rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] transition hover:border-[#CCCCCC]"
              >
                <button
                  type="button"
                  @click="expandedCaseId = expandedCaseId === cs.id ? null : cs.id"
                  class="w-full p-2 text-left"
                >
                  <div class="flex items-center justify-between gap-1">
                    <span class="rounded bg-white px-1.5 py-0.5 text-[9px] font-semibold text-[#0A0A0A] ring-1 ring-[#EAEAEA]">
                      {{ cs.industry }}
                    </span>
                    <span class="font-mono-tabular text-[10px] font-semibold text-emerald-600">-{{ cs.savings_pct }}%</span>
                  </div>
                  <p class="mt-1 truncate text-[11px] font-semibold text-[#0A0A0A]">{{ cs.company_alias }}</p>
                  <div class="mt-0.5 flex items-center justify-between font-mono-tabular text-[10px] text-[#666666]">
                    <span class="font-semibold text-emerald-700">${{ (cs.annual_savings_usd / 1000).toFixed(0) }}k/yr</span>
                    <span>{{ cs.pilot_days }}d · {{ expandedCaseId === cs.id ? 'Hide' : 'Quote' }}</span>
                  </div>
                </button>
                <div v-if="expandedCaseId === cs.id" class="border-t border-[#EAEAEA] bg-white px-2 py-1.5 text-[10px] leading-relaxed text-[#333333]">
                  {{ cs.quote }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Expandable Panel 2: Matching SKUs -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white overflow-hidden">
          <button
            type="button"
            @click="rightPanels.skus = !rightPanels.skus"
            class="flex w-full items-center justify-between gap-2 p-2.5 text-left transition hover:bg-[#FAFAFA]"
          >
            <div class="flex items-center gap-2 min-w-0">
              <PackageCheck class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <div class="min-w-0">
                <p class="truncate text-xs font-semibold text-[#0A0A0A]">
                  Matching SKUs ({{ matchedSkus.length }})
                </p>
                <p class="truncate font-mono-tabular text-[10px] text-[#666666]">
                  {{ totalMatchedUnitsInStock.toLocaleString() }} boxes in stock
                </p>
              </div>
            </div>
            <ChevronUp v-if="rightPanels.skus" class="h-3.5 w-3.5 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-3.5 w-3.5 shrink-0 text-[#666666]" />
          </button>

          <div v-if="rightPanels.skus" class="border-t border-[#EAEAEA] divide-y divide-[#EAEAEA]">
            <div
              v-for="sku in matchedSkus.slice(0, 4)"
              :key="sku.id"
              class="px-3 py-1.5 text-xs hover:bg-[#FAFAFA]"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono-tabular text-[11px] font-semibold text-[#0A0A0A]">{{ sku.sku_code }}</span>
                <span class="font-mono-tabular text-[11px] font-semibold text-emerald-600">
                  ${{ sku.unit_price_used.toFixed(2) }}
                  <span class="text-[10px] font-normal text-[#999999] line-through">${{ sku.unit_price_new.toFixed(2) }}</span>
                </span>
              </div>
              <div class="mt-0.5 flex items-center justify-between font-mono-tabular text-[10px] text-[#666666]">
                <span>{{ sku.length_in }}×{{ sku.width_in }}×{{ sku.height_in }}″ · {{ sku.ect }} ECT</span>
                <span>{{ sku.stock_qty.toLocaleString() }} qty</span>
              </div>
            </div>
            <div v-if="matchedSkus.length > 4" class="bg-[#FAFAFA] px-3 py-1.5 text-center font-mono-tabular text-[10px] text-[#666666]">
              +{{ catalogMatchCount - 4 }} more in {{ currentDc?.code }} catalog
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
