import express from 'express'
import cors from 'cors'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getDb, resetAndSeedDb } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3001

app.use(cors())
app.use(express.json())

// Ensure DB is initialized on startup
getDb()

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, engine: 'node:sqlite' })
})

// Bootstrap full workspace state for an account
app.get('/api/bootstrap', (req, res) => {
  const db = getDb()
  const accounts = db.prepare('SELECT * FROM accounts ORDER BY name').all()
  const accountId = req.query.accountId || accounts[0]?.id || 'northstar-retail'
  const activeAccount = accounts.find((a) => a.id === accountId) || accounts[0]

  const dcs = db.prepare('SELECT * FROM dcs ORDER BY country, city').all()
  const skus = db.prepare('SELECT * FROM skus ORDER BY is_primary DESC, is_preapproved_sub DESC, unit_price_used ASC').all()
  const caseStudies = db.prepare('SELECT * FROM case_studies').all()

  const pilot = db.prepare('SELECT * FROM pilots WHERE account_id = ?').get(activeAccount.id)
  const pilotMilestones = pilot
    ? db.prepare('SELECT * FROM pilot_milestones WHERE pilot_id = ? ORDER BY step_order ASC').all(pilot.id)
    : []
  const pilotSignoffs = pilot
    ? db.prepare('SELECT * FROM pilot_signoffs WHERE pilot_id = ?').all(pilot.id)
    : []

  const orders = db
    .prepare('SELECT * FROM orders WHERE account_id = ? ORDER BY order_date DESC, id DESC')
    .all(activeAccount.id)
  const deliveries = db
    .prepare('SELECT * FROM deliveries WHERE account_id = ? ORDER BY scheduled_date ASC')
    .all(activeAccount.id)
  const supplierPickups = db
    .prepare('SELECT * FROM supplier_pickups ORDER BY pickup_date DESC, id DESC')
    .all()
  const quarterlyImpact = db
    .prepare('SELECT * FROM quarterly_impact WHERE account_id = ? ORDER BY id ASC')
    .all(activeAccount.id)

  res.json({
    accounts,
    activeAccount,
    dcs,
    skus,
    caseStudies,
    pilot,
    pilotMilestones,
    pilotSignoffs,
    orders,
    deliveries,
    supplierPickups,
    quarterlyImpact,
  })
})

// Update account configuration (Stage 1 specs, tolerance, DC, or lifecycle stage)
app.patch('/api/accounts/:id', (req, res) => {
  const db = getDb()
  const { id } = req.params
  const allowed = [
    'postal_code',
    'assigned_dc_id',
    'annual_volume',
    'target_l',
    'target_w',
    'target_h',
    'target_ect',
    'wall_type',
    'line_type',
    'tolerance_in',
    'total_network_dcs',
    'stage',
  ]
  const updates = []
  const values = []
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates.push(`${key} = ?`)
      values.push(req.body[key])
    }
  }
  if (updates.length === 0) {
    return res.status(400).json({ error: 'No valid fields provided' })
  }
  values.push(id)
  db.prepare(`UPDATE accounts SET ${updates.join(', ')} WHERE id = ?`).run(...values)
  const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id)
  res.json(updated)
})

// Update pilot spec & trial load fields (Stage 2)
app.patch('/api/pilots/:id', (req, res) => {
  const db = getDb()
  const { id } = req.params
  const allowed = [
    'primary_sku_code',
    'substitute_skus',
    'variance_rule',
    'sample_skid_status',
    'sample_skid_eta',
    'trial_load_qty',
    'trial_load_eta',
    'trial_load_status',
    'exec_sponsor',
  ]
  const updates = []
  const values = []
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates.push(`${key} = ?`)
      values.push(req.body[key])
    }
  }
  if (updates.length === 0) {
    return res.status(400).json({ error: 'No valid fields provided' })
  }
  values.push(id)
  db.prepare(`UPDATE pilots SET ${updates.join(', ')} WHERE id = ?`).run(...values)
  const row = db.prepare('SELECT * FROM pilots WHERE id = ?').get(id)
  res.json(row)
})

// Update pilot milestone status/note (Stage 2)
app.patch('/api/pilots/milestones/:id', (req, res) => {
  const db = getDb()
  const { id } = req.params
  const { status, metric_note } = req.body
  const today = new Date().toISOString().slice(0, 10)
  db.prepare(
    'UPDATE pilot_milestones SET status = COALESCE(?, status), metric_note = COALESCE(?, metric_note), updated_at = ? WHERE id = ?'
  ).run(status ?? null, metric_note ?? null, today, id)
  const row = db.prepare('SELECT * FROM pilot_milestones WHERE id = ?').get(id)
  res.json(row)
})

// Toggle stakeholder sign-off or update notes (Stage 2)
app.patch('/api/pilots/signoffs/:id', (req, res) => {
  const db = getDb()
  const { id } = req.params
  const { approved, notes } = req.body
  if (approved !== undefined) {
    const signedAt = approved ? new Date().toISOString().slice(0, 10) : null
    db.prepare(
      'UPDATE pilot_signoffs SET approved = ?, notes = COALESCE(?, notes), signed_at = ? WHERE id = ?'
    ).run(approved ? 1 : 0, notes ?? null, signedAt, id)
  } else if (notes !== undefined) {
    db.prepare('UPDATE pilot_signoffs SET notes = ? WHERE id = ?').run(notes, id)
  }
  const row = db.prepare('SELECT * FROM pilot_signoffs WHERE id = ?').get(id)
  res.json(row)
})

