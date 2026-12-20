export type Lang = 'en' | 'ur'

export type OrderStatus =
  | 'waiting'
  | 'confirmed'
  | 'dispatched'
  | 'delivered'
  | 'cancelled'
  | 'expired'
  | 'refused'
  | 'unreachable'

export type PaymentMethod = 'cod' | 'advance'

export type ApiErrorCode =
  | 'invalid_secret'
  | 'order_not_found'
  | 'order_expired'
  | 'invalid_transition'
  | 'validation_failed'
  | 'rider_link_invalid'
  | 'pin_wrong'
  | 'not_allowed'
  | 'network'
  | 'unknown'

export type PaymentAccountType = 'jazzcash' | 'easypaisa' | 'sadapay' | 'nayapay' | 'bank' | 'other'

/** One account a customer can send an advance to. Every value is a string of at most 200 characters. */
export interface PaymentAccount {
  type: PaymentAccountType
  label?: string
  bank_name?: string
  account_title?: string
  account_number: string
}

/**
 * Stored shop payment details. New shops write only `methods` (at most 10).
 * Older shops may still carry the flat keys; read them through paymentAccountsOf().
 */
export interface PaymentDetails {
  methods?: PaymentAccount[]
  jazzcash?: string | null
  easypaisa?: string | null
  bank_name?: string | null
  bank_account?: string | null
  account_title?: string | null
}

/** Shape the app always writes. */
export interface PaymentDetailsInput {
  methods: PaymentAccount[]
}

export interface Shop {
  id: string
  signal_key: string
  name: string
  color: string
  logo: string | null
  whatsapp: string
  payment: PaymentDetails
  language: Lang
  default_expiry_hours: number
  pay_cod: boolean
  pay_advance: boolean
  advance_percent: number
  /** True when the seller set a screen-lock PIN. */
  has_pin: boolean
  is_demo: boolean
  created_at: string
}

export interface OrderItemInput {
  name: string
  option?: string | null
  quantity: number
  unit_price: number
}

export interface OrderItem extends OrderItemInput {
  id?: string
  order_id?: string
  position: number
}

/** Who caused an order event. */
export type EventActor = 'seller' | 'customer' | 'rider' | 'system'

export interface OrderEvent {
  id?: number
  order_id?: string
  status: OrderStatus
  /** A 'confirmed' event by the customer means the order was placed; by the seller, that it was accepted. */
  actor: EventActor
  note: string | null
  courier: string | null
  tracking_number: string | null
  created_at: string
}

export interface OrderRecord {
  id: string
  code: string
  shop_id: string
  status: OrderStatus
  lang: Lang
  customer_name: string | null
  customer_phone: string | null
  city: string | null
  area: string | null
  address: string | null
  landmark: string | null
  lat: number | null
  lng: number | null
  payment_method: PaymentMethod | null
  /** Amount the customer pays before delivery; 0 for cash on delivery. */
  advance_due: number
  payment_screenshot: string | null
  consented: boolean
  subtotal: number
  delivery_fee: number
  discount: number
  total: number
  expires_at: string
  confirmed_at: string | null
  created_at: string
  updated_at: string
}

export interface SellerOrder extends Omit<OrderRecord, 'shop_id' | 'payment_screenshot' | 'consented' | 'subtotal' | 'delivery_fee' | 'discount' | 'address' | 'landmark' | 'lat' | 'lng'> {
  has_screenshot: boolean
  repeat_count: number
  items: OrderItem[]
  /** When the seller accepted the confirmed order; null until then. */
  accepted_at: string | null
}

export interface SellerOrderDetail extends OrderRecord {
  items: OrderItem[]
  has_screenshot: boolean
  events: OrderEvent[]
  private_note: string | null
  /** The customer's own delivery note, written when confirming; null when none. */
  customer_note: string | null
  rider_token: string | null
  /** When the seller accepted the confirmed order; null until then. */
  seller_accepted_at: string | null
}

export interface PublicShop {
  name: string
  logo: string | null
  color: string
  whatsapp: string
  payment: PaymentDetails
  language: Lang
  pay_cod: boolean
  pay_advance: boolean
  advance_percent: number
}

export interface PublicOrder {
  signal_key: string
  code: string
  status: OrderStatus
  items: OrderItem[]
  subtotal: number
  delivery_fee: number
  discount: number
  total: number
  lang: Lang
  expires_at: string
  customer_name: string | null
  customer_phone: string | null
  city: string | null
  area: string | null
  address: string | null
  landmark: string | null
  lat: number | null
  lng: number | null
  /** The customer's delivery note, e.g. "call before arriving"; null when none. */
  customer_note: string | null
  payment_method: PaymentMethod | null
  advance_due: number
  consented: boolean
  has_screenshot: boolean
  /** True once the seller accepted the confirmed order (and checked the payment on advance orders). */
  accepted: boolean
  accepted_at: string | null
  events: OrderEvent[]
  shop: PublicShop
}

export interface RiderOrder {
  code: string
  status: OrderStatus
  customer_name: string | null
  customer_phone: string | null
  city: string | null
  area: string | null
  address: string | null
  landmark: string | null
  lat: number | null
  lng: number | null
  payment_method: PaymentMethod | null
  cod_amount: number
  shop_name: string
  /** The customer's delivery note; null when none. */
  customer_note: string | null
}

