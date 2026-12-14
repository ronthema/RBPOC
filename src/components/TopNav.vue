<script setup>
import { useWorkspace } from '../composables/useWorkspace'
import {
  Box,
  Calculator,
  ClipboardCheck,
  Truck,
  TrendingUp,
  RotateCcw,
  UserCheck,
  Building2,
  Recycle,
} from 'lucide-vue-next'

const { state, persona, activeStage, fetchBootstrap, resetDemo, setPersona } = useWorkspace()

const stages = [
  { id: 'plan', num: '01', label: 'Plan & Configure', sub: 'ROI & Tolerance', icon: Calculator },
  { id: 'pilot', num: '02', label: 'POC & Pilot', sub: 'Trial & Sign-off', icon: ClipboardCheck },
  { id: 'manage', num: '03', label: 'Manage & Reorder', sub: 'Live Ops & DCs', icon: Truck },
  { id: 'impact', num: '04', label: 'Impact & Expand', sub: 'ESG & Multi-DC', icon: TrendingUp },
]

function onAccountChange(e) {
  fetchBootstrap(e.target.value)
}
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-[#EAEAEA] bg-white/95 backdrop-blur-sm no-print">
    <!-- Top Utility Bar -->
    <div class="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-6 py-3">
      <!-- Brand + Account Selector -->
      <div class="flex items-center gap-4">
        <div class="flex items-center gap-2.5">
          <div class="flex h-8 w-8 items-center justify-center rounded-md bg-[#0A0A0A] text-white">
            <Box class="h-4 w-4 text-emerald-400" />
          </div>
          <div class="leading-tight">
            <div class="flex items-center gap-1.5">
              <span class="text-sm font-semibold tracking-tight text-[#0A0A0A]">Rebox</span>
              <span class="rounded border border-[#EAEAEA] bg-[#FAFAFA] px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-[#666666]">
                CIRCULAR OS
              </span>
            </div>
            <p class="text-[11px] text-[#666666]">Enterprise Corrugated Reuse</p>
          </div>
        </div>

        <div class="hidden h-5 w-px bg-[#EAEAEA] sm:block" />

        <!-- Account Switcher -->
        <div v-if="state.activeAccount" class="flex items-center gap-2">
          <Building2 class="h-3.5 w-3.5 text-[#666666]" />
          <select
            :value="state.activeAccount.id"
            @change="onAccountChange"
            class="rounded-md border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-1.5 text-xs font-medium text-[#0A0A0A] outline-none transition hover:border-[#CCCCCC] focus:border-[#0A0A0A]"
          >
            <option v-for="acc in state.accounts" :key="acc.id" :value="acc.id">
              {{ acc.name }} — {{ acc.facility_label }}
            </option>
          </select>
        </div>
      </div>

      <!-- Instant Persona Switcher + Reset -->
      <div class="flex items-center gap-2.5">
        <div class="flex items-center rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-0.5 text-xs">
          <button
            @click="setPersona('rep')"
            :class="[
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition',
              persona === 'rep'
                ? 'bg-white text-[#0A0A0A] shadow-xs ring-1 ring-[#EAEAEA]'
                : 'text-[#666666] hover:text-[#0A0A0A]',
            ]"
          >
            <UserCheck class="h-3.5 w-3.5" />
            <span>Rebox Rep</span>
          </button>
          <button
            @click="setPersona('buyer')"
            :class="[
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition',
              persona === 'buyer'
                ? 'bg-white text-[#0A0A0A] shadow-xs ring-1 ring-[#EAEAEA]'
                : 'text-[#666666] hover:text-[#0A0A0A]',
            ]"
          >
            <Building2 class="h-3.5 w-3.5" />
            <span>Enterprise Buyer</span>
          </button>
          <button
            @click="setPersona('supplier')"
            :class="[
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition',
              persona === 'supplier'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-[#666666] hover:text-[#0A0A0A]',
            ]"
          >
            <Recycle class="h-3.5 w-3.5" />
            <span>Supplier Mode</span>
          </button>
        </div>

        <button
          @click="resetDemo"
          title="Reset SQLite demo database"
          class="flex items-center gap-1.5 rounded-md border border-[#EAEAEA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#666666] transition hover:border-[#CCCCCC] hover:text-[#0A0A0A]"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          <span class="hidden md:inline">Reset DB</span>
        </button>
      </div>
    </div>

    <!-- Lifecycle Stepper Navigation -->
    <div class="border-t border-[#EAEAEA] bg-[#FAFAFA]/70">
      <div class="mx-auto grid max-w-[1380px] grid-cols-2 md:grid-cols-4">
        <button
          v-for="stage in stages"
          :key="stage.id"
          @click="activeStage = stage.id"
          :class="[
            'group relative flex items-center gap-3 border-b-2 px-5 py-2.5 text-left transition',
            activeStage === stage.id
              ? 'border-[#0A0A0A] bg-white text-[#0A0A0A]'
              : 'border-transparent text-[#666666] hover:bg-white/60 hover:text-[#0A0A0A]',
          ]"
        >
          <span
            :class="[
              'flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono-tabular text-[11px] font-semibold transition',
              activeStage === stage.id
                ? 'bg-[#0A0A0A] text-white'
                : 'border border-[#EAEAEA] bg-white text-[#666666] group-hover:border-[#CCCCCC]',
            ]"
          >
            {{ stage.num }}
          </span>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-xs font-semibold">{{ stage.label }}</span>
            </div>
            <p class="truncate text-[11px] text-[#666666]">{{ stage.sub }}</p>
          </div>
        </button>
      </div>
    </div>
  </header>
</template>
