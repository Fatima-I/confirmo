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
let demoWaitingOrderId
let demoSampleOrders = []
const extraDemoSecrets = []
const extraShopSecrets = []
let sellerShopId
let shopSignalKey
const createdEntityIds = new Set()
// A 1x1 JPEG, the smallest valid payment screenshot for advance confirmations.
const SCREENSHOT =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAAaADAAQAAAABAAAAAQAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAAQABAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A/bSiiivlz1D/2Q=='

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
    assert.equal(typeof result.shop.signal_key, 'string')
    sellerShopId = result.shop.id
    shopSignalKey = result.shop.signal_key
    createdEntityIds.add(sellerShopId)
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
    createdEntityIds.add(result.order_id)
    return result
  })

  const publicOrder = await step('public waiting order', async () => {
    const result = await rpc('get_order_public', { order_id: createdOrder.order_id })
    assert.equal(result.status, 'waiting')
    assert.equal(result.items.length, 2)
    assert.equal(typeof result.signal_key, 'string')
    assert.equal('shop_id' in result, false)
    assert.equal('secret' in result, false)
    assert.equal(result.customer_phone, '03001234567', 'seller-entered customer phone is returned for prefill')
    assert.equal(typeof result.shop.pay_cod, 'boolean')
    assert.equal(typeof result.shop.pay_advance, 'boolean')
    assert.equal(typeof result.shop.advance_percent, 'number')
    return result
  })

  const confirmArgs = {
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
  }

  await step('a 301-character delivery note fails with validation_failed', async () => {
    await expectRpcError('customer_confirm_order', { ...confirmArgs, note: 'x'.repeat(301) }, 'validation_failed')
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
      note: '  Call before arriving, after 5 pm  ',
    })
    assert.equal(result.status, 'confirmed')
    assert.equal(result.accepted, false)
    assert.equal(result.accepted_at, null)
  })

  await step('delivery note comes back trimmed for the customer and the seller', async () => {
    const [publicResult, sellerResult] = await Promise.all([
      rpc('get_order_public', { order_id: createdOrder.order_id }),
      rpc('seller_get_order', { secret: sellerSecret, order_id: createdOrder.order_id }),
    ])
    assert.equal(publicResult.customer_note, 'Call before arriving, after 5 pm')
    assert.equal(sellerResult.customer_note, 'Call before arriving, after 5 pm')
  })

  await step('confirmed order waits for the seller: accepted false, customer event, listed as not accepted', async () => {
    const result = await rpc('get_order_public', { order_id: createdOrder.order_id })
    assert.equal(result.accepted, false)
    const confirmEvent = result.events.find((event) => event.status === 'confirmed')
    assert.equal(confirmEvent?.actor, 'customer')
    const listed = (await rpc('seller_list_orders', { secret: sellerSecret }))
      .find((order) => order.id === createdOrder.order_id)
    assert.ok(listed, 'order is listed for the seller')
    assert.equal(listed.accepted_at, null)
  })

  await step('dispatch before accept fails with not_allowed', async () => {
    await expectRpcError('seller_update_status', {
      secret: sellerSecret,
      order_id: createdOrder.order_id,
      status: 'dispatched',
      note: null,
      courier: 'TCS',
      tracking_number: null,
    }, 'not_allowed')
  })

  await step('seller accepts the order', async () => {
    const result = await rpc('seller_accept_order', {
      secret: sellerSecret,
      order_id: createdOrder.order_id,
      note: 'Smoke test accepted',
    })
    assert.equal(result.accepted, true)
    const detail = await rpc('seller_get_order', { secret: sellerSecret, order_id: createdOrder.order_id })
    assert.equal(typeof detail.seller_accepted_at, 'string')
  })

  await step('accept twice fails with invalid_transition', async () => {
    await expectRpcError('seller_accept_order', {
      secret: sellerSecret,
      order_id: createdOrder.order_id,
      note: null,
    }, 'invalid_transition')
  })

  await step('get_order_public shows accepted with a seller event', async () => {
    const result = await rpc('get_order_public', { order_id: createdOrder.order_id })
    assert.equal(result.status, 'confirmed')
    assert.equal(result.accepted, true)
    assert.equal(typeof result.accepted_at, 'string')
    const acceptEvent = result.events.find((event) => event.status === 'confirmed' && event.actor === 'seller')
    assert.ok(acceptEvent, 'accept event by the seller')
    assert.equal(acceptEvent.note, 'Smoke test accepted')
    const listed = (await rpc('seller_list_orders', { secret: sellerSecret }))
      .find((order) => order.id === createdOrder.order_id)
    assert.equal(typeof listed?.accepted_at, 'string')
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

  await step('rider link shows the amount to collect (total minus advance)', async () => {
    const [riderOrder, sellerOrder] = await Promise.all([
      rpc('rider_get_order', { token: riderLink.token }),
      rpc('seller_get_order', { secret: sellerSecret, order_id: createdOrder.order_id }),
    ])
    assert.equal(riderOrder.code, publicOrder.code)
    assert.equal(riderOrder.status, 'dispatched')
    assert.equal(riderOrder.cod_amount, sellerOrder.total - sellerOrder.advance_due)
    assert.ok(riderOrder.address, 'rider sees the delivery address')
    assert.equal(riderOrder.customer_note, 'Call before arriving, after 5 pm', 'rider sees the delivery note')
  })

  await step('creating the rider link again reuses the same token', async () => {
    const again = await rpc('seller_create_rider_link', { secret: sellerSecret, order_id: createdOrder.order_id })
    assert.equal(again.token, riderLink.token)
  })

  await step('made-up rider token fails with rider_link_invalid', async () => {
    await expectRpcError('rider_get_order', { token: 'not-a-real-token-0000000000000000' }, 'rider_link_invalid')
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
    assert.ok(result.events.length >= 5)
    assert.deepEqual(
      result.events.slice(-4).map((event) => [event.status, event.actor]),
      [['confirmed', 'customer'], ['confirmed', 'seller'], ['dispatched', 'seller'], ['delivered', 'rider']],
    )
    const actors = new Set(['seller', 'customer', 'rider', 'system'])
    for (const event of result.events) assert.ok(actors.has(event.actor), `event actor ${event.actor}`)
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
    createdEntityIds.add(result.waiting_order_id)
    const [demoShop, demoOrders] = await Promise.all([
      rpc('seller_get_shop', { secret: demoSecret }),
      rpc('seller_list_orders', { secret: demoSecret }),
    ])
    createdEntityIds.add(demoShop.id)
    for (const order of demoOrders) createdEntityIds.add(order.id)
    assert.equal(demoShop.is_demo, true)
    assert.equal(demoOrders.length, 5, `demo shop lists ${demoOrders.length} orders, expected 5`)
    demoWaitingOrderId = result.waiting_order_id
    demoSampleOrders = demoOrders
  })

  await step('demo waiting order is public and waiting', async () => {
    const order = await rpc('get_order_public', { order_id: demoWaitingOrderId })
    assert.equal(order.status, 'waiting')
    assert.equal(order.accepted, false)
  })

  await step('demo sample confirmed order waits for the seller (accepted_at null)', async () => {
    const confirmed = demoSampleOrders.filter((order) => order.status === 'confirmed')
    assert.equal(confirmed.length, 1, `expected one confirmed sample order, got ${confirmed.length}`)
    assert.equal(confirmed[0].accepted_at, null)
  })

  await step('a second demo session gets a different secret', async () => {
    const second = await rpc('demo_create_session')
    extraDemoSecrets.push(second.secret)
    assert.ok(second.secret)
    assert.notEqual(second.secret, demoSecret)
    assert.notEqual(second.waiting_order_id, demoWaitingOrderId)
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

  await step('privacy: signals exposes only signal keys', async () => {
    const { data, error } = await client
      .from('signals')
      .select('*')
      .in('key', [shopSignalKey, publicOrder.signal_key])
    assert.ifError(error)
    assert.ok(Array.isArray(data) && data.length > 0)
    const returnedKeys = new Set()
    for (const row of data) {
      assert.deepEqual(Object.keys(row).sort(), ['bumped_at', 'key'])
      assert.ok(!createdEntityIds.has(row.key), `signal key leaked an entity id: ${row.key}`)
      returnedKeys.add(row.key)
    }
    for (const key of new Set([shopSignalKey, publicOrder.signal_key])) {
      assert.ok(returnedKeys.has(key), `missing public signal key ${key}`)
    }
  })

  const advanceShop = await step('create shop with cod and 50% advance', async () => {
    const result = await rpc('create_shop', {
      name: 'Confirmo Smoke Advance',
      color: '#17624A',
      logo: null,
      whatsapp: '03001234567',
      payment: { methods: [{ type: 'jazzcash', account_title: 'Smoke Seller', account_number: '03001234567' }] },
      language: 'en',
      expiry_hours: 48,
      pay_cod: true,
      pay_advance: true,
      advance_percent: 50,
    })
    extraShopSecrets.push(result.secret)
    createdEntityIds.add(result.shop.id)
    assert.equal(result.shop.pay_cod, true)
    assert.equal(result.shop.pay_advance, true)
    assert.equal(result.shop.advance_percent, 50)
    return result
  })

  const advanceOrder = await step('create order with total 3750', async () => {
    const result = await rpc('seller_create_order', {
      secret: advanceShop.secret,
      items: [{ name: 'Smoke-test suit', option: null, quantity: 1, unit_price: 3500 }],
      delivery_fee: 250,
      discount: 0,
      expiry_hours: 48,
      customer_phone: null,
      lang: 'en',
    })
    createdEntityIds.add(result.order_id)
    const publicResult = await rpc('get_order_public', { order_id: result.order_id })
    assert.equal(publicResult.total, 3750)
    assert.equal(publicResult.shop.pay_advance, true)
    assert.equal(publicResult.shop.advance_percent, 50)
    return result
  })

  await step('advance confirm without a screenshot fails with validation_failed', async () => {
    await expectRpcError('customer_confirm_order', {
      order_id: advanceOrder.order_id,
      name: 'Smoke Advance Customer',
      phone: '03001234567',
      city: 'Karachi',
      area: 'Clifton',
      address: '2 Smoke Test Road',
      landmark: null,
      lat: null,
      lng: null,
      payment_method: 'advance',
      screenshot: null,
      consented: true,
      lang: 'en',
    }, 'validation_failed')
  })

  await step('customer confirms with advance and owes 1875 now', async () => {
    const result = await rpc('customer_confirm_order', {
      order_id: advanceOrder.order_id,
      name: 'Smoke Advance Customer',
      phone: '03001234567',
      city: 'Karachi',
      area: 'Clifton',
      address: '2 Smoke Test Road',
      landmark: null,
      lat: null,
      lng: null,
      payment_method: 'advance',
      screenshot: SCREENSHOT,
      consented: true,
      lang: 'en',
    })
    assert.equal(result.status, 'confirmed')
    assert.equal(result.has_screenshot, true)
    assert.equal(result.accepted, false)
    assert.equal(result.payment_method, 'advance')
    assert.equal(result.advance_due, 1875)
  })

  await step('seller checks the payment and accepts the advance order', async () => {
    const result = await rpc('seller_accept_order', {
      secret: advanceShop.secret,
      order_id: advanceOrder.order_id,
      note: null,
    })
    assert.equal(result.accepted, true)
    const publicResult = await rpc('get_order_public', { order_id: advanceOrder.order_id })
    assert.equal(publicResult.accepted, true)
  })

  await step('rider collects only the 1875 balance', async () => {
    const link = await rpc('seller_create_rider_link', {
      secret: advanceShop.secret,
      order_id: advanceOrder.order_id,
    })
    const riderOrder = await rpc('rider_get_order', { token: link.token })
    assert.equal(riderOrder.cod_amount, 1875)
  })

  await step('cod-only shop rejects advance payment', async () => {
    const codShop = await rpc('create_shop', {
      name: 'Confirmo Smoke COD Only',
      color: '#17624A',
      logo: null,
      whatsapp: '03001234567',
      payment: {},
      language: 'en',
      expiry_hours: 48,
      pay_cod: true,
      pay_advance: false,
      advance_percent: 100,
    })
    extraShopSecrets.push(codShop.secret)
    createdEntityIds.add(codShop.shop.id)
    assert.equal(codShop.shop.pay_advance, false)
    const order = await rpc('seller_create_order', {
      secret: codShop.secret,
      items: [{ name: 'Smoke-test cap', option: null, quantity: 1, unit_price: 1200 }],
      delivery_fee: 0,
      discount: 0,
      expiry_hours: 48,
      customer_phone: null,
      lang: 'en',
    })
    createdEntityIds.add(order.order_id)
    await expectRpcError('customer_confirm_order', {
      order_id: order.order_id,
      name: 'Smoke COD Customer',
      phone: '03001234567',
      city: 'Lahore',
      area: 'Johar Town',
      address: '3 Smoke Test Lane',
      landmark: null,
      lat: null,
      lng: null,
      payment_method: 'advance',
      screenshot: SCREENSHOT,
      consented: true,
      lang: 'en',
    }, 'validation_failed')
  })

  const paymentMethods = [
    { type: 'jazzcash', account_title: 'Smoke Seller', account_number: '03001234567' },
    { type: 'bank', bank_name: 'Smoke Bank', account_title: 'Smoke Seller', account_number: 'PK36SCBL0000001123456702' },
  ]

  const methodsShop = await step('create shop with jazzcash and bank payment accounts', async () => {
    const result = await rpc('create_shop', {
      name: 'Confirmo Smoke Accounts',
      color: '#17624A',
      logo: null,
      whatsapp: '03001234567',
      payment: { methods: paymentMethods },
      language: 'en',
      expiry_hours: 48,
      pay_cod: false,
      pay_advance: true,
      advance_percent: 100,
    })
    extraShopSecrets.push(result.secret)
    createdEntityIds.add(result.shop.id)
    assert.deepEqual(result.shop.payment.methods, paymentMethods)
    return result
  })

  await step('payment accounts come back from seller_get_shop and get_order_public', async () => {
    const shop = await rpc('seller_get_shop', { secret: methodsShop.secret })
    assert.deepEqual(shop.payment.methods, paymentMethods)
    const order = await rpc('seller_create_order', {
      secret: methodsShop.secret,
      items: [{ name: 'Smoke-test shawl', option: null, quantity: 1, unit_price: 2200 }],
      delivery_fee: 0,
      discount: 0,
      expiry_hours: 48,
      customer_phone: null,
      lang: 'en',
    })
    createdEntityIds.add(order.order_id)
    const publicOrder = await rpc('get_order_public', { order_id: order.order_id })
    assert.deepEqual(publicOrder.shop.payment.methods, paymentMethods)
  })

  await step('reject a payment account without account_number', async () => {
    await expectRpcError('create_shop', {
      name: 'Confirmo Smoke Bad Account',
      color: '#17624A',
      logo: null,
      whatsapp: '03001234567',
      payment: { methods: [{ type: 'easypaisa', account_title: 'Smoke Seller' }] },
      language: 'en',
      expiry_hours: 48,
      pay_cod: false,
      pay_advance: true,
      advance_percent: 100,
    }, 'validation_failed')
    await expectRpcError('seller_update_shop', {
      secret: methodsShop.secret,
      patch: { payment: { methods: [{ type: 'bank', bank_name: 'Smoke Bank', account_number: '   ' }] } },
    }, 'validation_failed')
  })

  const pinShop = await step('new shop starts without a PIN', async () => {
    const result = await rpc('create_shop', {
      name: 'Confirmo Smoke PIN',
      color: '#17624A',
      logo: null,
      whatsapp: '03001234567',
      payment: { methods: [] },
      language: 'en',
      expiry_hours: 48,
      pay_cod: true,
      pay_advance: false,
      advance_percent: 100,
    })
    extraShopSecrets.push(result.secret)
    createdEntityIds.add(result.shop.id)
    assert.equal(result.shop.has_pin, false)
    const shop = await rpc('seller_get_shop', { secret: result.secret })
    assert.equal(shop.has_pin, false)
    return result
  })

  await step('seller_set_pin turns has_pin on and verify accepts only the right PIN', async () => {
    await rpc('seller_set_pin', { secret: pinShop.secret, pin: '4826' })
    const shop = await rpc('seller_get_shop', { secret: pinShop.secret })
    assert.equal(shop.has_pin, true)
    const verified = await rpc('seller_verify_pin', { secret: pinShop.secret, pin: '4826' })
    assert.equal(verified, true)
    await expectRpcError('seller_verify_pin', { secret: pinShop.secret, pin: '1111' }, 'pin_wrong')
  })

  await step('seller_reset_secret kills the old secret and the new one works', async () => {
    const oldSecret = pinShop.secret
    const { secret: newSecret } = await rpc('seller_reset_secret', { secret: oldSecret })
    assert.ok(typeof newSecret === 'string' && newSecret.length > 0 && newSecret !== oldSecret)
    // Track the new secret first so cleanup still deletes the shop if an assertion below fails.
    extraShopSecrets[extraShopSecrets.indexOf(oldSecret)] = newSecret
    await expectRpcError('seller_get_shop', { secret: oldSecret }, 'invalid_secret')
    const shop = await rpc('seller_get_shop', { secret: newSecret })
    assert.equal(shop.id, pinShop.shop.id)
    assert.equal(shop.has_pin, true)
  })

  await step('privacy: retired order_signals table is unavailable', async () => {
    const { error } = await client.from('order_signals').select('*').limit(1)
    assert.ok(error, 'order_signals unexpectedly remains readable')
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
  for (const secret of extraShopSecrets) {
    try {
      await rpc('seller_delete_shop', { secret })
      console.log('PASS cleanup payment test shop')
    } catch (error) {
      console.error(`FAIL cleanup payment test shop: ${error instanceof Error ? error.message : String(error)}`)
      process.exitCode = 1
    }
  }
  for (const secret of extraDemoSecrets) {
    try {
      await rpc('seller_delete_shop', { secret })
      console.log('PASS cleanup second demo shop')
    } catch (error) {
      console.error(`FAIL cleanup second demo shop: ${error instanceof Error ? error.message : String(error)}`)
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
