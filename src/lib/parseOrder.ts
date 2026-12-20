/** The example used by "Try an example" on the order builder and by the landing page receipt. */
export const EXAMPLE_ORDER_LINE = '2 kurti M 1750, dupatta 900, delivery 250'

export interface ParsedOrderItem {
  name: string
  option: string | null
  quantity: number
  unitPrice: number
  raw: string
}

export type OrderFlagReason =
  | 'no_price'
  | 'no_name'
  | 'unclear'
  | 'duplicate_fee'
  | 'fee_no_amount'
  | 'too_many_items'

export interface ParsedOrder {
  items: ParsedOrderItem[]
  deliveryFee: number
  discount: number
  flagged: { raw: string; reason: OrderFlagReason }[]
  subtotal: number
  total: number
}

interface NumberToken {
  start: number
  end: number
  value: number
}

const NUMBER_PATTERN = /(?<![\p{L}\d])(\d+(?:\.\d+)?k?)(?![\p{L}\d])/giu
const DELIVERY_WORDS = /\b(?:delivery(?:\s+charges?)?|shipping|courier|dc|charges)\b/iu
const DISCOUNT_WORDS = /\b(?:discount|off|dis)\b/iu
const CURRENCY_WORDS = /(?:\brs(?:\.|\b)|\bpkr\b)/giu

function numberTokens(input: string): NumberToken[] {
  return [...input.matchAll(NUMBER_PATTERN)].flatMap((match) => {
    const token = match[1]
    const start = match.index
    if (token === undefined || start === undefined) return []

    const multiplier = token.toLowerCase().endsWith('k') ? 1000 : 1
    const numeric = Number(token.replace(/k$/i, '')) * multiplier
    return [{
      start,
      end: start + token.length,
      value: Math.round(numeric),
    }]
  })
}

function removeMatchedText(input: string, start: number, end: number): string {
  return `${input.slice(0, start)} ${input.slice(end)}`
}

function stripCurrency(input: string): string {
  return input.replace(CURRENCY_WORDS, ' ').replace(/\/\s*-/g, ' ')
}

function cleanSegment(input: string): string {
  return input.trim()
}

function splitSegments(input: string): string[] {
  return input
    .replace(/(?<=\d),(?=\d{3}(?!\d))/g, '\u0000')
    .split(/[,;\n]|\s+\+\s+/u)
    .map((segment) => cleanSegment(segment.replaceAll('\u0000', ',')))
    .filter(Boolean)
}

function getFeeKind(text: string): 'delivery' | 'discount' | null {
  const delivery = DELIVERY_WORDS.test(text)
  const discount = DISCOUNT_WORDS.test(text)
  if (delivery === discount) return null

  const keyword = delivery ? DELIVERY_WORDS : DISCOUNT_WORDS
  const rest = text.replace(keyword, ' ').replace(NUMBER_PATTERN, ' ')
  return rest.replace(CURRENCY_WORDS, '').replace(/[/-]/g, '').trim()
    ? null
    : delivery ? 'delivery' : 'discount'
}

function capitaliseFirstLetter(value: string): string {
  return value.replace(/^(\s*[\p{L}])/u, (letter) => letter.toLocaleUpperCase())
}

