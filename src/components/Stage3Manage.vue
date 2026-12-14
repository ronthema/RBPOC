<script setup>
import { ref, computed, watch } from 'vue'
import { useWorkspace } from '../composables/useWorkspace'
import {
  Package,
  Truck,
  Recycle,
  Plus,
  FileDown,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  DollarSign,
  X,
  ArrowUpRight,
} from 'lucide-vue-next'

const {
  state,
  persona,
  assignedDc,
  createOrder,
  createDelivery,
  createSupplierPickup,
  showToast,
} = useWorkspace()

const activeTab = ref(persona.value === 'supplier' ? 'supplier' : 'buyer')

watch(persona, (p) => {
  if (p === 'supplier') activeTab.value = 'supplier'
  else activeTab.value = 'buyer'
})

// Order Modal / Quick Reorder
const orderQty = ref(10000)
const orderDeliveryMode = ref('Drop-Trailer Swap')
const orderingSku = ref(null)

// Schedule Delivery Form
const showScheduleForm = ref(false)
const deliveryForm = ref({
  type: 'Drop-Trailer Swap',
  scheduled_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
  window_slot: '09:00 – 11:00 EST',
  pallet_count: 24,
})

// BOL Modal
const activeBol = ref(null)

// Supplier Pickup Form
const supplierForm = ref({
  partner_name: 'NorthStar Mississauga Return Dock',
  facility_city: 'Mississauga, ON',
  bale_or_pallet_count: 26,
  estimated_tons: 18.5,
  box_grade: 'Flattened 19×15×10 Clean RSC (Palletized)',
  pickup_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
})

const contractedSkus = computed(() => {
  const acc = state.value.activeAccount
  if (!acc) return []
  const tol = acc.tolerance_in || 2
  return state.value.skus.filter((s) => {
    if (s.category === 'Gaylord Bulk Bin') return true
    return (
      Math.abs(s.length_in - acc.target_l) <= tol &&
      Math.abs(s.width_in - acc.target_w) <= tol &&
      Math.abs(s.height_in - acc.target_h) <= tol
    )
  })
})

const totalSupplierTons = computed(() =>
  state.value.supplierPickups.reduce((sum, p) => sum + Number(p.estimated_tons || 0), 0).toFixed(1)
)
const totalSupplierRebates = computed(() =>
  state.value.supplierPickups.reduce((sum, p) => sum + Number(p.total_rebate_usd || 0), 0)
)

const estimatedRebatePreview = computed(() => {
  const rate = supplierForm.value.box_grade.includes('Double-Wall') ? 175 : 165
  const occ = 95
  const tons = Number(supplierForm.value.estimated_tons) || 0
  return {
    rate,
    occ,
    total: Math.round(tons * rate),
    liftOverOcc: Math.round(tons * (rate - occ)),
  }
})

async function submitQuickOrder(sku) {
  if (!state.value.activeAccount) return
  orderingSku.value = sku.sku_code
  try {
    await createOrder({
      account_id: state.value.activeAccount.id,
      sku_code: sku.sku_code,
      qty: orderQty.value,
      delivery_mode: orderDeliveryMode.value,
    })
  } finally {
    orderingSku.value = null
  }
}

async function submitDelivery() {
  if (!state.value.activeAccount) return
  await createDelivery({
    account_id: state.value.activeAccount.id,
    ...deliveryForm.value,
    dc_name: assignedDc.value ? `${assignedDc.value.name} (${assignedDc.value.code})` : 'Regional Hub',
  })
  showScheduleForm.value = false
}

async function submitSupplierPickup() {
  await createSupplierPickup(supplierForm.value)
}

