import { useContext } from 'react'
import { SellerContext, type SellerContextValue } from '../components/seller/sellerContext.ts'

/** Shop, orders and seller settings shared by every page under /s/:secret. */
export function useSeller(): SellerContextValue {
  const value = useContext(SellerContext)
  if (!value) throw new Error('useSeller must be used inside the seller layout.')
  return value
}