function parseItem(segment: string, raw: string): {
  item?: ParsedOrderItem
  flag?: OrderFlagReason
} {
  let text = segment
  let quantity = 1

  const explicitNamePrefix = /^1\s*[x×]\s+/iu
  if (explicitNamePrefix.test(text)) {
    text = text.replace(explicitNamePrefix, '')
  } else {
    const quantityPrefix = /^(\d{1,3})(?:\s*[x×]\s*|\s+)([\p{L}].*)$/iu.exec(text)
    if (quantityPrefix && Number(quantityPrefix[1]) > 0) {
      quantity = Number(quantityPrefix[1])
      text = quantityPrefix[2]
    }
  }

  let trailingQuantity: number | null = null
  const trailingQuantityMatch = /(?:^|\s)[x×]\s*(\d{1,3})\s*$/iu.exec(text)
  if (
    trailingQuantityMatch &&
    trailingQuantityMatch.index !== undefined &&
    Number(trailingQuantityMatch[1]) > 0
  ) {
    trailingQuantity = Number(trailingQuantityMatch[1])
    text = text.slice(0, trailingQuantityMatch.index).trimEnd()
  }
  if (trailingQuantity !== null) quantity = trailingQuantity

  const tokens = numberTokens(text)
  const priceToken = tokens.at(-1)
  if (!priceToken) return { flag: 'no_price' }

  const unitPrice = priceToken.value
  if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) return { flag: 'unclear' }

  let nameText = removeMatchedText(text, priceToken.start, priceToken.end)
  nameText = stripCurrency(nameText)

  const options: string[] = []
  nameText = nameText.replace(/\(([^)]*)\)/gu, (_match, value: string) => {
    const option = value.trim()
    if (option) options.push(option)
    return ' '
  })

  const sizePattern = /\b(XXX[L]|XXL|XL|XS|FS|FREE\s+SIZE|S|M|L)\b/giu
  nameText = nameText.replace(sizePattern, (match) => {
    options.push(/^fs$/iu.test(match) ? 'Free size' : match.toUpperCase())
    return ' '
  })

  const strayNumbers = numberTokens(nameText)
  const hasLeadingNameNumber = /^\s*\d+(?:\.\d+)?\s+[\p{L}]/u.test(nameText)
  const hasUnclearNumber = strayNumbers.some((token, index) => !(
    index === 0 &&
    hasLeadingNameNumber &&
    token.start === nameText.search(/\d/u)
  ))

  const name = capitaliseFirstLetter(nameText.replace(/\s+/gu, ' ').trim()).slice(0, 80)
  const option = options.join(' · ').trim()
  if (hasUnclearNumber) return { item: { name, option: option.slice(0, 40) || null, quantity, unitPrice, raw }, flag: 'unclear' }
  if (option.length > 40) return { item: { name, option: option.slice(0, 40), quantity, unitPrice, raw }, flag: 'unclear' }
  if (!name) return { flag: 'no_name' }
  return { item: { name, option: option || null, quantity, unitPrice, raw } }
}

function emptyResult(): ParsedOrder {
  return { items: [], deliveryFee: 0, discount: 0, flagged: [], subtotal: 0, total: 0 }
}

export function parseOrderLine(input: string): ParsedOrder {
  try {
    const segments = splitSegments(input)
    const result = emptyResult()
    let deliverySeen = false
    let discountSeen = false
    let itemSegments = 0

    for (const raw of segments) {
      const segment = raw.replace(/(?<=\d),(?=\d{3}(?!\d))/g, '')
      const tokens = numberTokens(segment)
      const feeKind = getFeeKind(segment)
      const hasFeeKeyword = DELIVERY_WORDS.test(segment) || DISCOUNT_WORDS.test(segment)

      if (hasFeeKeyword) {
        if (tokens.length === 0) {
          result.flagged.push({ raw, reason: 'fee_no_amount' })
          continue
        }
        if (!feeKind) {
          result.flagged.push({ raw, reason: 'unclear' })
          continue
        }

        const amount = tokens.at(-1)?.value ?? 0
        if (tokens.length > 1) {
          result.flagged.push({ raw, reason: 'unclear' })
          continue
        }
        if (feeKind === 'delivery') {
          if (deliverySeen) result.flagged.push({ raw, reason: 'duplicate_fee' })
          else {
            result.deliveryFee = amount
            deliverySeen = true
          }
        } else if (feeKind === 'discount') {
          if (discountSeen) result.flagged.push({ raw, reason: 'duplicate_fee' })
          else {
            result.discount = amount
            discountSeen = true
          }
        }
        continue
      }

      itemSegments += 1
      if (itemSegments > 30) {
        result.flagged.push({ raw, reason: 'too_many_items' })
        continue
      }

      const parsed = parseItem(segment, raw)
      if (parsed.flag) result.flagged.push({ raw, reason: parsed.flag })
      if (parsed.item) result.items.push(parsed.item)
    }

    result.subtotal = result.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    result.total = Math.max(0, result.subtotal + result.deliveryFee - result.discount)
    return result
  } catch {
    return {
      ...emptyResult(),
      flagged: typeof input === 'string' && input.trim()
        ? [{ raw: input.trim(), reason: 'unclear' }]
        : [],
    }
  }
}
