import { ApiError, demoCreateSession, getOrderPublic, sellerDeleteShop, sellerGetShop, sellerUpdateShop } from './api.ts'
import { paymentAccountsOf } from './paymentMethods.ts'
import type { PaymentAccount, SellerUpdateShopArgs, Shop } from './types.ts'

const DEMO_SESSION_KEY = 'confirmo.demo'
const MAX_AGE_MS = 20 * 60 * 60 * 1000

/** The shop demo_create_session makes. Shown in the seller frame's title tab. */
export const DEMO_SHOP_NAME = "Zara's Closet"
const DEMO_ADVANCE_PERCENT = 50
/** A made-up JazzCash account so the advance flow (with a screenshot) can be tried. */
const DEMO_PAYMENT_ACCOUNT: PaymentAccount = {
  type: 'jazzcash',
  account_title: DEMO_SHOP_NAME,
  account_number: '03001234567',
}

export interface DemoSession {
  secret: string
  /** The waiting sample order the customer frame opens first. */
  orderId: string
  createdAt: number
}

function isDemoSession(value: unknown): value is DemoSession {
  if (typeof value !== 'object' || value === null) return false
  const session = value as Partial<DemoSession>
  return typeof session.secret === 'string' && session.secret.length > 0
    && typeof session.orderId === 'string' && session.orderId.length > 0
    && typeof session.createdAt === 'number' && Number.isFinite(session.createdAt)
}

function readSession(): DemoSession | null {
  try {
    const raw = window.sessionStorage.getItem(DEMO_SESSION_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isDemoSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeSession(session: DemoSession): void {
  try {
    window.sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session))
  } catch {
    // Without storage a reload starts a fresh demo, which still works.
  }
}

function clearSession(): void {
  try {
    window.sessionStorage.removeItem(DEMO_SESSION_KEY)
  } catch {
    // Nothing stored.
  }
}

function isGone(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'invalid_secret' || error.code === 'order_not_found')
}

/** The stored shop when the session still works, null when it was cleaned up. Other failures throw. */
async function validate(session: DemoSession): Promise<Shop | null> {
  try {
    const [shop] = await Promise.all([
      sellerGetShop({ secret: session.secret }),
      getOrderPublic({ order_id: session.orderId }),
    ])
    return shop
  } catch (error) {
    if (isGone(error)) return null
    throw error
  }
}

/**
 * Turns on cash on delivery and a 50% advance with one JazzCash account, patching only what the
 * shop is missing. Best effort: the demo works without it, so a failure is ignored.
 */
async function configureDemoShop(secret: string, known: Shop | null): Promise<void> {
  try {
    const shop = known ?? await sellerGetShop({ secret })
    const patch: SellerUpdateShopArgs['patch'] = {}
    if (!shop.pay_cod) patch.pay_cod = true
    if (!shop.pay_advance) patch.pay_advance = true
    if (shop.advance_percent !== DEMO_ADVANCE_PERCENT) patch.advance_percent = DEMO_ADVANCE_PERCENT
    if (paymentAccountsOf(shop.payment).length === 0) patch.payment = { methods: [DEMO_PAYMENT_ACCOUNT] }
    if (Object.keys(patch).length > 0) await sellerUpdateShop({ secret, patch })
  } catch {
    // The demo still runs with the shop as the server made it.
  }
}

async function createSession(): Promise<DemoSession> {
  const result = await demoCreateSession()
  const session: DemoSession = { secret: result.secret, orderId: result.waiting_order_id, createdAt: Date.now() }
  writeSession(session)
  await configureDemoShop(session.secret, null)
  return session
}

async function resumeOrCreate(): Promise<DemoSession> {
  const stored = readSession()
  if (stored && Date.now() - stored.createdAt < MAX_AGE_MS && stored.createdAt <= Date.now()) {
    const shop = await validate(stored)
    if (shop) {
      await configureDemoShop(stored.secret, shop)
      return stored
    }
  }
  clearSession()
  return createSession()
}

let pending: Promise<DemoSession> | null = null

/**
 * Reuses this tab's demo while it is younger than 20 hours and still exists, otherwise makes a
 * new one. Calls made while one is starting share it, so a double mount never makes two shops.
 */
export function startDemo(): Promise<DemoSession> {
  if (!pending) {
    pending = resumeOrCreate().finally(() => {
      pending = null
    })
  }
  return pending
}

/** Deletes the old demo shop (best effort) and starts a fresh one. */
export async function resetDemo(old: DemoSession | null): Promise<DemoSession> {
  if (old) {
    try {
      await sellerDeleteShop({ secret: old.secret })
    } catch {
      // Demo shops are cleaned up on the server after a day anyway.
    }
  }
  clearSession()
  return startDemo()
}
