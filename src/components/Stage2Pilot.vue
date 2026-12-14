<script setup>
import { ref, computed } from 'vue'
import { useWorkspace } from '../composables/useWorkspace'
import {
  CheckCircle2,
  Clock,
  CircleDot,
  Truck,
  ShieldCheck,
  FileText,
  ArrowRight,
  Copy,
  Printer,
  X,
  ChevronDown,
  ChevronUp,
  Package,
  Users,
} from 'lucide-vue-next'

const { state, activeStage, updateMilestone, toggleSignoff, showToast } = useWorkspace()

const showReadoutModal = ref(false)
// Expand active phases by default (Phase 3 & 4), keep completed phases collapsed until clicked
const expandedPhases = ref({ 1: false, 2: false, 3: true, 4: true })

function togglePhase(num) {
  expandedPhases.value[num] = !expandedPhases.value[num]
}

const passedMilestonesCount = computed(
  () => state.value.pilotMilestones.filter((m) => m.status === 'passed').length
)
const totalMilestonesCount = computed(() => state.value.pilotMilestones.length || 4)
const approvedSignoffsCount = computed(
  () => state.value.pilotSignoffs.filter((s) => s.approved === 1).length
)

// Overall pilot completion % across milestones + signoffs
const overallProgressPct = computed(() => {
  const totalItems = totalMilestonesCount.value + (state.value.pilotSignoffs.length || 3) + 2 // +2 for spec lock & sample skid
  const doneItems =
    2 +
    passedMilestonesCount.value +
    approvedSignoffsCount.value
  return Math.min(100, Math.round((doneItems / totalItems) * 100))
})

// Split milestones into Phase 2 (steps 1-2: bench/feed/tape) and Phase 3 (steps 3-4: pallet/store)
const phase2Milestones = computed(() =>
  state.value.pilotMilestones.filter((m) => m.step_order <= 2)
)
const phase3Milestones = computed(() =>
  state.value.pilotMilestones.filter((m) => m.step_order >= 3)
)

const phase2Status = computed(() => {
  const list = phase2Milestones.value
  if (list.length > 0 && list.every((m) => m.status === 'passed')) return 'completed'
  if (list.some((m) => m.status === 'in_progress' || m.status === 'passed')) return 'in_progress'
  return 'pending'
})

const phase3Status = computed(() => {
  const list = phase3Milestones.value
  if (list.length > 0 && list.every((m) => m.status === 'passed')) return 'completed'
  if (list.some((m) => m.status === 'in_progress' || m.status === 'passed')) return 'in_progress'
  return 'pending'
})

const phase4Status = computed(() => {
  const list = state.value.pilotSignoffs
  if (list.length > 0 && list.every((s) => s.approved === 1)) return 'completed'
  if (list.some((s) => s.approved === 1)) return 'in_progress'
  return 'pending'
})

const nextStatus = {
  pending: 'in_progress',
  in_progress: 'passed',
  passed: 'pending',
}

function cycleMilestone(m) {
  updateMilestone(m.id, { status: nextStatus[m.status] || 'passed' })
}

function copyExecutiveReadout() {
  const acc = state.value.activeAccount
  const pilot = state.value.pilot
  if (!acc || !pilot) return
  const lines = [
    `EXECUTIVE PILOT READOUT — ${acc.name.toUpperCase()}`,
    `Prepared for: ${pilot.exec_sponsor}`,
    `Facility: ${acc.facility_label} (${acc.postal_code})`,
    `Primary SKU: ${pilot.primary_sku_code} | Pre-Approved Subs: ${pilot.substitute_skus}`,
    `Variance Lock-In: ${pilot.variance_rule}`,
    ``,
    `PACK-LINE VALIDATION (${passedMilestonesCount.value}/${totalMilestonesCount.value} Passed):`,
    ...state.value.pilotMilestones.map(
      (m) => `- [${m.status.toUpperCase()}] ${m.title}: ${m.metric_note}`
    ),
    ``,
    `STAKEHOLDER SIGN-OFFS (${approvedSignoffsCount.value}/${state.value.pilotSignoffs.length}):`,
    ...state.value.pilotSignoffs.map(
      (s) => `- ${s.department} (${s.lead_name}): ${s.approved ? 'APPROVED' : 'PENDING'}`
    ),
    ``,
    `PROJECTED ANNUAL IMPACT: ~$94,200/yr savings (36% below new corrugated) | 42.5 tons CO2 avoided`,
  ]
  navigator.clipboard.writeText(lines.join('\n'))
  showToast('Executive readout copied to clipboard')
}

