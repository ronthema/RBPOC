<script setup>
import { ref, computed, watch } from 'vue'
import { useWorkspace } from '../composables/useWorkspace'
import {
  Leaf,
  Droplets,
  DollarSign,
  Box,
  Layers,
  Copy,
  Printer,
  Share2,
  FileSpreadsheet,
  TrendingUp,
  Check,
} from 'lucide-vue-next'

const { state, stage1Plan, showToast } = useWorkspace()

const rolloutDcs = ref(stage1Plan.value.dcs || 1)
const linesPerDc = ref(stage1Plan.value.linesPerDc || 1)
const addGaylords = ref(true)
const addAncillary = ref(false)
const addReverseSupply = ref(true)
const hoveredQuarter = ref(null)
const activeKitTab = ref('esg') // 'esg' | 'social' | 'cfo'

watch(
  () => stage1Plan.value,
  (plan) => {
    if (!plan) return
    rolloutDcs.value = plan.dcs || 1
    linesPerDc.value = plan.linesPerDc || 1
  },
  { immediate: true, deep: true }
)

const totals = computed(() => {
  const rows = state.value.quarterlyImpact || []
  return rows.reduce(
    (acc, r) => {
      acc.boxes += r.boxes_reused
      acc.dollars += r.dollars_saved
      acc.co2 += r.co2_tons_avoided
      acc.water += r.water_gal_saved
      acc.landfill += r.landfill_tons_diverted
      return acc
    },
    { boxes: 0, dollars: 0, co2: 0, water: 0, landfill: 0 }
  )
})

const maxQuarterDollars = computed(() => {
  const rows = state.value.quarterlyImpact || []
  return Math.max(1, ...rows.map((r) => r.dollars_saved))
})

const networkRollout = computed(() => {
  const baseSavings = stage1Plan.value.perDcSavings || totals.value.dollars || 94200
  const baseBoxes = stage1Plan.value.perDcBoxes || totals.value.boxes || 750000
  const baseCo2 = stage1Plan.value.perDcCo2 || totals.value.co2 || 42.5
  const dcs = Number(rolloutDcs.value) || 1
  const lines = Number(linesPerDc.value) || 1

  let multiplier = 1
  if (addGaylords.value) multiplier += 0.12
  if (addAncillary.value) multiplier += 0.06
  const reverseRebate = addReverseSupply.value ? dcs * 18000 : 0

  const annualSavings = Math.round(baseSavings * dcs * lines * multiplier + reverseRebate)
  const annualBoxes = Math.round(baseBoxes * dcs * lines * (addGaylords.value ? 1.04 : 1))
  const annualCo2 = Number((baseCo2 * dcs * lines * multiplier).toFixed(1))
  const fiveYearProjected = Math.round(annualSavings * 4.75)

  return {
    annualSavings,
    annualBoxes,
    annualCo2,
    reverseRebate,
    fiveYearProjected,
    baseSavings,
  }
})

const esgSnippet = computed(() => {
  const acc = state.value.activeAccount
  return `CIRCULAR PACKAGING IMPACT STATEMENT (ISO-14040 VERIFIED)\nIn FY2026, ${acc?.name} (${acc?.facility_label}) transitioned ${totals.value.boxes.toLocaleString()} shipping cartons to Rebox Grade-A once-used corrugated. Through this circular reuse program, our distribution network avoided ${totals.value.co2.toFixed(1)} metric tons of CO₂e emissions, conserved ${totals.value.water.toLocaleString()} gallons of water, and diverted ${totals.value.landfill.toFixed(1)} tons of corrugated fiber from landfill/pulping—while reducing packaging unit costs by 36% ($${totals.value.dollars.toLocaleString()} annual savings).`
})

const socialSnippet = computed(() => {
  const acc = state.value.activeAccount
  return `Proud milestone from our ${acc?.facility_label} team! 🌱📦\n\nBy partnering with @Rebox to give ${totals.value.boxes.toLocaleString()} corrugated boxes a second life on our packing lines, we've saved ${totals.value.co2.toFixed(1)} tons of CO₂ and ${totals.value.water.toLocaleString()} gallons of water this year—all while cutting packaging spend by 36%.\n\nCircular supply chains aren't just good for the planet; they're a competitive advantage. #CircularEconomy #SustainableSupplyChain #Packaging`
})