// Create a production order & auto-schedule delivery (Stage 3)
app.post('/api/orders', (req, res) => {
  const db = getDb()
  const { account_id, sku_code, qty, delivery_mode = 'Drop-Trailer Swap' } = req.body
  const sku = db.prepare('SELECT * FROM skus WHERE sku_code = ?').get(sku_code)
  if (!sku) return res.status(404).json({ error: 'SKU not found' })

  const orderQty = Math.max(500, Number(qty) || 5000)
  const totalAmount = Number((orderQty * sku.unit_price_used).toFixed(2))
  const id = `ord-${Date.now()}`
  const randCode = Math.floor(10000 + Math.random() * 89999)
  const poNumber = `PO-RBX-${randCode}`
  const bolNumber = `BOL-YYZ-${randCode}`
  const today = new Date().toISOString().slice(0, 10)

  db.prepare(`
    INSERT INTO orders (id, account_id, po_number, sku_code, sku_name, qty, unit_price, total_amount, dc_id, status, order_date, delivery_mode, bol_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?, ?)
  `).run(id, account_id, poNumber, sku.sku_code, sku.name, orderQty, sku.unit_price_used, totalAmount, sku.dc_id, today, delivery_mode, bolNumber)

  // Decrement stock in stand-in ERP DB
  db.prepare('UPDATE skus SET stock_qty = MAX(0, stock_qty - ?) WHERE sku_code = ?').run(orderQty, sku.sku_code)

  // Auto-create delivery schedule slot
  const dc = db.prepare('SELECT * FROM dcs WHERE id = ?').get(sku.dc_id)
  const delDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  const delId = `del-${Date.now()}`
  const pallets = Math.max(1, Math.round(orderQty / 700))
  db.prepare(`
    INSERT INTO deliveries (id, account_id, trailer_id, type, scheduled_date, window_slot, dc_name, pallet_count, status, bol_number)
    VALUES (?, ?, ?, ?, ?, '09:00 – 11:00 EST', ?, ?, 'Scheduled', ?)
  `).run(delId, account_id, `TRL-RBX-${Math.floor(400 + Math.random() * 599)}`, delivery_mode, delDate, dc ? `${dc.name} (${dc.code})` : 'Regional Hub', pallets, bolNumber)

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id)
  const delivery = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(delId)
  const updatedSku = db.prepare('SELECT * FROM skus WHERE sku_code = ?').get(sku_code)
  res.status(201).json({ order, delivery, sku: updatedSku })
})

// Schedule a standalone delivery/pickup slot (Stage 3)
app.post('/api/deliveries', (req, res) => {
  const db = getDb()
  const { account_id, type, scheduled_date, window_slot, dc_name, pallet_count } = req.body
  const id = `del-${Date.now()}`
  const rand = Math.floor(400 + Math.random() * 599)
  const trailerId = type === 'Customer Pickup' ? `CUST-PU-${rand}` : `TRL-RBX-${rand}`
  const bolNumber = `BOL-YYZ-${Math.floor(10000 + Math.random() * 89999)}`
  db.prepare(`
    INSERT INTO deliveries (id, account_id, trailer_id, type, scheduled_date, window_slot, dc_name, pallet_count, status, bol_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?)
  `).run(id, account_id, trailerId, type, scheduled_date, window_slot, dc_name, Number(pallet_count) || 20, bolNumber)
  const created = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(id)
  res.status(201).json(created)
})

// Create a Supplier Pickup request (Two-Sided Supplier Mode)
app.post('/api/supplier-pickups', (req, res) => {
  const db = getDb()
  const {
    partner_name,
    facility_city,
    bale_or_pallet_count,
    estimated_tons,
    box_grade,
    pickup_date,
  } = req.body
  const tons = Number(estimated_tons) || 18.0
  const occIndex = 95
  const reboxRebate = box_grade.includes('Double-Wall') ? 175 : 165
  const totalRebate = Number((tons * reboxRebate).toFixed(2))
  const id = `sup-${Date.now()}`
  const trailerId = `DROP-53-${Math.floor(700 + Math.random() * 299)}`

  db.prepare(`
    INSERT INTO supplier_pickups (
      id, partner_name, facility_city, trailer_id, bale_or_pallet_count,
      estimated_tons, box_grade, occ_index_per_ton, rebox_rebate_per_ton,
      total_rebate_usd, pickup_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Drop-Trailer Requested')
  `).run(
    id,
    partner_name || 'Partner Manufacturing Facility',
    facility_city || 'Mississauga, ON',
    trailerId,
    Number(bale_or_pallet_count) || 24,
    tons,
    box_grade || 'Flattened 19×15×10 Clean RSC (Palletized)',
    occIndex,
    reboxRebate,
    totalRebate,
    pickup_date || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  )
  const created = db.prepare('SELECT * FROM supplier_pickups WHERE id = ?').get(id)
  res.status(201).json(created)
})

// Reset demo database
app.post('/api/reset', (_req, res) => {
  resetAndSeedDb()
  res.json({ ok: true })
})

// Serve built frontend if present (for single-command production start)
const distDir = path.join(__dirname, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next()
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log(`Rebox ERP API listening on http://localhost:${PORT}`)
})
