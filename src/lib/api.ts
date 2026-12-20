import { getSupabaseClient } from './supabase.ts'
import type {
  ApiErrorCode,
  RpcArgs,
  RpcName,
  RpcResult,
} from './types.ts'
import type {
  CreateShopArgs,
  CustomerCancelOrderArgs,
  CustomerConfirmOrderArgs,
  RiderSetOutcomeArgs,
  SellerAcceptOrderArgs,
  SellerCreateOrderArgs,
  SellerListOrdersArgs,
  SellerOrderArgs,
  SellerSecretArgs,
  SellerSetCustomerNoteArgs,
  SellerSetPinArgs,
  SellerUpdateShopArgs,
  SellerUpdateStatusArgs,
  SellerVerifyPinArgs,
  RiderTokenArgs,
} from './types.ts'

const API_ERROR_CODES: readonly ApiErrorCode[] = [
  'invalid_secret',
  'order_not_found',
  'order_expired',
  'invalid_transition',
  'validation_failed',
  'rider_link_invalid',
  'pin_wrong',
  'not_allowed',
]

export class ApiError extends Error {
  readonly code: ApiErrorCode

  constructor(code: ApiErrorCode, message: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message
    if (typeof message === 'string') return message
  }
  return 'The request could not be completed.'
}

function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  const message = messageOf(error)
  const code = API_ERROR_CODES.find((candidate) => message.includes(candidate))
  if (code) return new ApiError(code, message)
  if (error instanceof TypeError) return new ApiError('network', message)
  return new ApiError('unknown', message)
}

async function callRpc<Name extends RpcName>(
  name: Name,
  args: RpcArgs<Name>,
): Promise<RpcResult<Name>> {
  try {
    const { data, error } = await getSupabaseClient().rpc(name, args)
    if (error) throw normalizeApiError(error)
    return data as RpcResult<Name>
  } catch (error) {
    throw normalizeApiError(error)
  }
}

export const createShop = (args: CreateShopArgs) => callRpc('create_shop', args)
export const sellerGetShop = (args: SellerSecretArgs) => callRpc('seller_get_shop', args)
export const sellerUpdateShop = (args: SellerUpdateShopArgs) => callRpc('seller_update_shop', args)
export const sellerResetSecret = (args: SellerSecretArgs) => callRpc('seller_reset_secret', args)
export const sellerSetPin = (args: SellerSetPinArgs) => callRpc('seller_set_pin', args)
export const sellerVerifyPin = (args: SellerVerifyPinArgs) => callRpc('seller_verify_pin', args)
export const sellerDeleteShop = (args: SellerSecretArgs) => callRpc('seller_delete_shop', args)
export const sellerCreateOrder = (args: SellerCreateOrderArgs) => callRpc('seller_create_order', args)
export const sellerListOrders = (args: SellerListOrdersArgs) => callRpc('seller_list_orders', args)
export const sellerGetOrder = (args: SellerOrderArgs) => callRpc('seller_get_order', args)
export const sellerUpdateStatus = (args: SellerUpdateStatusArgs) => callRpc('seller_update_status', args)
export const sellerAcceptOrder = (args: SellerAcceptOrderArgs) => callRpc('seller_accept_order', args)
export const sellerDeleteOrder = (args: SellerOrderArgs) => callRpc('seller_delete_order', args)
export const sellerTodayStats = (args: SellerSecretArgs) => callRpc('seller_today_stats', args)
export const sellerSetCustomerNote = (args: SellerSetCustomerNoteArgs) => callRpc('seller_set_customer_note', args)
export const sellerCreateRiderLink = (args: SellerOrderArgs) => callRpc('seller_create_rider_link', args)
export const getOrderPublic = (args: { order_id: string }) => callRpc('get_order_public', args)
export const customerConfirmOrder = (args: CustomerConfirmOrderArgs) => callRpc('customer_confirm_order', args)
export const customerCancelOrder = (args: CustomerCancelOrderArgs) => callRpc('customer_cancel_order', args)
export const riderGetOrder = (args: RiderTokenArgs) => callRpc('rider_get_order', args)
export const riderSetOutcome = (args: RiderSetOutcomeArgs) => callRpc('rider_set_outcome', args)
export const demoCreateSession = () => callRpc('demo_create_session', {})