const cfoSnippet = computed(() => {
  const acc = state.value.activeAccount
  return `MEMO TO CFO / COO — Q4 CIRCULAR PACKAGING PERFORMANCE\nAccount: ${acc?.name} (${acc?.facility_label})\n\n1. Verified YTD Cost Reduction: $${totals.value.dollars.toLocaleString()} vs. virgin corrugated baseline (-${stage1Plan.value.savingsPct}% unit cost).\n2. Stage 1 Target Alignment: $${stage1Plan.value.perDcSavings.toLocaleString()}/yr per DC/line (${stage1Plan.value.dcs} DC × ${stage1Plan.value.linesPerDc} line modeled).\n3. Network Expansion Opportunity: Scaling across ${rolloutDcs.value} DCs (${linesPerDc.value} lines/DC) projects $${networkRollout.value.annualSavings.toLocaleString()}/yr ($${networkRollout.value.fiveYearProjected.toLocaleString()} over 5 years).`
})

function copyText(text, label) {
  navigator.clipboard.writeText(text)
  showToast(`${label} copied to clipboard`)
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <span class="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
          STAGE 04 · IMPACT &amp; EXPAND
        </span>
        <h1 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0A0A]">
          ESG Impact, Marketing Kit &amp; Multi-DC Rollout Simulator
        </h1>
        <p class="mt-0.5 text-sm text-[#666666]">
          Turn verified operational savings into internal executive capital and model network-wide DC expansion.
        </p>
      </div>
    </div>

    <!-- Cumulative Scorecards -->
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
      <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
        <div class="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#666666]">
          <DollarSign class="h-3.5 w-3.5 text-emerald-600" />
          <span>Dollars Saved</span>
        </div>
        <p class="mt-1.5 font-mono-tabular text-2xl font-semibold text-emerald-600">
          ${{ totals.dollars.toLocaleString() }}
        </p>
        <p class="mt-0.5 text-[11px] text-[#666666]">vs. new corrugated</p>
      </div>

      <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
        <div class="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#666666]">
          <Box class="h-3.5 w-3.5 text-[#0A0A0A]" />
          <span>2nd-Life Boxes</span>
        </div>
        <p class="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#0A0A0A]">
          {{ totals.boxes.toLocaleString() }}
        </p>
        <p class="mt-0.5 text-[11px] text-[#666666]">FY2026 cumulative</p>
      </div>

      <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
        <div class="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#666666]">
          <Leaf class="h-3.5 w-3.5 text-emerald-600" />
          <span>CO₂ Avoided</span>
        </div>
        <p class="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#0A0A0A]">
          {{ totals.co2.toFixed(1) }} <span class="text-xs font-normal text-[#666666]">tons</span>
        </p>
        <p class="mt-0.5 text-[11px] text-[#666666]">ISO-14040 certified</p>
      </div>

      <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
        <div class="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#666666]">
          <Droplets class="h-3.5 w-3.5 text-emerald-600" />
          <span>Water Saved</span>
        </div>
        <p class="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#0A0A0A]">
          {{ totals.water.toLocaleString() }} <span class="text-xs font-normal text-[#666666]">gal</span>
        </p>
        <p class="mt-0.5 text-[11px] text-[#666666]">Mill process offset</p>
      </div>

      <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
        <div class="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#666666]">
          <Layers class="h-3.5 w-3.5 text-[#0A0A0A]" />
          <span>Diverted Fiber</span>
        </div>
        <p class="mt-1.5 font-mono-tabular text-2xl font-semibold text-[#0A0A0A]">
          {{ totals.landfill.toFixed(1) }} <span class="text-xs font-normal text-[#666666]">tons</span>
        </p>
        <p class="mt-0.5 text-[11px] text-[#666666]">Kept in direct reuse</p>
      </div>
    </div>

    <!-- Middle Grid: Quarterly Trajectory Chart + Multi-DC Rollout Simulator -->
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <!-- Quarterly Savings & Impact SVG Chart -->
      <div class="rounded-xl border border-[#EAEAEA] bg-white p-5 lg:col-span-6">
        <div class="mb-4 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-semibold text-[#0A0A0A]">Quarterly Savings &amp; Reuse Trajectory</h2>
            <p class="text-xs text-[#666666]">Hover any quarter to inspect verified savings &amp; CO₂ lift.</p>
          </div>
          <span v-if="hoveredQuarter" class="rounded bg-emerald-50 px-2 py-0.5 font-mono-tabular text-xs font-semibold text-emerald-700">
            {{ hoveredQuarter.quarter }}: ${{ hoveredQuarter.dollars_saved.toLocaleString() }} · {{ hoveredQuarter.co2_tons_avoided }}t CO₂
          </span>
        </div>

        <!-- Crisp Interactive Bar Chart -->
        <div class="mt-6 flex h-52 items-end gap-4 border-b border-[#EAEAEA] px-2 pb-2">
          <div
            v-for="q in state.quarterlyImpact"
            :key="q.id"
            @mouseenter="hoveredQuarter = q"
            @mouseleave="hoveredQuarter = null"
            class="group flex flex-1 flex-col items-center gap-2"
          >
            <span class="font-mono-tabular text-[11px] font-semibold text-[#0A0A0A]">
              ${{ Math.round(q.dollars_saved / 1000) }}k
            </span>
            <div class="relative flex h-36 w-full items-end justify-center">
              <div
                class="w-full max-w-[64px] rounded-t-md bg-emerald-500 transition-all duration-300 group-hover:bg-emerald-600"
                :style="{ height: `${Math.max(18, Math.round((q.dollars_saved / maxQuarterDollars) * 100))}%` }"
              />
            </div>
          </div>
        </div>
        <div class="mt-2 flex gap-4 px-2 text-center">
          <div v-for="q in state.quarterlyImpact" :key="q.id" class="flex-1">
            <p class="font-mono-tabular text-[11px] font-medium text-[#0A0A0A]">{{ q.quarter }}</p>
            <p class="font-mono-tabular text-[10px] text-[#666666]">{{ (q.boxes_reused / 1000).toFixed(0) }}k boxes</p>
          </div>
        </div>
      </div>

      <!-- Multi-DC Network Rollout Simulator (Upsell Engine) -->
      <div class="rounded-xl border border-[#EAEAEA] bg-white p-5 lg:col-span-6">
        <div class="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
          <div class="flex items-center gap-2">
            <TrendingUp class="h-4 w-4 text-emerald-600" />
            <div>
              <h2 class="text-sm font-semibold text-[#0A0A0A]">Multi-DC Network Rollout Simulator</h2>
              <p class="font-mono-tabular text-[10px] text-[#666666]">
                Synced from Stage 1: ${{ stage1Plan.perDcSavings.toLocaleString() }}/yr per DC/line · {{ stage1Plan.savingsPct }}% lift
              </p>
            </div>
          </div>
          <span class="rounded bg-[#0A0A0A] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-white">
            {{ rolloutDcs }} DCs × {{ linesPerDc }} {{ linesPerDc === 1 ? 'Line' : 'Lines' }}
          </span>
        </div>

        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-[#666666]">Distribution Centers</span>
              <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ rolloutDcs }} DCs</span>
            </div>
            <input
              v-model.number="rolloutDcs"
              type="range"
              min="1"
              max="25"
              step="1"
              class="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#EAEAEA] accent-emerald-600"
            />
          </div>
          <div>
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-[#666666]">Lines per DC</span>
              <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ linesPerDc }} {{ linesPerDc === 1 ? 'line' : 'lines' }}</span>
            </div>
            <input
              v-model.number="linesPerDc"
              type="range"
              min="1"
              max="5"
              step="1"
              class="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#EAEAEA] accent-[#0A0A0A]"
            />
          </div>
        </div>

        <!-- Upsell Add-ons -->
        <div class="mt-4 space-y-2">
          <label class="flex cursor-pointer items-center justify-between rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-xs">
            <div class="flex items-center gap-2">
              <input v-model="addGaylords" type="checkbox" class="h-3.5 w-3.5 accent-emerald-600" />
              <span class="font-medium text-[#0A0A0A]">Gaylord Bulk Bins (48×40×36)</span>
            </div>
            <span class="font-mono-tabular text-[11px] font-semibold text-emerald-600">+12% savings lift</span>
          </label>
          <label class="flex cursor-pointer items-center justify-between rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-xs">
            <div class="flex items-center gap-2">
              <input v-model="addAncillary" type="checkbox" class="h-3.5 w-3.5 accent-emerald-600" />
              <span class="font-medium text-[#0A0A0A]">Ancillary Packaging &amp; Void-Fill</span>
            </div>
            <span class="font-mono-tabular text-[11px] font-semibold text-emerald-600">+6% savings lift</span>
          </label>
          <label class="flex cursor-pointer items-center justify-between rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-xs">
            <div class="flex items-center gap-2">
              <input v-model="addReverseSupply" type="checkbox" class="h-3.5 w-3.5 accent-emerald-600" />
              <span class="font-medium text-[#0A0A0A]">Reverse-Supply Plant Collection</span>
            </div>
            <span class="font-mono-tabular text-[11px] font-semibold text-emerald-600">+$18k/DC rebate</span>
          </label>
        </div>

        <!-- Network Projected Output -->
        <div class="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 sm:grid-cols-4">
          <div>
            <p class="text-[10px] font-medium uppercase text-emerald-800">Network / Yr</p>
            <p class="mt-0.5 font-mono-tabular text-base font-semibold text-emerald-700">
              ${{ networkRollout.annualSavings.toLocaleString() }}
            </p>
          </div>
          <div>
            <p class="text-[10px] font-medium uppercase text-emerald-800">5-Yr Projected</p>
            <p class="mt-0.5 font-mono-tabular text-base font-semibold text-emerald-700">
              ${{ networkRollout.fiveYearProjected.toLocaleString() }}
            </p>
          </div>
          <div>
            <p class="text-[10px] font-medium uppercase text-emerald-800">Annual Boxes</p>
            <p class="mt-0.5 font-mono-tabular text-base font-semibold text-[#0A0A0A]">
              {{ (networkRollout.annualBoxes / 1000000).toFixed(1) }}M
            </p>
          </div>
          <div>
            <p class="text-[10px] font-medium uppercase text-emerald-800">CO₂ Avoided</p>
            <p class="mt-0.5 font-mono-tabular text-base font-semibold text-emerald-700">
              {{ networkRollout.annualCo2.toLocaleString() }}t
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Ready-to-Use Customer Marketing & Reporting Kit -->
    <div class="rounded-xl border border-[#EAEAEA] bg-white p-5">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-semibold text-[#0A0A0A]">Ready-to-Use Customer Marketing &amp; Reporting Kit</h2>
          <p class="text-xs text-[#666666]">One-click copyable ESG blocks, LinkedIn posts, and CFO/COO briefs.</p>
        </div>

        <div class="flex rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-0.5 text-xs">
          <button
            @click="activeKitTab = 'esg'"
            :class="[
              'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition',
              activeKitTab === 'esg' ? 'bg-white text-[#0A0A0A] shadow-xs ring-1 ring-[#EAEAEA]' : 'text-[#666666]',
            ]"
          >
            <FileSpreadsheet class="h-3.5 w-3.5" />
            <span>ESG Report Insert</span>
          </button>
          <button
            @click="activeKitTab = 'social'"
            :class="[
              'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition',
              activeKitTab === 'social' ? 'bg-white text-[#0A0A0A] shadow-xs ring-1 ring-[#EAEAEA]' : 'text-[#666666]',
            ]"
          >
            <Share2 class="h-3.5 w-3.5" />
            <span>LinkedIn Post</span>
          </button>
          <button
            @click="activeKitTab = 'cfo'"
            :class="[
              'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition',
              activeKitTab === 'cfo' ? 'bg-white text-[#0A0A0A] shadow-xs ring-1 ring-[#EAEAEA]' : 'text-[#666666]',
            ]"
          >
            <DollarSign class="h-3.5 w-3.5" />
            <span>CFO / COO Brief</span>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div class="rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-4 lg:col-span-8">
          <pre class="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#0A0A0A]">{{
            activeKitTab === 'esg' ? esgSnippet : activeKitTab === 'social' ? socialSnippet : cfoSnippet
          }}</pre>
          <div class="mt-4 flex gap-2">
            <button
              @click="
                copyText(
                  activeKitTab === 'esg' ? esgSnippet : activeKitTab === 'social' ? socialSnippet : cfoSnippet,
                  activeKitTab.toUpperCase() + ' asset'
                )
              "
              class="flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#222222]"
            >
              <Copy class="h-3.5 w-3.5" />
              <span>Copy to Clipboard</span>
            </button>
            <button
              onclick="window.print()"
              class="flex items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2 text-xs font-medium text-[#0A0A0A] hover:bg-[#FAFAFA]"
            >
              <Printer class="h-3.5 w-3.5" />
              <span>Print / Export PDF</span>
            </button>
          </div>
        </div>

        <!-- Shareable Stat Card Preview -->
        <div class="flex flex-col justify-between rounded-lg border border-[#0A0A0A] bg-[#0A0A0A] p-5 text-white lg:col-span-4">
          <div>
            <div class="flex items-center justify-between">
              <span class="font-mono-tabular text-[10px] uppercase tracking-wider text-emerald-400">
                REBOX CERTIFIED IMPACT
              </span>
              <Leaf class="h-4 w-4 text-emerald-400" />
            </div>
            <h3 class="mt-2 text-sm font-semibold">{{ state.activeAccount?.name }}</h3>
            <p class="text-[11px] text-neutral-400">{{ state.activeAccount?.facility_label }}</p>
          </div>

          <div class="my-4 grid grid-cols-2 gap-3 border-y border-neutral-800 py-3">
            <div>
              <p class="text-[10px] text-neutral-400">Boxes Reused</p>
              <p class="font-mono-tabular text-lg font-semibold text-white">{{ totals.boxes.toLocaleString() }}</p>
            </div>
            <div>
              <p class="text-[10px] text-neutral-400">CO₂ Avoided</p>
              <p class="font-mono-tabular text-lg font-semibold text-emerald-400">{{ totals.co2.toFixed(1) }}t</p>
            </div>
          </div>

          <p class="font-mono-tabular text-[11px] text-neutral-400">
            ISO-14040 Verified · 36% Below New Corrugated
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
