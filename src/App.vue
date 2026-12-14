<script setup>
import { onMounted } from 'vue'
import { useWorkspace } from './composables/useWorkspace'
import TopNav from './components/TopNav.vue'
import Stage1Plan from './components/Stage1Plan.vue'
import Stage2Pilot from './components/Stage2Pilot.vue'
import Stage3Manage from './components/Stage3Manage.vue'
import Stage4Impact from './components/Stage4Impact.vue'
import { CheckCircle2, AlertCircle } from 'lucide-vue-next'

const { state, activeStage, toast, fetchBootstrap } = useWorkspace()

onMounted(() => {
  fetchBootstrap('northstar-retail')
})
</script>

<template>
  <div class="min-h-screen bg-[#FAFAFA] text-[#0A0A0A]">
    <TopNav />

    <main class="mx-auto max-w-[1380px] px-6 py-5">
      <div v-if="state.loading" class="flex h-64 items-center justify-center">
        <div class="flex items-center gap-2.5 text-xs font-medium text-[#666666]">
          <div class="h-4 w-4 animate-spin rounded-full border-2 border-[#EAEAEA] border-t-[#0A0A0A]" />
          <span>Loading Rebox SQLite ERP workspace...</span>
        </div>
      </div>

      <template v-else>
        <Stage1Plan v-if="activeStage === 'plan'" />
        <Stage2Pilot v-else-if="activeStage === 'pilot'" />
        <Stage3Manage v-else-if="activeStage === 'manage'" />
        <Stage4Impact v-else-if="activeStage === 'impact'" />
      </template>
    </main>

    <!-- Toast Notification -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-if="toast"
        class="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-[#EAEAEA] bg-[#0A0A0A] px-3.5 py-2.5 text-xs font-medium text-white shadow-lg no-print"
      >
        <CheckCircle2 v-if="toast.type !== 'error'" class="h-4 w-4 text-emerald-400" />
        <AlertCircle v-else class="h-4 w-4 text-red-400" />
        <span>{{ toast.message }}</span>
      </div>
    </Transition>
  </div>
</template>
