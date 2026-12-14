import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'rebox.db')

let db

export function getDb() {
  if (!db) {
    db = new DatabaseSync(DB_PATH)
    db.exec('PRAGMA journal_mode = WAL;')
    db.exec('PRAGMA foreign_keys = ON;')
    initSchema(db)
    seedIfEmpty(db)
  }
  return db
}

function initSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      facility_label TEXT NOT NULL,
      industry TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      assigned_dc_id TEXT NOT NULL,
      annual_volume INTEGER NOT NULL,
      target_l REAL NOT NULL,
      target_w REAL NOT NULL,
      target_h REAL NOT NULL,
      target_ect INTEGER NOT NULL,
      wall_type TEXT NOT NULL,
      line_type TEXT NOT NULL,
      tolerance_in INTEGER NOT NULL DEFAULT 2,
      total_network_dcs INTEGER NOT NULL DEFAULT 14,
      rep_name TEXT NOT NULL,
      champion_name TEXT NOT NULL,
      champion_title TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'plan'
    );

    CREATE TABLE IF NOT EXISTS dcs (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      region TEXT NOT NULL,
      country TEXT NOT NULL,
      postal_prefix TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      active_skus_count INTEGER NOT NULL,
      base_freight_per_pallet REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skus (
      id TEXT PRIMARY KEY,
      sku_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      length_in REAL NOT NULL,
      width_in REAL NOT NULL,
      height_in REAL NOT NULL,
      ect INTEGER NOT NULL,
      wall_type TEXT NOT NULL,
      line_fit TEXT NOT NULL,
      grade TEXT NOT NULL,
      unit_price_used REAL NOT NULL,
      unit_price_new REAL NOT NULL,
      stock_qty INTEGER NOT NULL,
      dc_id TEXT NOT NULL,
      category TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      is_preapproved_sub INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS case_studies (
      id TEXT PRIMARY KEY,
      industry TEXT NOT NULL,
      company_alias TEXT NOT NULL,
      region TEXT NOT NULL,
      annual_boxes INTEGER NOT NULL,
      savings_pct INTEGER NOT NULL,
      annual_savings_usd INTEGER NOT NULL,
      co2_tons REAL NOT NULL,
      pilot_days INTEGER NOT NULL,
      quote TEXT NOT NULL,
      line_type TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pilots (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      primary_sku_code TEXT NOT NULL,
      substitute_skus TEXT NOT NULL,
      variance_rule TEXT NOT NULL,
      sample_skid_status TEXT NOT NULL,
      sample_skid_eta TEXT NOT NULL,
      trial_load_qty INTEGER NOT NULL,
      trial_load_eta TEXT NOT NULL,
      trial_load_status TEXT NOT NULL,
      exec_sponsor TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pilot_milestones (
      id TEXT PRIMARY KEY,
      pilot_id TEXT NOT NULL,
      step_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      owner_role TEXT NOT NULL,
      status TEXT NOT NULL,
      metric_note TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (pilot_id) REFERENCES pilots(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pilot_signoffs (
      id TEXT PRIMARY KEY,
      pilot_id TEXT NOT NULL,
      department TEXT NOT NULL,
      lead_name TEXT NOT NULL,
      approved INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL,
      signed_at TEXT,
      FOREIGN KEY (pilot_id) REFERENCES pilots(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      po_number TEXT NOT NULL,
      sku_code TEXT NOT NULL,
      sku_name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      total_amount REAL NOT NULL,
      dc_id TEXT NOT NULL,
      status TEXT NOT NULL,
      order_date TEXT NOT NULL,
      delivery_mode TEXT NOT NULL,
      bol_number TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      trailer_id TEXT NOT NULL,
      type TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      window_slot TEXT NOT NULL,
      dc_name TEXT NOT NULL,
      pallet_count INTEGER NOT NULL,
      status TEXT NOT NULL,
      bol_number TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS supplier_pickups (
      id TEXT PRIMARY KEY,
      partner_name TEXT NOT NULL,
      facility_city TEXT NOT NULL,
      trailer_id TEXT NOT NULL,
      bale_or_pallet_count INTEGER NOT NULL,
      estimated_tons REAL NOT NULL,
      box_grade TEXT NOT NULL,
      occ_index_per_ton REAL NOT NULL,
      rebox_rebate_per_ton REAL NOT NULL,
      total_rebate_usd REAL NOT NULL,
      pickup_date TEXT NOT NULL,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quarterly_impact (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      quarter TEXT NOT NULL,
      boxes_reused INTEGER NOT NULL,
      dollars_saved INTEGER NOT NULL,
      co2_tons_avoided REAL NOT NULL,
      water_gal_saved INTEGER NOT NULL,
      landfill_tons_diverted REAL NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );
  `)
}

export function resetAndSeedDb() {
  const database = getDb()
  database.exec(`
    DELETE FROM quarterly_impact;
    DELETE FROM supplier_pickups;
    DELETE FROM deliveries;
    DELETE FROM orders;
    DELETE FROM pilot_signoffs;
    DELETE FROM pilot_milestones;
    DELETE FROM pilots;
    DELETE FROM case_studies;
    DELETE FROM skus;
    DELETE FROM dcs;
    DELETE FROM accounts;
  `)
  seedAll(database)
}

function seedIfEmpty(database) {
  const row = database.prepare('SELECT COUNT(*) as cnt FROM accounts').get()
  if (row.cnt === 0) {
    seedAll(database)
  }
}

function seedAll(database) {
  // 1. Seed 36 Regional Rebox DCs across North America
  const dcs = [
    ['dc-mississauga', 'YYZ-1', 'Mississauga Regional Hub', 'Mississauga', 'ON', 'CA', 'L5T', 43.65, -79.64, 482, 145],
    ['dc-brampton', 'YYZ-2', 'Brampton Fulfillment DC', 'Brampton', 'ON', 'CA', 'L6T', 43.73, -79.76, 418, 155],
    ['dc-toronto-e', 'YYZ-3', 'Scarborough East DC', 'Toronto', 'ON', 'CA', 'M1B', 43.80, -79.22, 365, 175],
    ['dc-hamilton', 'YHM-1', 'Hamilton Gateway DC', 'Hamilton', 'ON', 'CA', 'L8E', 43.24, -79.75, 290, 190],
    ['dc-montreal', 'YUL-1', 'Montreal Logistics Park', 'Montreal', 'QC', 'CA', 'H4T', 45.49, -73.69, 390, 260],
    ['dc-vancouver', 'YVR-1', 'Delta / Vancouver DC', 'Vancouver', 'BC', 'CA', 'V4G', 49.14, -123.02, 340, 310],
    ['dc-calgary', 'YYC-1', 'Calgary Foothills DC', 'Calgary', 'AB', 'CA', 'T2C', 50.98, -113.98, 275, 290],
    ['dc-chicago', 'ORD-1', 'Chicago Elk Grove Hub', 'Chicago', 'IL', 'US', '600', 42.00, -87.97, 512, 220],
    ['dc-columbus', 'CMH-1', 'Columbus Rickenbacker DC', 'Columbus', 'OH', 'US', '432', 39.82, -82.93, 468, 195],
    ['dc-newark', 'EWR-1', 'Newark Portside DC', 'Newark', 'NJ', 'US', '071', 40.71, -74.16, 495, 230],
    ['dc-allentown', 'ABE-1', 'Lehigh Valley Hub', 'Allentown', 'PA', 'US', '181', 40.60, -75.49, 440, 215],
    ['dc-dallas', 'DFW-1', 'Dallas-Fort Worth Hub', 'Dallas', 'TX', 'US', '752', 32.81, -96.87, 488, 240],
    ['dc-houston', 'IAH-1', 'Houston Ship Channel DC', 'Houston', 'TX', 'US', '770', 29.76, -95.27, 372, 255],
    ['dc-atlanta', 'ATL-1', 'Atlanta Southport DC', 'Atlanta', 'GA', 'US', '303', 33.63, -84.42, 460, 235],
    ['dc-charlotte', 'CLT-1', 'Charlotte Piedmont DC', 'Charlotte', 'NC', 'US', '282', 35.22, -80.94, 345, 225],
    ['dc-los-angeles', 'LAX-1', 'Inland Empire / Ontario DC', 'Ontario', 'CA', 'US', '917', 34.06, -117.61, 504, 280],
    ['dc-oakland', 'OAK-1', 'Bay Area Tracy Hub', 'Tracy', 'CA', 'US', '953', 37.74, -121.42, 388, 290],
    ['dc-seattle', 'SEA-1', 'Kent Valley DC', 'Seattle', 'WA', 'US', '980', 47.38, -122.23, 352, 295],
    ['dc-phoenix', 'PHX-1', 'Phoenix West Valley DC', 'Phoenix', 'AZ', 'US', '850', 33.44, -112.18, 330, 270],
    ['dc-denver', 'DEN-1', 'Denver I-70 Corridor DC', 'Denver', 'CO', 'US', '802', 39.77, -104.88, 315, 265],
    ['dc-detroit', 'DTW-1', 'Detroit Romulus DC', 'Romulus', 'MI', 'US', '481', 42.22, -83.39, 360, 185],
    ['dc-indianapolis', 'IND-1', 'Indianapolis Plainfield DC', 'Indianapolis', 'IN', 'US', '461', 39.70, -86.39, 398, 205],
    ['dc-memphis', 'MEM-1', 'Memphis Aerotropolis DC', 'Memphis', 'TN', 'US', '381', 35.04, -89.98, 425, 230],
    ['dc-nashville', 'BNA-1', 'Nashville Lebanon DC', 'Nashville', 'TN', 'US', '370', 36.20, -86.32, 310, 225],
    ['dc-jacksonville', 'JAX-1', 'Jacksonville Northside DC', 'Jacksonville', 'FL', 'US', '322', 30.45, -81.65, 325, 250],
    ['dc-miami', 'MIA-1', 'Miami Medley Hub', 'Miami', 'FL', 'US', '331', 25.85, -80.32, 305, 275],
    ['dc-minneapolis', 'MSP-1', 'Twin Cities Shakopee DC', 'Minneapolis', 'MN', 'US', '553', 44.79, -93.52, 295, 240],
    ['dc-kansascity', 'MCI-1', 'Kansas City Edgewood DC', 'Kansas City', 'MO', 'US', '641', 39.12, -94.55, 318, 235],
    ['dc-stlouis', 'STL-1', 'St. Louis Gateway DC', 'St. Louis', 'MO', 'US', '630', 38.74, -90.44, 288, 225],
    ['dc-baltimore', 'BWI-1', 'Baltimore Sparrows Pt DC', 'Baltimore', 'MD', 'US', '212', 39.22, -76.48, 370, 215],
    ['dc-boston', 'BOS-1', 'Boston Devens Hub', 'Devens', 'MA', 'US', '014', 42.54, -71.61, 334, 245],
    ['dc-saltlake', 'SLC-1', 'Salt Lake Westpointe DC', 'Salt Lake City', 'UT', 'US', '841', 40.78, -111.98, 280, 275],
    ['dc-portland', 'PDX-1', 'Portland Rivergate DC', 'Portland', 'OR', 'US', '972', 45.62, -122.76, 292, 285],
    ['dc-lasvegas', 'LAS-1', 'Las Vegas Apex DC', 'Las Vegas', 'NV', 'US', '891', 36.26, -115.05, 268, 275],
    ['dc-winnipeg', 'YWG-1', 'Winnipeg CentrePort DC', 'Winnipeg', 'MB', 'CA', 'R3H', 49.90, -97.23, 245, 285],
    ['dc-edmonton', 'YEG-1', 'Edmonton Nisku DC', 'Edmonton', 'AB', 'CA', 'T9E', 53.33, -113.53, 250, 295],
  ]
  const insertDc = database.prepare(`
    INSERT INTO dcs (id, code, name, city, region, country, postal_prefix, lat, lng, active_skus_count, base_freight_per_pallet)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const dc of dcs) insertDc.run(...dc)

  // 2. Seed Accounts
  const insertAccount = database.prepare(`
    INSERT INTO accounts (
      id, name, facility_label, industry, postal_code, assigned_dc_id,
      annual_volume, target_l, target_w, target_h, target_ect, wall_type,
      line_type, tolerance_in, total_network_dcs, rep_name, champion_name, champion_title, stage
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  insertAccount.run(
    'northstar-retail',
    'NorthStar Off-Price Retail',
    'Mississauga & Brampton DCs',
    'Retail DC',
    'L5T 1R4',
    'dc-mississauga',
    750000,
    19, 15, 10, 32, 'Single Wall',
    'High-Speed Automated', 2, 14,
    'Will Mercer', 'Elena Vance', 'VP of Supply Chain & Logistics', 'plan'
  )

  insertAccount.run(
    'mapleleaf-bev',
    'MapleLeaf Beverage Co.',
    'Brampton & Vaughan Bottling',
    'Food & Beverage',
    'L6T 4E2',
    'dc-brampton',
    1200000,
    16, 12, 10, 44, 'Double Wall',
    'High-Speed Automated', 1, 8,
    'Will Mercer', 'Marcus Chen', 'Director of Packaging Ops', 'pilot'
  )

  insertAccount.run(
    'verve-beauty',
    'Verve Beauty Fulfillment',
    'Columbus E-Com Hub',
    'Beauty/Personal Care',
    '43219',
    'dc-columbus',
    420000,
    14, 10, 8, 32, 'Single Wall',
    'Semi-Automatic / Manual', 2, 5,
    'Will Mercer', 'Priya Patel', 'Head of Fulfillment', 'manage'
  )

  // 3. Seed 35+ SKUs across exact, ±1", ±2", and specialty/gaylord categories
  const skus = [
    // Exact 19x15x10 & near-exact for NorthStar Retail
    ['sku-01', 'RBX-191510-32S', 'Once-Used RSC 19×15×10 (32 ECT)', 19, 15, 10, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.44, 0.72, 42500, 'dc-mississauga', 'RSC Standard', 1, 0],
    ['sku-02', 'RBX-191510-44S', 'Once-Used Heavy RSC 19×15×10 (44 ECT)', 19, 15, 10, 44, 'Single Wall', 'All Lines', 'Grade A Clean', 0.49, 0.81, 18200, 'dc-mississauga', 'RSC Standard', 0, 1],
    ['sku-03', 'RBX-191510-32B', 'Once-Used RSC 19×15×10 (Brampton Pool)', 19, 15, 10, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.45, 0.72, 29400, 'dc-brampton', 'RSC Standard', 0, 1],
    // ±1" Tolerance matches around 19x15x10
    ['sku-04', 'RBX-181510-32S', 'Once-Used RSC 18×15×10 (32 ECT)', 18, 15, 10, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.42, 0.70, 56000, 'dc-mississauga', 'RSC Standard', 0, 1],
    ['sku-05', 'RBX-201510-32S', 'Once-Used RSC 20×15×10 (32 ECT)', 20, 15, 10, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.46, 0.74, 38900, 'dc-mississauga', 'RSC Standard', 0, 1],
    ['sku-06', 'RBX-191410-32S', 'Once-Used RSC 19×14×10 (32 ECT)', 19, 14, 10, 32, 'Single Wall', 'High-Speed Automated', 'Grade A Clean', 0.43, 0.71, 31200, 'dc-brampton', 'RSC Standard', 0, 1],
    ['sku-07', 'RBX-191611-32S', 'Once-Used RSC 19×16×11 (32 ECT)', 19, 16, 11, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.47, 0.76, 24500, 'dc-mississauga', 'RSC Standard', 0, 0],
    ['sku-08', 'RBX-181610-32S', 'Once-Used RSC 18×16×10 (32 ECT)', 18, 16, 10, 32, 'Single Wall', 'Semi-Automatic / Manual', 'Grade A+ Unprinted', 0.45, 0.73, 19800, 'dc-toronto-e', 'RSC Standard', 0, 0],
    ['sku-09', 'RBX-201411-44S', 'Once-Used RSC 20×14×11 (44 ECT)', 20, 14, 11, 44, 'Single Wall', 'All Lines', 'Grade A Clean', 0.50, 0.82, 22400, 'dc-mississauga', 'RSC Standard', 0, 0],
    ['sku-10', 'RBX-191509-32S', 'Once-Used RSC 19×15×9 (32 ECT)', 19, 15, 9, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.41, 0.68, 44100, 'dc-mississauga', 'RSC Standard', 0, 1],
    // ±2" Tolerance matches around 19x15x10
    ['sku-11', 'RBX-171410-32S', 'Once-Used RSC 17×14×10 (32 ECT)', 17, 14, 10, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.39, 0.65, 64000, 'dc-mississauga', 'RSC Standard', 0, 0],
    ['sku-12', 'RBX-211611-32S', 'Once-Used RSC 21×16×11 (32 ECT)', 21, 16, 11, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.48, 0.78, 35500, 'dc-brampton', 'RSC Standard', 0, 0],
    ['sku-13', 'RBX-181312-32S', 'Once-Used RSC 18×13×12 (32 ECT)', 18, 13, 12, 32, 'Single Wall', 'Semi-Automatic / Manual', 'Grade A Clean', 0.43, 0.70, 27900, 'dc-mississauga', 'RSC Standard', 0, 0],
    ['sku-14', 'RBX-201710-32S', 'Once-Used RSC 20×17×10 (32 ECT)', 20, 17, 10, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.49, 0.79, 28400, 'dc-hamilton', 'RSC Standard', 0, 0],
    ['sku-15', 'RBX-171512-44D', 'Once-Used Double-Wall 17×15×12 (44 ECT)', 17, 15, 12, 44, 'Double Wall', 'All Lines', 'Grade A Clean', 0.56, 0.92, 16200, 'dc-mississauga', 'Heavy Duty', 0, 0],
    ['sku-16', 'RBX-211509-32S', 'Once-Used RSC 21×15×9 (32 ECT)', 21, 15, 9, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.45, 0.74, 33100, 'dc-mississauga', 'RSC Standard', 0, 0],
    ['sku-17', 'RBX-181408-32S', 'Once-Used RSC 18×14×8 (32 ECT)', 18, 14, 8, 32, 'Single Wall', 'High-Speed Automated', 'Grade A+ Unprinted', 0.40, 0.66, 51000, 'dc-brampton', 'RSC Standard', 0, 0],
    ['sku-18', 'RBX-201612-32S', 'Once-Used RSC 20×16×12 (32 ECT)', 20, 16, 12, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.50, 0.80, 41200, 'dc-mississauga', 'RSC Standard', 0, 0],
    // Beverage / Double Wall 16x12x10 pool
    ['sku-19', 'RBX-161210-44D', 'Once-Used Beverage DW 16×12×10 (44 ECT)', 16, 12, 10, 44, 'Double Wall', 'All Lines', 'Grade A Clean', 0.51, 0.84, 72000, 'dc-brampton', 'Heavy Duty', 1, 0],
    ['sku-20', 'RBX-161211-44D', 'Once-Used Beverage DW 16×12×11 (44 ECT)', 16, 12, 11, 44, 'Double Wall', 'All Lines', 'Grade A Clean', 0.52, 0.86, 48000, 'dc-brampton', 'Heavy Duty', 0, 1],
    ['sku-21', 'RBX-151210-44D', 'Once-Used Beverage DW 15×12×10 (44 ECT)', 15, 12, 10, 44, 'Double Wall', 'All Lines', 'Grade A Clean', 0.49, 0.81, 39500, 'dc-mississauga', 'Heavy Duty', 0, 1],
    // Beauty / E-com 14x10x8 pool
    ['sku-22', 'RBX-141008-32S', 'Once-Used E-Com RSC 14×10×8 (32 ECT)', 14, 10, 8, 32, 'Single Wall', 'All Lines', 'Grade A+ Unprinted', 0.31, 0.52, 85000, 'dc-columbus', 'E-Com Mailer', 1, 0],
    ['sku-23', 'RBX-141108-32S', 'Once-Used E-Com RSC 14×11×8 (32 ECT)', 14, 11, 8, 32, 'Single Wall', 'All Lines', 'Grade A+ Unprinted', 0.32, 0.54, 61000, 'dc-columbus', 'E-Com Mailer', 0, 1],
    ['sku-24', 'RBX-131008-32S', 'Once-Used E-Com RSC 13×10×8 (32 ECT)', 13, 10, 8, 32, 'Single Wall', 'All Lines', 'Grade A Clean', 0.30, 0.50, 49000, 'dc-columbus', 'E-Com Mailer', 0, 1],
    // Gaylord Bulk Bins & Ancillary
    ['sku-25', 'RBX-GAYLORD-5W', 'Once-Used 5-Wall Octagon Gaylord 48×40×36', 48, 40, 36, 61, 'Double Wall', 'Semi-Automatic / Manual', 'Grade A Clean', 8.90, 18.50, 4200, 'dc-mississauga', 'Gaylord Bulk Bin', 0, 0],
    ['sku-26', 'RBX-GAYLORD-3W', 'Once-Used 3-Wall Square Gaylord 48×40×30', 48, 40, 30, 51, 'Double Wall', 'Semi-Automatic / Manual', 'Grade A Clean', 7.40, 15.20, 6100, 'dc-brampton', 'Gaylord Bulk Bin', 0, 0],
  ]

  const insertSku = database.prepare(`
    INSERT INTO skus (
      id, sku_code, name, length_in, width_in, height_in, ect, wall_type,
      line_fit, grade, unit_price_used, unit_price_new, stock_qty, dc_id,
      category, is_primary, is_preapproved_sub
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const sku of skus) insertSku.run(...sku)

  // 4. Seed Peer Case Studies
  const caseStudies = [
    [
      'cs-retail',
      'Retail DC',
      'National Off-Price Apparel Retailer',
      'Greater Toronto Area, ON',
      820000,
      36,
      104200,
      46.4,
      21,
      '“Our Lantech case erectors ran 99.4% uptime on Rebox Grade-A once-used RSCs with ±2" variance locked into our WMS.”',
      'High-Speed Automated'
    ],
    [
      'cs-bev',
      'Food & Beverage',
      'Regional Craft & Sparkling Bottler',
      'Ontario & Midwest US',
      1450000,
      33,
      162000,
      82.1,
      28,
      '“Switching secondary master-pack cartons to 44 ECT once-used corrugated cut packaging spend by $162k in year one with zero pallet crush.”',
      'High-Speed Automated'
    ],
    [
      'cs-beauty',
      'Beauty/Personal Care',
      'Clean-Beauty Omnichannel Brand',
      'Columbus, OH',
      510000,
      39,
      64500,
      28.9,
      14,
      '“Unprinted Grade A+ once-used cartons gave our ESG report verified ISO-certified CO₂ and water reductions our retail buyers loved.”',
      'Semi-Automatic / Manual'
    ],
    [
      'cs-3pl',
      '3PL',
      'Multi-Client North American 3PL',
      'Chicago & Newark Hubs',
      2100000,
      38,
      248000,
      118.5,
      18,
      '“Drop-trailer swaps from Rebox’s regional hubs eliminated our corrugated safety-stock congestion while beating new-box lead times.”',
      'All Lines'
    ]
  ]
  const insertCs = database.prepare(`
    INSERT INTO case_studies (
      id, industry, company_alias, region, annual_boxes, savings_pct,
      annual_savings_usd, co2_tons, pilot_days, quote, line_type
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const cs of caseStudies) insertCs.run(...cs)

  // 5. Seed Pilots, Milestones, and Sign-Offs
  const insertPilot = database.prepare(`
    INSERT INTO pilots (
      id, account_id, primary_sku_code, substitute_skus, variance_rule,
      sample_skid_status, sample_skid_eta, trial_load_qty, trial_load_eta,
      trial_load_status, exec_sponsor
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertPilot.run(
    'pilot-northstar',
    'northstar-retail',
    'RBX-191510-32S',
    'RBX-181510-32S, RBX-201510-32S, RBX-191410-32S, RBX-191509-32S',
    '±2" L/W/H · Min 32 ECT · Single Wall · Clean/Minimal Print OK',
    'Delivered',
    '2026-12-04',
    18000,
    '2026-12-16',
    'In Transit (Trailer #RBX-442)',
    'Elena Vance, VP of Supply Chain'
  )
  insertPilot.run(
    'pilot-mapleleaf',
    'mapleleaf-bev',
    'RBX-161210-44D',
    'RBX-161211-44D, RBX-151210-44D',
    '±1" L/W/H · Min 44 ECT · Double Wall · Zero Moisture',
    'Delivered',
    '2026-11-28',
    24000,
    '2026-12-14',
    'On Dock — Line Test Active',
    'Marcus Chen, Director of Packaging'
  )
  insertPilot.run(
    'pilot-verve',
    'verve-beauty',
    'RBX-141008-32S',
    'RBX-141108-32S, RBX-131008-32S',
    '±2" L/W/H · Min 32 ECT · Grade A+ Unprinted Only',
    'Completed',
    '2026-10-15',
    15000,
    '2026-10-22',
    'Converted to Production',
    'Priya Patel, Head of Fulfillment'
  )

  const insertMilestone = database.prepare(`
    INSERT INTO pilot_milestones (id, pilot_id, step_order, title, description, owner_role, status, metric_note, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const nsMilestones = [
    ['ms-ns-1', 'pilot-northstar', 1, 'Conveyor & Case Erector Feed', '500-box burst test on Lantech C-1000 high-speed erector at Mississauga DC.', 'Plant Engineering', 'passed', '99.6% feed reliability (2 jams / 500)', '2026-12-06'],
    ['ms-ns-2', 'pilot-northstar', 2, 'Tape & Thermal Label Adhesion', '2" acrylic hot-melt tape & Zebra thermal barcode adhesion across 48h cold-aisle hold.', 'Warehouse Ops', 'passed', '100% seal retention · 0 label peel', '2026-12-09'],
    ['ms-ns-3', 'pilot-northstar', 3, 'Palletization & Top-Load Stack', '48×40 GMA pallet Ti-Hi 8×5 compression test under 1,100 lb static load.', 'Plant Engineering', 'in_progress', '72h rack hold underway at Bay 14', '2026-12-12'],
    ['ms-ns-4', 'pilot-northstar', 4, 'Store-Level Arrival Audit', 'Outbound LTL audit across 12 GTA retail stores for corner crush & unboxing.', 'Warehouse Ops', 'pending', 'Scheduled upon Trial Load #RBX-442 arrival', '2026-12-12'],
  ]
  for (const m of nsMilestones) insertMilestone.run(...m)

  const mlMilestones = [
    ['ms-ml-1', 'pilot-mapleleaf', 1, 'Conveyor & Case Erector Feed', 'High-speed Pearson erector validation at 28 cases/min.', 'Plant Engineering', 'passed', '99.4% uptime over 2,000 cases', '2026-12-03'],
    ['ms-ml-2', 'pilot-mapleleaf', 2, 'Tape & Thermal Label Adhesion', 'Cold-room condensation tape adhesion check.', 'Warehouse Ops', 'passed', 'Passed 38°F damp hold', '2026-12-07'],
    ['ms-ml-3', 'pilot-mapleleaf', 3, 'Palletization & Top-Load Stack', 'Double-wall 44 ECT stretch-wrap compression.', 'Plant Engineering', 'passed', 'Zero edge-crush at 1,800 lbs', '2026-12-10'],
    ['ms-ml-4', 'pilot-mapleleaf', 4, 'Store-Level Arrival Audit', 'Distributor receiving dock audit.', 'Warehouse Ops', 'in_progress', 'Awaiting 3 distributor PODs', '2026-12-12'],
  ]
  for (const m of mlMilestones) insertMilestone.run(...m)

  const vbMilestones = [
    ['ms-vb-1', 'pilot-verve', 1, 'Conveyor & Pack Station Fit', 'Manual pack-bench ergonomics & void-fill check.', 'Warehouse Ops', 'passed', '12% faster pack time', '2026-10-18'],
    ['ms-vb-2', 'pilot-verve', 2, 'Tape & Thermal Label Adhesion', 'Water-activated tape & branded sticker test.', 'Warehouse Ops', 'passed', '100% clean bond', '2026-10-20'],
    ['ms-vb-3', 'pilot-verve', 3, 'Palletization & Parcel Drop', 'ISTA-3A parcel carrier drop simulation.', 'Plant Engineering', 'passed', 'Zero breakage', '2026-10-23'],
    ['ms-vb-4', 'pilot-verve', 4, 'Customer Unboxing Audit', 'NPS & unboxing cleanliness check.', 'Procurement', 'passed', '4.9/5 unboxing score', '2026-10-28'],
  ]
  for (const m of vbMilestones) insertMilestone.run(...m)

  const insertSignoff = database.prepare(`
    INSERT INTO pilot_signoffs (id, pilot_id, department, lead_name, approved, notes, signed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  insertSignoff.run('so-ns-1', 'pilot-northstar', 'Plant Engineering', 'David Kowalski (Sr. Automation Eng)', 1, 'Lantech erector vacuum cups adjusted +2mm; zero issues.', '2026-12-08')
  insertSignoff.run('so-ns-2', 'pilot-northstar', 'Warehouse Ops', 'Sandra Okafor (DC Ops Manager)', 1, 'Pre-approved ±2" sub list loaded into WMS.', '2026-12-10')
  insertSignoff.run('so-ns-3', 'pilot-northstar', 'Procurement', 'Jason Miller (Sr. Buyer)', 0, 'Pending final store-arrival audit & CFO readout.', null)

  insertSignoff.run('so-ml-1', 'pilot-mapleleaf', 'Plant Engineering', 'T. Nguyen', 1, 'Approved for 44 ECT double-wall.', '2026-12-08')
  insertSignoff.run('so-ml-2', 'pilot-mapleleaf', 'Warehouse Ops', 'R. Diaz', 1, 'Cold-room tape spec verified.', '2026-12-10')
  insertSignoff.run('so-ml-3', 'pilot-mapleleaf', 'Procurement', 'K. Patel', 1, 'Blanket PO ready.', '2026-12-11')

  insertSignoff.run('so-vb-1', 'pilot-verve', 'Plant Engineering', 'M. Brooks', 1, 'Approved.', '2026-10-24')
  insertSignoff.run('so-vb-2', 'pilot-verve', 'Warehouse Ops', 'L. Gomez', 1, 'Approved.', '2026-10-25')
  insertSignoff.run('so-vb-3', 'pilot-verve', 'Procurement', 'P. Patel', 1, 'Converted to production.', '2026-10-28')

  // 6. Seed Live Orders & Deliveries
  const insertOrder = database.prepare(`
    INSERT INTO orders (id, account_id, po_number, sku_code, sku_name, qty, unit_price, total_amount, dc_id, status, order_date, delivery_mode, bol_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertOrder.run('ord-101', 'northstar-retail', 'PO-NS-88412', 'RBX-191510-32S', 'Once-Used RSC 19×15×10 (32 ECT)', 18000, 0.44, 7920, 'dc-mississauga', 'In Transit', '2026-12-11', 'Drop-Trailer Swap', 'BOL-YYZ-90412')
  insertOrder.run('ord-102', 'northstar-retail', 'PO-NS-88309', 'RBX-181510-32S', 'Once-Used RSC 18×15×10 (32 ECT)', 15000, 0.42, 6300, 'dc-mississauga', 'Delivered', '2026-12-02', 'Live Unload', 'BOL-YYZ-90188')
  insertOrder.run('ord-103', 'northstar-retail', 'PO-NS-88190', 'RBX-191410-32S', 'Once-Used RSC 19×14×10 (32 ECT)', 12000, 0.43, 5160, 'dc-brampton', 'Delivered', '2026-11-24', 'Drop-Trailer Swap', 'BOL-YYZ-89940')
  insertOrder.run('ord-104', 'verve-beauty', 'PO-VB-4102', 'RBX-141008-32S', 'Once-Used E-Com RSC 14×10×8 (32 ECT)', 22000, 0.31, 6820, 'dc-columbus', 'Delivered', '2026-12-05', 'Drop-Trailer Swap', 'BOL-CMH-44102')

  const insertDelivery = database.prepare(`
    INSERT INTO deliveries (id, account_id, trailer_id, type, scheduled_date, window_slot, dc_name, pallet_count, status, bol_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertDelivery.run('del-1', 'northstar-retail', 'TRL-RBX-442', 'Drop-Trailer Swap', '2026-12-16', '08:00 – 10:00 EST', 'Mississauga Regional Hub (YYZ-1)', 26, 'Scheduled', 'BOL-YYZ-90412')
  insertDelivery.run('del-2', 'northstar-retail', 'TRL-RBX-418', 'Live Unload', '2026-12-19', '13:30 – 15:00 EST', 'Brampton Fulfillment DC (YYZ-2)', 22, 'Confirmed', 'BOL-YYZ-90488')
  insertDelivery.run('del-3', 'northstar-retail', 'CUST-PU-109', 'Customer Pickup', '2026-12-22', '09:00 – 11:00 EST', 'Mississauga Regional Hub (YYZ-1)', 14, 'Pending Dock', 'BOL-YYZ-90510')
  insertDelivery.run('del-4', 'verve-beauty', 'TRL-CMH-210', 'Drop-Trailer Swap', '2026-12-17', '10:00 – 12:00 EST', 'Columbus Rickenbacker DC (CMH-1)', 24, 'Scheduled', 'BOL-CMH-44190')

  // 7. Seed Supplier Pickups (Two-Sided Supplier Mode)
  const insertSupplier = database.prepare(`
    INSERT INTO supplier_pickups (
      id, partner_name, facility_city, trailer_id, bale_or_pallet_count,
      estimated_tons, box_grade, occ_index_per_ton, rebox_rebate_per_ton,
      total_rebate_usd, pickup_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertSupplier.run('sup-1', 'GreatLakes CPG Packaging Plant', 'Mississauga, ON', 'DROP-53-881', 28, 19.4, 'Flattened 19×15×10 Clean RSC (Palletized)', 95, 165, 3201.00, '2026-12-15', 'Drop-Trailer Spotted')
  insertSupplier.run('sup-2', 'Apex Pharma Bottling', 'Brampton, ON', 'DROP-53-842', 24, 16.8, 'Flattened 16×12×10 Double-Wall', 95, 175, 2940.00, '2026-12-11', 'Picked Up & Credited')
  insertSupplier.run('sup-3', 'Ontario Pet Nutrition', 'Hamilton, ON', 'DROP-53-790', 30, 21.2, 'Mixed Once-Used Gaylords & RSCs', 95, 155, 3286.00, '2026-12-04', 'Picked Up & Credited')

  // 8. Seed Quarterly Impact Data (Stage 4 Charts & Scorecards)
  const insertImpact = database.prepare(`
    INSERT INTO quarterly_impact (id, account_id, quarter, boxes_reused, dollars_saved, co2_tons_avoided, water_gal_saved, landfill_tons_diverted)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const nsImpact = [
    ['imp-ns-q1', 'northstar-retail', 'Q1 2026', 142000, 17840, 8.0, 35000, 48.2],
    ['imp-ns-q2', 'northstar-retail', 'Q2 2026', 178000, 22360, 10.1, 43900, 60.5],
    ['imp-ns-q3', 'northstar-retail', 'Q3 2026', 205000, 25750, 11.6, 50600, 69.7],
    ['imp-ns-q4', 'northstar-retail', 'Q4 2026 (Proj)', 225000, 28250, 12.8, 55500, 76.5],
  ]
  for (const row of nsImpact) insertImpact.run(...row)

  const mlImpact = [
    ['imp-ml-q1', 'mapleleaf-bev', 'Q1 2026', 240000, 27600, 13.7, 58800, 91.2],
    ['imp-ml-q2', 'mapleleaf-bev', 'Q2 2026', 290000, 33350, 16.5, 71050, 110.2],
    ['imp-ml-q3', 'mapleleaf-bev', 'Q3 2026', 325000, 37375, 18.5, 79625, 123.5],
    ['imp-ml-q4', 'mapleleaf-bev', 'Q4 2026 (Proj)', 345000, 39675, 19.7, 84525, 131.1],
  ]
  for (const row of mlImpact) insertImpact.run(...row)

  const vbImpact = [
    ['imp-vb-q1', 'verve-beauty', 'Q1 2026', 88000, 10850, 5.0, 21700, 24.6],
    ['imp-vb-q2', 'verve-beauty', 'Q2 2026', 102000, 12580, 5.8, 25160, 28.5],
    ['imp-vb-q3', 'verve-beauty', 'Q3 2026', 112000, 13810, 6.3, 27620, 31.3],
    ['imp-vb-q4', 'verve-beauty', 'Q4 2026 (Proj)', 118000, 14560, 6.7, 29120, 33.0],
  ]
  for (const row of vbImpact) insertImpact.run(...row)
}