export interface CreateShopArgs {
  name: string
  color: string
  logo: string | null
  whatsapp: string
  payment: PaymentDetailsInput
  language: Lang
  expiry_hours: number
  pay_cod?: boolean
  pay_advance?: boolean
  /** Whole percent from 10 to 100. */
  advance_percent?: number
}

export interface SellerSecretArgs {
  secret: string
}

export interface SellerUpdateShopArgs extends SellerSecretArgs {
  patch: Partial<Omit<Pick<Shop, 'name' | 'color' | 'logo' | 'whatsapp' | 'payment' | 'language' | 'default_expiry_hours' | 'pay_cod' | 'pay_advance' | 'advance_percent'>, 'payment'>> & {
    payment?: PaymentDetailsInput | null
  }
}

export interface SellerSetPinArgs extends SellerSecretArgs {
  pin: string | null
}

export interface SellerVerifyPinArgs extends SellerSecretArgs {
  pin: string
}

export interface SellerCreateOrderArgs extends SellerSecretArgs {
  items: OrderItemInput[]
  delivery_fee: number
  discount: number
  expiry_hours?: number | null
  customer_phone?: string | null
  lang?: Lang | null
}

export interface SellerListOrdersArgs extends SellerSecretArgs {
  search?: string | null
}

export interface SellerOrderArgs extends SellerSecretArgs {
  order_id: string
}

export interface SellerUpdateStatusArgs extends SellerOrderArgs {
  status: OrderStatus
  note?: string | null
  courier?: string | null
  tracking_number?: string | null
}

export interface SellerAcceptOrderArgs extends SellerOrderArgs {
  note?: string | null
}

export interface SellerSetCustomerNoteArgs extends SellerSecretArgs {
  phone: string
  note: string
}

export interface CustomerConfirmOrderArgs {
  order_id: string
  name: string
  phone: string
  city: string
  area: string
  address: string
  landmark: string | null
  lat: number | null
  lng: number | null
  payment_method: PaymentMethod
  screenshot: string | null
  consented: boolean
  lang: Lang
  /** Optional delivery note, at most 300 characters; null or empty means none. */
  note?: string | null
}

export interface CustomerCancelOrderArgs {
  order_id: string
  note?: string | null
}

export interface RiderTokenArgs {
  token: string
}

export interface RiderSetOutcomeArgs extends RiderTokenArgs {
  outcome: 'delivered' | 'unreachable' | 'refused'
  note?: string | null
}

export interface CreateShopResult {
  secret: string
  shop: Shop
}

export interface SecretResult {
  secret: string
}

export interface OkResult {
  ok: true
}

export interface DeletedResult {
  deleted: true
}

export interface CreateOrderResult {
  order_id: string
  code: string
}

export interface OrderStatusResult {
  order_id: string
  status: OrderStatus
}

export interface AcceptOrderResult {
  order_id: string
  accepted: true
}

export interface TodayStats {
  orders_today: number
  confirmed_value_today: number
  pending_cod: number
}

export interface CustomerNoteResult {
  phone: string
  note: string
}

export interface RiderLinkResult {
  token: string
}

export interface DemoSessionResult {
  secret: string
  waiting_order_id: string
}

export interface RpcDefinitions {
  create_shop: { args: CreateShopArgs; result: CreateShopResult }
  seller_get_shop: { args: SellerSecretArgs; result: Shop }
  seller_update_shop: { args: SellerUpdateShopArgs; result: Shop }
  seller_reset_secret: { args: SellerSecretArgs; result: SecretResult }
  seller_set_pin: { args: SellerSetPinArgs; result: OkResult }
  seller_verify_pin: { args: SellerVerifyPinArgs; result: boolean }
  seller_delete_shop: { args: SellerSecretArgs; result: DeletedResult }
  seller_create_order: { args: SellerCreateOrderArgs; result: CreateOrderResult }
  seller_list_orders: { args: SellerListOrdersArgs; result: SellerOrder[] }
  seller_get_order: { args: SellerOrderArgs; result: SellerOrderDetail }
  seller_update_status: { args: SellerUpdateStatusArgs; result: OrderStatusResult }
  seller_accept_order: { args: SellerAcceptOrderArgs; result: AcceptOrderResult }
  seller_delete_order: { args: SellerOrderArgs; result: DeletedResult }
  seller_today_stats: { args: SellerSecretArgs; result: TodayStats }
  seller_set_customer_note: { args: SellerSetCustomerNoteArgs; result: CustomerNoteResult }
  seller_create_rider_link: { args: SellerOrderArgs; result: RiderLinkResult }
  get_order_public: { args: { order_id: string }; result: PublicOrder }
  customer_confirm_order: { args: CustomerConfirmOrderArgs; result: PublicOrder }
  customer_cancel_order: { args: CustomerCancelOrderArgs; result: PublicOrder }
  rider_get_order: { args: RiderTokenArgs; result: RiderOrder }
  rider_set_outcome: { args: RiderSetOutcomeArgs; result: OrderStatusResult }
  demo_create_session: { args: Record<string, never>; result: DemoSessionResult }
}

export type RpcName = keyof RpcDefinitions
export type RpcArgs<Name extends RpcName> = RpcDefinitions[Name]['args']
export type RpcResult<Name extends RpcName> = RpcDefinitions[Name]['result']
