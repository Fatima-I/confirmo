import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  console.error('FAIL configuration: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local')
  process.exit(1)
}

const client = createClient(url, anonKey)
let sellerSecret
let demoSecret

async function step(name, run) {
  try {
    const result = await run()
    console.log(`PASS ${name}`)
    return result
  } catch (error) {
    console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`)
    throw error
  }
}

async function rpc(name, args = {}) {
  const { data, error } = await client.rpc(name, args)
  if (error) throw new Error(`${name}: ${error.message}`)
  return data
}

async function expectRpcError(name, args, expectedCode) {
  const { error } = await client.rpc(name, args)
  assert.ok(error, `${name} unexpectedly succeeded`)
  assert.ok(error.message.includes(expectedCode), `expected ${expectedCode}, received ${error.message}`)
}

async function runSmoke() {
  await step('create shop', async () => {
    const result = await rpc('create_shop', {
      name: 'Confirmo Smoke Test',
      color: '#17624A',
      logo: null,
      whatsapp: '03001234567',
      payment: {},
      language: 'en',
      expiry_hours: 48,
    })
    sellerSecret = result.secret
    assert.equal(typeof result.secret, 'string')
    assert.ok(result.shop?.id)
    return result
  })

  const createdOrder = await step('create order with two items', async () => {
    const result = await rpc('seller_create_order', {
      secret: sellerSecret,
      items: [
        { name: 'Smoke-test kurti', option: 'M', quantity: 1, unit_price: 1750 },
        { name: 'Smoke-test dupatta', option: null, quantity: 1, unit_price: 900 },
      ],
      delivery_fee: 250,
      discount: 0,
      expiry_hours: 48,
      customer_phone: '03001234567',
      lang: 'en',
    })
    assert.ok(result.order_id)
    assert.ok(result.code)
    return result
  })

  const publicOrder = await step('public waiting order', async () => {
    const result = await rpc('get_order_public', { order_id: createdOrder.order_id })
    assert.equal(result.status, 'waiting')
    assert.equal(result.items.length, 2)
    assert.equal('shop_id' in result, false)
    assert.equal('secret' in result, false)
    return result
  })

  await step('customer confirms order', async () => {
    const result = await rpc('customer_confirm_order', {
      order_id: createdOrder.order_id,
      name: 'Smoke Test Customer',
      phone: '03001234567',
      city: 'Lahore',
      area: 'Gulberg',
      address: '1 Smoke Test Street',
      landmark: null,
      lat: null,
      lng: null,
      payment_method: 'cod',
      screenshot: null,
      consented: true,
      lang: 'en',
    })
    assert.equal(result.status, 'confirmed')
  })

  await step('seller dispatches order', async () => {
    const result = await rpc('seller_update_status', {
      secret: sellerSecret,
      order_id: createdOrder.order_id,
      status: 'dispatched',
      note: 'Smoke test dispatch',
      courier: 'TCS',
      tracking_number: 'SMOKE-123',
    })
    assert.equal(result.status, 'dispatched')
  })

  const riderLink = await step('create rider link', async () => {
    const result = await rpc('seller_create_rider_link', {
      secret: sellerSecret,
      order_id: createdOrder.order_id,
    })
    assert.equal(typeof result.token, 'string')
    return result
  })

  await step('rider reads delivery and marks delivered', async () => {
    const riderOrder = await rpc('rider_get_order', { token: riderLink.token })
    assert.equal(riderOrder.code, publicOrder.code)
    const result = await rpc('rider_set_outcome', {
      token: riderLink.token,
      outcome: 'delivered',
      note: 'Smoke test delivery',
    })
    assert.equal(result.status, 'delivered')
  })

  await step('public timeline includes status events', async () => {
    const result = await rpc('get_order_public', { order_id: createdOrder.order_id })
    assert.equal(result.status, 'delivered')
    assert.ok(result.events.length >= 4)
    assert.deepEqual(
      result.events.slice(-3).map((event) => event.status),
      ['confirmed', 'dispatched', 'delivered'],
    )
  })

  await step('seller today stats', async () => {
    const result = await rpc('seller_today_stats', { secret: sellerSecret })
    assert.equal(typeof result.orders_today, 'number')
    assert.equal(typeof result.confirmed_value_today, 'number')
    assert.equal(typeof result.pending_cod, 'number')
  })

  await step('create independent demo session', async () => {
    const result = await rpc('demo_create_session')
    demoSecret = result.secret
    assert.ok(result.secret)
    assert.ok(result.waiting_order_id)
  })

  await step('reject invalid delivered-to-dispatched transition', async () => {
    await expectRpcError('seller_update_status', {
      secret: sellerSecret,
      order_id: createdOrder.order_id,
      status: 'dispatched',
    }, 'invalid_transition')
  })

  await step('reject wrong seller secret', async () => {
    await expectRpcError('seller_get_shop', { secret: '0'.repeat(36) }, 'invalid_secret')
  })

  for (const table of [
    'shops',
    'shop_secrets',
    'orders',
    'order_items',
    'order_events',
    'rider_tokens',
    'seller_customer_notes',
  ]) {
    await step(`privacy: anon cannot read ${table}`, async () => {
      const { data, error } = await client.from(table).select('*').limit(1)
      assert.ok(error || (Array.isArray(data) && data.length === 0))
    })
  }

  await step('privacy: order_signals exposes only signal columns', async () => {
    const { data, error } = await client
      .from('order_signals')
      .select('*')
      .eq('order_id', createdOrder.order_id)
      .limit(1)
    assert.ifError(error)
    assert.ok(Array.isArray(data) && data.length === 1)
    assert.deepEqual(Object.keys(data[0]).sort(), ['bumped_at', 'order_id', 'shop_id'])
  })
}

try {
  await runSmoke()
} catch {
  process.exitCode = 1
} finally {
  if (sellerSecret) {
    try {
      await rpc('seller_delete_shop', { secret: sellerSecret })
      console.log('PASS cleanup test shop')
    } catch (error) {
      console.error(`FAIL cleanup test shop: ${error instanceof Error ? error.message : String(error)}`)
      process.exitCode = 1
    }
  }
  if (demoSecret) {
    try {
      await rpc('seller_delete_shop', { secret: demoSecret })
      console.log('PASS cleanup demo shop')
    } catch (error) {
      console.error(`FAIL cleanup demo shop: ${error instanceof Error ? error.message : String(error)}`)
      process.exitCode = 1
    }
  }
}