function downloadBol(bolNumber, subtitle) {
  const content = [
    `REBOX CIRCULAR PACKAGING — BILL OF LADING & PACKING SLIP`,
    `==========================================================`,
    `BOL Number: ${bolNumber}`,
    `Account: ${state.value.activeAccount?.name} (${state.value.activeAccount?.facility_label})`,
    `Origin Hub: ${assignedDc.value?.name} (${assignedDc.value?.code})`,
    `Details: ${subtitle}`,
    `Generated: ${new Date().toISOString()}`,
    `ISO-14040 Circular Chain-of-Custody Verified`,
  ].join('\n')
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${bolNumber}.txt`
  a.click()
  URL.revokeObjectURL(url)
  showToast(`Downloaded ${bolNumber}.txt`)
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header + Buyer/Supplier Mode Toggle -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="flex items-center gap-2">
          <span class="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            STAGE 03 · MANAGE &amp; REORDER
          </span>
          <span v-if="assignedDc" class="font-mono-tabular text-[11px] text-[#666666]">
            Assigned Hub: {{ assignedDc.name }} ({{ assignedDc.code }})
          </span>
        </div>
        <h1 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0A0A]">
          {{ activeTab === 'buyer' ? 'Live Operations, Drop-Trailer & SKU Portal' : 'Two-Sided Supplier Portal (Sell Boxes Back)' }}
        </h1>
        <p class="mt-0.5 text-sm text-[#666666]">
          {{
            activeTab === 'buyer'
              ? 'One-click regional reorders, automatic pre-approved substitutes, and drop-trailer scheduling.'
              : 'Request drop-trailer pickups for flattened once-used corrugated and earn flat-rate rebates above OCC scrap.'
          }}
        </p>
      </div>

      <!-- Sub-tab Switcher -->
      <div class="flex items-center rounded-lg border border-[#EAEAEA] bg-white p-1 text-xs">
        <button
          @click="activeTab = 'buyer'"
          :class="[
            'flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition',
            activeTab === 'buyer'
              ? 'bg-[#0A0A0A] text-white'
              : 'text-[#666666] hover:text-[#0A0A0A]',
          ]"
        >
          <Package class="h-3.5 w-3.5" />
          <span>Buyer Operations</span>
        </button>
        <button
          @click="activeTab = 'supplier'"
          :class="[
            'flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition',
            activeTab === 'supplier'
              ? 'bg-emerald-600 text-white'
              : 'text-[#666666] hover:text-[#0A0A0A]',
          ]"
        >
          <Recycle class="h-3.5 w-3.5" />
          <span>Supplier Mode (Sell Back)</span>
        </button>
      </div>
    </div>

    <!-- ==================== BUYER OPERATIONS TAB ==================== -->
    <template v-if="activeTab === 'buyer'">
      <!-- Regional Inventory & Pre-Approved Substitutes -->
      <div class="rounded-xl border border-[#EAEAEA] bg-white p-5">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-[#0A0A0A]">Contracted SKUs &amp; Pre-Approved Substitutes</h2>
            <p class="text-xs text-[#666666]">
              Live stock at {{ assignedDc?.city }} &amp; nearby hubs. Automatic fallback active if primary dips below 20,000 units.
            </p>
          </div>
          <div class="flex items-center gap-2 text-xs">
            <label class="text-[#666666]">Quick Reorder Qty:</label>
            <select
              v-model.number="orderQty"
              class="rounded-md border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-1 font-mono-tabular font-medium text-[#0A0A0A] outline-none"
            >
              <option :value="5000">5,000 boxes</option>
              <option :value="10000">10,000 boxes</option>
              <option :value="18000">18,000 (Full TL)</option>
            </select>
            <select
              v-model="orderDeliveryMode"
              class="rounded-md border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-1 font-medium text-[#0A0A0A] outline-none"
            >
              <option>Drop-Trailer Swap</option>
              <option>Live Unload</option>
              <option>Customer Pickup</option>
            </select>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-[#EAEAEA] text-[11px] font-medium uppercase tracking-wider text-[#666666]">
                <th class="pb-2.5 pr-3">SKU / Role</th>
                <th class="pb-2.5 pr-3">Dimensions</th>
                <th class="pb-2.5 pr-3">Spec</th>
                <th class="pb-2.5 pr-3 text-right">DC Stock</th>
                <th class="pb-2.5 pr-3 text-right">Contract Price</th>
                <th class="pb-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#EAEAEA]">
              <tr v-for="sku in contractedSkus" :key="sku.id" class="hover:bg-[#FAFAFA]">
                <td class="py-3 pr-3">
                  <div class="flex items-center gap-2">
                    <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ sku.sku_code }}</span>
                    <span
                      v-if="sku.is_primary"
                      class="rounded bg-[#0A0A0A] px-1.5 py-0.5 text-[10px] font-semibold text-white"
                    >
                      PRIMARY
                    </span>
                    <span
                      v-else-if="sku.is_preapproved_sub"
                      class="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                    >
                      PRE-APPROVED SUB
                    </span>
                    <span
                      v-else-if="sku.category === 'Gaylord Bulk Bin'"
                      class="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                    >
                      GAYLORD ADD-ON
                    </span>
                  </div>
                  <div class="mt-0.5 text-[11px] text-[#666666]">{{ sku.name }}</div>
                </td>
                <td class="py-3 pr-3 font-mono-tabular text-[#0A0A0A]">
                  {{ sku.length_in }}×{{ sku.width_in }}×{{ sku.height_in }}″
                </td>
                <td class="py-3 pr-3 text-[#666666]">{{ sku.ect }} ECT · {{ sku.wall_type }}</td>
                <td class="py-3 pr-3 text-right font-mono-tabular">
                  <span
                    :class="sku.stock_qty < 20000 ? 'font-semibold text-amber-600' : 'font-medium text-[#0A0A0A]'"
                  >
                    {{ sku.stock_qty.toLocaleString() }}
                  </span>
                  <div v-if="sku.stock_qty < 20000" class="flex items-center justify-end gap-1 text-[10px] text-amber-600">
                    <AlertTriangle class="h-3 w-3" />
                    <span>Fallback ready</span>
                  </div>
                </td>
                <td class="py-3 pr-3 text-right font-mono-tabular">
                  <span class="font-semibold text-emerald-600">${{ sku.unit_price_used.toFixed(2) }}</span>
                  <span class="ml-1 text-[10px] text-[#999999] line-through">${{ sku.unit_price_new.toFixed(2) }}</span>
                </td>
                <td class="py-3 text-right">
                  <button
                    @click="submitQuickOrder(sku)"
                    :disabled="orderingSku === sku.sku_code"
                    class="inline-flex items-center gap-1 rounded-md bg-[#0A0A0A] px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#222222] disabled:opacity-50"
                  >
                    <Plus class="h-3 w-3" />
                    <span>{{ orderingSku === sku.sku_code ? 'Ordering...' : '1-Click Reorder' }}</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Bottom Grid: Drop-Trailer & Delivery Schedule + Recent POs -->
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Drop-Trailer & Delivery Schedule -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white p-5 lg:col-span-6">
          <div class="mb-4 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Calendar class="h-4 w-4 text-[#0A0A0A]" />
              <h2 class="text-sm font-semibold text-[#0A0A0A]">Drop-Trailer &amp; Delivery Schedule</h2>
            </div>
            <button
              @click="showScheduleForm = !showScheduleForm"
              class="flex items-center gap-1 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-1 text-xs font-medium text-[#0A0A0A] hover:bg-white"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>Schedule Slot</span>
            </button>
          </div>

          <!-- Inline Schedule Form -->
          <div v-if="showScheduleForm" class="mb-4 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3.5 text-xs">
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] text-[#666666]">Delivery Mode</label>
                <select v-model="deliveryForm.type" class="mt-1 w-full rounded border border-[#EAEAEA] bg-white px-2 py-1.5">
                  <option>Drop-Trailer Swap</option>
                  <option>Live Unload</option>
                  <option>Customer Pickup</option>
                </select>
              </div>
              <div>
                <label class="block text-[11px] text-[#666666]">Date</label>
                <input v-model="deliveryForm.scheduled_date" type="date" class="mt-1 w-full rounded border border-[#EAEAEA] bg-white px-2 py-1.5 font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] text-[#666666]">Dock Window</label>
                <select v-model="deliveryForm.window_slot" class="mt-1 w-full rounded border border-[#EAEAEA] bg-white px-2 py-1.5">
                  <option>08:00 – 10:00 EST</option>
                  <option>09:00 – 11:00 EST</option>
                  <option>13:30 – 15:00 EST</option>
                </select>
              </div>
              <div>
                <label class="block text-[11px] text-[#666666]">Pallets</label>
                <input v-model.number="deliveryForm.pallet_count" type="number" min="1" max="30" class="mt-1 w-full rounded border border-[#EAEAEA] bg-white px-2 py-1.5 font-mono-tabular" />
              </div>
            </div>
            <div class="mt-3 flex justify-end gap-2">
              <button @click="showScheduleForm = false" class="px-2.5 py-1 text-[#666666]">Cancel</button>
              <button @click="submitDelivery" class="rounded bg-[#0A0A0A] px-3 py-1 font-medium text-white">Confirm Slot</button>
            </div>
          </div>

          <div class="space-y-2.5">
            <div
              v-for="del in state.deliveries"
              :key="del.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3 text-xs"
            >
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ del.trailer_id }}</span>
                  <span class="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#0A0A0A] ring-1 ring-[#EAEAEA]">
                    {{ del.type }}
                  </span>
                  <span class="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {{ del.status }}
                  </span>
                </div>
                <p class="mt-1 font-mono-tabular text-[11px] text-[#666666]">
                  {{ del.scheduled_date }} · {{ del.window_slot }} · {{ del.pallet_count }} pallets
                </p>
              </div>

              <button
                @click="downloadBol(del.bol_number, `${del.type} · ${del.trailer_id} · ${del.pallet_count} pallets`)"
                class="flex items-center gap-1 rounded border border-[#EAEAEA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] hover:border-[#CCCCCC]"
              >
                <FileDown class="h-3 w-3" />
                <span>BOL</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Recent Purchase Orders -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white p-5 lg:col-span-6">
          <div class="mb-4 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Truck class="h-4 w-4 text-[#0A0A0A]" />
              <h2 class="text-sm font-semibold text-[#0A0A0A]">Recent Production Orders</h2>
            </div>
            <span class="font-mono-tabular text-[11px] text-[#666666]">{{ state.orders.length }} POs</span>
          </div>

          <div class="space-y-2.5">
            <div
              v-for="ord in state.orders"
              :key="ord.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3 text-xs"
            >
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ ord.po_number }}</span>
                  <span class="font-mono-tabular text-[#666666]">{{ ord.sku_code }}</span>
                  <span
                    :class="[
                      'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                      ord.status === 'Delivered'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700',
                    ]"
                  >
                    {{ ord.status }}
                  </span>
                </div>
                <p class="mt-1 font-mono-tabular text-[11px] text-[#666666]">
                  {{ ord.qty.toLocaleString() }} boxes @ ${{ ord.unit_price.toFixed(2) }} · {{ ord.order_date }}
                </p>
              </div>
              <div class="flex items-center gap-3">
                <span class="font-mono-tabular text-sm font-semibold text-[#0A0A0A]">
                  ${{ ord.total_amount.toLocaleString() }}
                </span>
                <button
                  @click="downloadBol(ord.bol_number, `${ord.po_number} · ${ord.sku_code} · ${ord.qty} boxes`)"
                  class="rounded border border-[#EAEAEA] bg-white p-1.5 text-[#666666] hover:text-[#0A0A0A]"
                  title="Download Packing Slip & BOL"
                >
                  <FileDown class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- ==================== SUPPLIER MODE TAB ==================== -->
    <template v-else>
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Request Drop-Trailer Pickup Form -->
        <div class="rounded-xl border border-[#EAEAEA] bg-white p-5 lg:col-span-5">
          <div class="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
            <div class="flex items-center gap-2">
              <Recycle class="h-4 w-4 text-emerald-600" />
              <h2 class="text-sm font-semibold text-[#0A0A0A]">Request Drop-Trailer Pickup</h2>
            </div>
            <span class="rounded bg-emerald-50 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-emerald-700">
              +${{ estimatedRebatePreview.rate - estimatedRebatePreview.occ }}/ton vs OCC
            </span>
          </div>

          <div class="mt-4 space-y-3 text-xs">
            <div>
              <label class="block text-[11px] font-medium text-[#666666]">Manufacturing / Return Facility</label>
              <input
                v-model="supplierForm.partner_name"
                class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
              />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">City / Region</label>
                <input
                  v-model="supplierForm.facility_city"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Target Pickup Date</label>
                <input
                  v-model="supplierForm.pickup_date"
                  type="date"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-medium text-[#666666]">Flattened Box Grade</label>
              <select
                v-model="supplierForm.box_grade"
                class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
              >
                <option>Flattened 19×15×10 Clean RSC (Palletized)</option>
                <option>Flattened 16×12×10 Double-Wall</option>
                <option>Mixed Once-Used Gaylords &amp; RSCs</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Pallet / Bale Count</label>
                <input
                  v-model.number="supplierForm.bale_or_pallet_count"
                  type="number"
                  min="4"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
              <div>
                <label class="block text-[11px] font-medium text-[#666666]">Estimated Tonnage</label>
                <input
                  v-model.number="supplierForm.estimated_tons"
                  type="number"
                  step="0.5"
                  min="1"
                  class="mt-1 w-full rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] px-3 py-2 font-mono-tabular text-[#0A0A0A] outline-none focus:border-[#0A0A0A] focus:bg-white"
                />
              </div>
            </div>

            <!-- Live Rebate Preview -->
            <div class="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-medium text-emerald-900">Guaranteed Flat-Rate Rebate</span>
                <span class="font-mono-tabular text-base font-semibold text-emerald-700">
                  ${{ estimatedRebatePreview.total.toLocaleString() }}
                </span>
              </div>
              <p class="mt-1 font-mono-tabular text-[11px] text-emerald-800">
                ${{ estimatedRebatePreview.rate }}/ton vs. ${{ estimatedRebatePreview.occ }}/ton OCC scrap (+${{ estimatedRebatePreview.liftOverOcc }} net lift)
              </p>
            </div>

            <button
              @click="submitSupplierPickup"
              class="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <Truck class="h-4 w-4" />
              <span>Dispatch 53′ Drop-Trailer</span>
            </button>
          </div>
        </div>

        <!-- Supplier Pickups & Diverted Tonnage -->
        <div class="space-y-5 lg:col-span-7">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
              <p class="text-[11px] font-medium uppercase tracking-wider text-[#666666]">Diverted Tonnage</p>
              <p class="mt-1 font-mono-tabular text-2xl font-semibold text-[#0A0A0A]">
                {{ totalSupplierTons }} <span class="text-xs font-normal text-[#666666]">tons</span>
              </p>
            </div>
            <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
              <p class="text-[11px] font-medium uppercase tracking-wider text-[#666666]">Rebates Earned</p>
              <p class="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-600">
                ${{ totalSupplierRebates.toLocaleString() }}
              </p>
            </div>
            <div class="rounded-xl border border-[#EAEAEA] bg-white p-4">
              <p class="text-[11px] font-medium uppercase tracking-wider text-[#666666]">Rebox vs. OCC Lift</p>
              <p class="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-600">+74%</p>
            </div>
          </div>

          <div class="rounded-xl border border-[#EAEAEA] bg-white p-5">
            <h2 class="mb-3 text-sm font-semibold text-[#0A0A0A]">Active &amp; Credited Supplier Trailers</h2>
            <div class="space-y-2.5">
              <div
                v-for="sp in state.supplierPickups"
                :key="sp.id"
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] p-3.5 text-xs"
              >
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono-tabular font-semibold text-[#0A0A0A]">{{ sp.trailer_id }}</span>
                    <span class="font-medium text-[#0A0A0A]">{{ sp.partner_name }}</span>
                    <span class="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                      {{ sp.status }}
                    </span>
                  </div>
                  <p class="mt-1 text-[11px] text-[#666666]">
                    {{ sp.box_grade }} · {{ sp.bale_or_pallet_count }} pallets ({{ sp.estimated_tons }} tons) · {{ sp.pickup_date }}
                  </p>
                </div>
                <div class="text-right font-mono-tabular">
                  <div class="text-sm font-semibold text-emerald-600">+${{ sp.total_rebate_usd.toLocaleString() }}</div>
                  <div class="text-[10px] text-[#666666]">${{ sp.rebox_rebate_per_ton }}/ton (OCC ${{ sp.occ_index_per_ton }})</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