function printReadout() {
  window.print()
}
</script>

<template>
  <div class="space-y-6" v-if="state.pilot">
    <!-- Header -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="flex items-center gap-2">
          <span class="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            STAGE 02 · POC &amp; PILOT TRACKER
          </span>
          <span class="font-mono-tabular text-[11px] text-[#666666]">
            Pilot ID: {{ state.pilot.id.toUpperCase() }}
          </span>
        </div>
        <h1 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0A0A]">
          Pilot Progress &amp; Milestone Timeline
        </h1>
        <p class="mt-0.5 text-sm text-[#666666]">
          Track where {{ state.activeAccount?.name }} stands across each pilot phase. Expand any phase to inspect or update substeps.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="showReadoutModal = true"
          class="flex items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2 text-xs font-medium text-[#0A0A0A] transition hover:border-[#CCCCCC] hover:bg-[#FAFAFA]"
        >
          <FileText class="h-3.5 w-3.5" />
          <span>VP Executive Readout</span>
        </button>
        <button
          @click="activeStage = 'manage'"
          class="flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#222222]"
        >
          <span>Convert to Production</span>
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- Overall Pilot Progress Bar Card -->
    <div class="rounded-xl border border-[#EAEAEA] bg-white p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-6">
          <div>
            <p class="text-[11px] font-medium uppercase tracking-wider text-[#666666]">Overall Progress</p>
            <p class="mt-0.5 font-mono-tabular text-2xl font-semibold text-emerald-600">{{ overallProgressPct }}%</p>
          </div>
          <div class="h-8 w-px bg-[#EAEAEA]" />
          <div>
            <p class="text-[11px] font-medium uppercase tracking-wider text-[#666666]">Primary SKU</p>
            <p class="mt-0.5 font-mono-tabular text-sm font-semibold text-[#0A0A0A]">{{ state.pilot.primary_sku_code }}</p>
          </div>
          <div class="hidden h-8 w-px bg-[#EAEAEA] sm:block" />
          <div class="hidden sm:block">
            <p class="text-[11px] font-medium uppercase tracking-wider text-[#666666]">Trial Truckload</p>
            <p class="mt-0.5 font-mono-tabular text-sm font-medium text-[#0A0A0A]">
              {{ state.pilot.trial_load_qty.toLocaleString() }} boxes · ETA {{ state.pilot.trial_load_eta }}
            </p>
          </div>
        </div>

        <div class="w-full sm:w-64">
          <div class="mb-1 flex justify-between font-mono-tabular text-[11px] text-[#666666]">
            <span>{{ passedMilestonesCount }}/{{ totalMilestonesCount }} line tests</span>
            <span>{{ approvedSignoffsCount }}/{{ state.pilotSignoffs.length }} sign-offs</span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-[#EAEAEA]">
            <div
              class="h-full rounded-full bg-emerald-500 transition-all duration-300"
              :style="{ width: `${overallProgressPct}%` }"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Time-Based Vertical Timeline of High-Level Phases -->
    <div class="relative space-y-4 pl-6 before:absolute before:bottom-6 before:left-[11px] before:top-6 before:w-0.5 before:bg-[#EAEAEA]">
      <!-- PHASE 1: Week 1 · Spec & Variance Lock-In -->
      <div class="relative">
        <span class="absolute -left-6 top-5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-[#FAFAFA]">
          <CheckCircle2 class="h-3.5 w-3.5" />
        </span>

        <div class="rounded-xl border border-[#EAEAEA] bg-white transition hover:border-[#CCCCCC]">
          <button
            type="button"
            @click="togglePhase(1)"
            class="flex w-full items-center justify-between gap-4 p-4 text-left"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                  Week 1 · Dec 1–4
                </span>
                <span class="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  COMPLETED
                </span>
              </div>
              <h2 class="mt-1 text-sm font-semibold text-[#0A0A0A]">
                1. Spec &amp; Variance Lock-In
              </h2>
              <p class="mt-0.5 truncate font-mono-tabular text-xs text-[#666666]">
                Primary: {{ state.pilot.primary_sku_code }} · {{ state.pilot.variance_rule }}
              </p>
            </div>
            <ChevronUp v-if="expandedPhases[1]" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="expandedPhases[1]" class="border-t border-[#EAEAEA] bg-[#FAFAFA]/60 p-4 space-y-2.5 text-xs">
            <div class="flex items-center justify-between rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5">
              <div class="flex items-center gap-2.5">
                <CheckCircle2 class="h-4 w-4 text-emerald-600" />
                <span class="font-medium text-[#0A0A0A]">Primary SKU Approved</span>
              </div>
              <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ state.pilot.primary_sku_code }}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5">
              <div class="flex items-center gap-2.5">
                <CheckCircle2 class="h-4 w-4 text-emerald-600" />
                <span class="font-medium text-[#0A0A0A]">Pre-Approved Substitutes Loaded to WMS</span>
              </div>
              <span class="font-mono-tabular text-[11px] text-[#666666]">{{ state.pilot.substitute_skus }}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5">
              <div class="flex items-center gap-2.5">
                <CheckCircle2 class="h-4 w-4 text-emerald-600" />
                <span class="font-medium text-[#0A0A0A]">Receiving Acceptance Criteria</span>
              </div>
              <span class="font-mono-tabular text-[11px] text-[#666666]">{{ state.pilot.variance_rule }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- PHASE 2: Week 1–2 · Sample Skid & Bench Validation -->
      <div class="relative">
        <span
          :class="[
            'absolute -left-6 top-5 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-[#FAFAFA]',
            phase2Status === 'completed'
              ? 'bg-emerald-600 text-white'
              : 'bg-amber-500 text-white',
          ]"
        >
          <CheckCircle2 v-if="phase2Status === 'completed'" class="h-3.5 w-3.5" />
          <CircleDot v-else class="h-3.5 w-3.5" />
        </span>

        <div class="rounded-xl border border-[#EAEAEA] bg-white transition hover:border-[#CCCCCC]">
          <button
            type="button"
            @click="togglePhase(2)"
            class="flex w-full items-center justify-between gap-4 p-4 text-left"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                  Week 1–2 · Dec 4–9
                </span>
                <span
                  :class="[
                    'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                    phase2Status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700',
                  ]"
                >
                  {{ phase2Status.replace('_', ' ') }}
                </span>
              </div>
              <h2 class="mt-1 text-sm font-semibold text-[#0A0A0A]">
                2. Sample Skid &amp; Bench Validation
              </h2>
              <p class="mt-0.5 truncate font-mono-tabular text-xs text-[#666666]">
                500-box sample skid {{ state.pilot.sample_skid_status.toLowerCase() }} ({{ state.pilot.sample_skid_eta }}) · {{ phase2Milestones.filter(m => m.status === 'passed').length }}/{{ phase2Milestones.length }} checks passed
              </p>
            </div>
            <ChevronUp v-if="expandedPhases[2]" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="expandedPhases[2]" class="border-t border-[#EAEAEA] bg-[#FAFAFA]/60 p-4 space-y-2.5 text-xs">
            <div class="flex items-center justify-between rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5">
              <div class="flex items-center gap-2.5">
                <Package class="h-4 w-4 text-emerald-600" />
                <div>
                  <p class="font-medium text-[#0A0A0A]">Sample Skid Delivery (500 boxes)</p>
                  <p class="font-mono-tabular text-[11px] text-[#666666]">Delivered {{ state.pilot.sample_skid_eta }}</p>
                </div>
              </div>
              <span class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                {{ state.pilot.sample_skid_status }}
              </span>
            </div>

            <div
              v-for="m in phase2Milestones"
              :key="m.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-medium text-[#0A0A0A]">{{ m.title }}</span>
                  <span class="rounded bg-[#FAFAFA] px-1.5 py-0.5 text-[10px] text-[#666666] ring-1 ring-[#EAEAEA]">
                    {{ m.owner_role }}
                  </span>
                </div>
                <p class="mt-0.5 font-mono-tabular text-[11px] text-[#666666]">{{ m.metric_note }}</p>
              </div>
              <button
                @click="cycleMilestone(m)"
                :class="[
                  'flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition',
                  m.status === 'passed'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : m.status === 'in_progress'
                    ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                    : 'bg-[#FAFAFA] text-[#666666] ring-1 ring-[#EAEAEA]',
                ]"
              >
                <CheckCircle2 v-if="m.status === 'passed'" class="h-3 w-3" />
                <CircleDot v-else-if="m.status === 'in_progress'" class="h-3 w-3" />
                <Clock v-else class="h-3 w-3" />
                <span class="capitalize">{{ m.status.replace('_', ' ') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- PHASE 3: Week 2–3 · Full Trial Truckload & Line Audit -->
      <div class="relative">
        <span
          :class="[
            'absolute -left-6 top-5 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-[#FAFAFA]',
            phase3Status === 'completed'
              ? 'bg-emerald-600 text-white'
              : 'bg-amber-500 text-white',
          ]"
        >
          <CheckCircle2 v-if="phase3Status === 'completed'" class="h-3.5 w-3.5" />
          <CircleDot v-else class="h-3.5 w-3.5" />
        </span>

        <div class="rounded-xl border border-[#EAEAEA] bg-white transition hover:border-[#CCCCCC]">
          <button
            type="button"
            @click="togglePhase(3)"
            class="flex w-full items-center justify-between gap-4 p-4 text-left"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                  Week 2–3 · Dec 12–16
                </span>
                <span
                  :class="[
                    'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                    phase3Status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700',
                  ]"
                >
                  {{ phase3Status.replace('_', ' ') }}
                </span>
              </div>
              <h2 class="mt-1 text-sm font-semibold text-[#0A0A0A]">
                3. Trial Truckload &amp; Pack-Line Audit
              </h2>
              <p class="mt-0.5 truncate font-mono-tabular text-xs text-[#666666]">
                {{ state.pilot.trial_load_qty.toLocaleString() }} boxes · {{ state.pilot.trial_load_status }} · ETA {{ state.pilot.trial_load_eta }}
              </p>
            </div>
            <ChevronUp v-if="expandedPhases[3]" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="expandedPhases[3]" class="border-t border-[#EAEAEA] bg-[#FAFAFA]/60 p-4 space-y-2.5 text-xs">
            <div class="flex items-center justify-between rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5">
              <div class="flex items-center gap-2.5">
                <Truck class="h-4 w-4 text-[#0A0A0A]" />
                <div>
                  <p class="font-medium text-[#0A0A0A]">Trial Truckload Dispatch ({{ state.pilot.trial_load_qty.toLocaleString() }} boxes)</p>
                  <p class="font-mono-tabular text-[11px] text-[#666666]">{{ state.pilot.trial_load_status }}</p>
                </div>
              </div>
              <span class="font-mono-tabular text-[11px] font-semibold text-[#0A0A0A]">
                ETA {{ state.pilot.trial_load_eta }}
              </span>
            </div>

            <div
              v-for="m in phase3Milestones"
              :key="m.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-white px-3.5 py-2.5"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-medium text-[#0A0A0A]">{{ m.title }}</span>
                  <span class="rounded bg-[#FAFAFA] px-1.5 py-0.5 text-[10px] text-[#666666] ring-1 ring-[#EAEAEA]">
                    {{ m.owner_role }}
                  </span>
                </div>
                <p class="mt-0.5 font-mono-tabular text-[11px] text-[#666666]">{{ m.metric_note }}</p>
              </div>
              <button
                @click="cycleMilestone(m)"
                :class="[
                  'flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition',
                  m.status === 'passed'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : m.status === 'in_progress'
                    ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                    : 'bg-[#FAFAFA] text-[#666666] ring-1 ring-[#EAEAEA]',
                ]"
              >
                <CheckCircle2 v-if="m.status === 'passed'" class="h-3 w-3" />
                <CircleDot v-else-if="m.status === 'in_progress'" class="h-3 w-3" />
                <Clock v-else class="h-3 w-3" />
                <span class="capitalize">{{ m.status.replace('_', ' ') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- PHASE 4: Week 4 · Stakeholder Sign-Off & Production Handoff -->
      <div class="relative">
        <span
          :class="[
            'absolute -left-6 top-5 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-[#FAFAFA]',
            phase4Status === 'completed'
              ? 'bg-emerald-600 text-white'
              : phase4Status === 'in_progress'
              ? 'bg-amber-500 text-white'
              : 'bg-[#E5E5E5] text-[#666666]',
          ]"
        >
          <CheckCircle2 v-if="phase4Status === 'completed'" class="h-3.5 w-3.5" />
          <Users v-else class="h-3.5 w-3.5" />
        </span>

        <div class="rounded-xl border border-[#EAEAEA] bg-white transition hover:border-[#CCCCCC]">
          <button
            type="button"
            @click="togglePhase(4)"
            class="flex w-full items-center justify-between gap-4 p-4 text-left"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                  Week 4 · Target Dec 18
                </span>
                <span
                  :class="[
                    'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                    phase4Status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700',
                  ]"
                >
                  {{ approvedSignoffsCount }}/{{ state.pilotSignoffs.length }} SIGNED OFF
                </span>
              </div>
              <h2 class="mt-1 text-sm font-semibold text-[#0A0A0A]">
                4. Stakeholder Sign-Off &amp; Production Handoff
              </h2>
              <p class="mt-0.5 truncate text-xs text-[#666666]">
                Executive Sponsor: {{ state.pilot.exec_sponsor }}
              </p>
            </div>
            <ChevronUp v-if="expandedPhases[4]" class="h-4 w-4 shrink-0 text-[#666666]" />
            <ChevronDown v-else class="h-4 w-4 shrink-0 text-[#666666]" />
          </button>

          <div v-if="expandedPhases[4]" class="border-t border-[#EAEAEA] bg-[#FAFAFA]/60 p-4 space-y-2.5 text-xs">
            <label
              v-for="s in state.pilotSignoffs"
              :key="s.id"
              class="flex cursor-pointer items-start gap-3 rounded-lg border border-[#EAEAEA] bg-white p-3 transition hover:border-[#CCCCCC]"
            >
              <input
                type="checkbox"
                :checked="s.approved === 1"
                @change="toggleSignoff(s.id, !s.approved)"
                class="mt-0.5 h-4 w-4 rounded border-[#CCCCCC] accent-emerald-600"
              />
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-[#0A0A0A]">{{ s.department }} · {{ s.lead_name }}</span>
                  <span v-if="s.approved" class="font-mono-tabular text-[10px] font-semibold text-emerald-600">
                    SIGNED {{ s.signed_at }}
                  </span>
                  <span v-else class="font-mono-tabular text-[10px] font-medium text-[#666666]">PENDING</span>
                </div>
                <p class="mt-0.5 text-[#666666]">{{ s.notes }}</p>
              </div>
            </label>
          </div>
        </div>
      </div>
    </div>

    <!-- Executive Readout Modal -->
    <div
      v-if="showReadoutModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
    >
      <div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#EAEAEA] bg-white p-6 shadow-xl">
        <div class="flex items-start justify-between border-b border-[#EAEAEA] pb-4">
          <div>
            <span class="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
              VP Supply Chain Executive Readout
            </span>
            <h3 class="mt-1.5 text-lg font-semibold text-[#0A0A0A]">
              {{ state.activeAccount?.name }} — Circular Corrugated Pilot Summary
            </h3>
            <p class="text-xs text-[#666666]">
              Prepared for {{ state.pilot.exec_sponsor }} · {{ state.activeAccount?.facility_label }}
            </p>
          </div>
          <button @click="showReadoutModal = false" class="rounded-md p-1 text-[#666666] hover:bg-[#FAFAFA] hover:text-[#0A0A0A] no-print">
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="mt-4 grid grid-cols-3 gap-3">
          <div class="rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3">
            <p class="text-[10px] font-medium uppercase text-[#666666]">Projected Savings</p>
            <p class="mt-1 font-mono-tabular text-xl font-semibold text-emerald-600">$94,200/yr</p>
          </div>
          <div class="rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3">
            <p class="text-[10px] font-medium uppercase text-[#666666]">Line Validation</p>
            <p class="mt-1 font-mono-tabular text-xl font-semibold text-[#0A0A0A]">
              {{ passedMilestonesCount }}/{{ totalMilestonesCount }} Passed
            </p>
          </div>
          <div class="rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3">
            <p class="text-[10px] font-medium uppercase text-[#666666]">CO₂ Avoided</p>
            <p class="mt-1 font-mono-tabular text-xl font-semibold text-emerald-600">42.5 tons/yr</p>
          </div>
        </div>

        <div class="mt-4 space-y-2 text-xs">
          <h4 class="font-semibold text-[#0A0A0A]">Line-Test Results</h4>
          <div
            v-for="m in state.pilotMilestones"
            :key="m.id"
            class="flex items-center justify-between rounded border border-[#EAEAEA] px-3 py-2"
          >
            <span class="font-medium text-[#0A0A0A]">{{ m.title }}</span>
            <span class="font-mono-tabular text-[#666666]">{{ m.metric_note }}</span>
          </div>
        </div>

        <div class="mt-5 flex justify-end gap-2 border-t border-[#EAEAEA] pt-4 no-print">
          <button
            @click="copyExecutiveReadout"
            class="flex items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3 py-2 text-xs font-medium text-[#0A0A0A] hover:bg-[#FAFAFA]"
          >
            <Copy class="h-3.5 w-3.5" />
            <span>Copy Summary</span>
          </button>
          <button
            @click="printReadout"
            class="flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#222222]"
          >
            <Printer class="h-3.5 w-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
