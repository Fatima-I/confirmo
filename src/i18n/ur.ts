import type en from './en.ts'

type Widen<T> = T extends string
  ? string
  : T extends object
    ? { [K in keyof T]: Widen<T[K]> }
    : T

const ur = {
  common: {
    back: 'واپس',
    close: 'بند کریں',
    copied: 'کاپی ہو گیا',
    copy: 'کاپی کریں',
    dismiss: 'بند کریں',
    loading: 'لوڈ ہو رہا ہے…',
    retry: 'دوبارہ کوشش کریں',
    route: 'راستہ',
    total: 'کل',
    rupees: 'Rs',
  },
  nav: {
    home: 'ہوم',
    language: 'زبان',
  },
  language: {
    english: 'English',
    urdu: 'اردو',
  },
  landing: {
    eyebrow: 'آرڈر لینے کا آسان طریقہ',
    title: 'پیغام سے پکا آرڈر۔',
    tagline: 'چیٹ میں آرڈر، پکا آرڈر۔',
    description: 'پیغام سے آرڈر کا صاف لنک بنائیں۔ گاہک تفصیل دیکھ کر آرڈر پکا کرے — اکاؤنٹ کی ضرورت نہیں۔',
    stamp: 'آرڈر تیار',
    receiptLabel: 'دکان کی رسید',
    receiptItem: 'ہر بات اپنی جگہ',
    receiptDelivery: 'پتے کی بات پھر سے نہیں پوچھنی',
    tryDemo: 'ڈیمو دیکھیں',
    createOrder: 'آرڈر کا لنک بنائیں',
    footnote: 'چیٹ پر آرڈر لینے والی چھوٹی دکانوں کے لیے۔',
  },
  newOrder: {
    title: 'آرڈر کا لنک بنائیں',
    status: 'آرڈر فارم تیار ہو رہا ہے۔',
  },
  sellerBoard: {
    title: 'آپ کے آرڈر',
    status: 'آرڈر بورڈ تیار ہو رہا ہے۔',
  },
  customerOrder: {
    title: 'آرڈر دیکھیں',
    status: 'آپ کے آرڈر کی تفصیل تیار ہو رہی ہے۔',
  },
  rider: {
    title: 'ڈیلیوری کی تفصیل',
    status: 'ڈیلیوری کا صفحہ تیار ہو رہا ہے۔',
  },
  demo: {
    title: 'طریقہ دیکھیں',
    status: 'لائیو ڈیمو تیار ہو رہا ہے۔',
  },
  stub: {
    beingBuilt: 'یہ صفحہ تیار ہو رہا ہے۔',
  },
  status: {
    seller: {
      waiting: 'گاہک کے جواب کا انتظار',
      confirmed: 'آرڈر پکا',
      dispatched: 'راستے میں',
      delivered: 'پہنچ گیا',
      cancelled: 'منسوخ',
      expired: 'لنک کی مدت ختم',
      refused: 'لینے سے انکار',
      unreachable: 'رابطہ نہیں ہو سکا',
    },
    customer: {
      waiting: 'آپ کے جواب کا انتظار',
      confirmed: 'آرڈر پکا ہو گیا',
      dispatched: 'آپ کا آرڈر راستے میں ہے',
      delivered: 'آرڈر پہنچ گیا',
      cancelled: 'آرڈر منسوخ ہو گیا',
      expired: 'اس لنک کی مدت ختم ہو گئی',
      refused: 'پارسل لینے سے انکار ہوا',
      unreachable: 'رائیڈر آپ سے رابطہ نہیں کر سکا',
    },
  },
  errors: {
    invalid_secret: 'دکاندار کا یہ لنک درست نہیں۔ لنک دیکھ کر دوبارہ کوشش کریں۔',
    order_not_found: 'یہ آرڈر نہیں ملا۔',
    order_expired: 'اس آرڈر کے لنک کی مدت ختم ہو گئی۔',
    invalid_transition: 'آرڈر کی حالت اس طرح نہیں بدل سکتی۔',
    validation_failed: 'تفصیل دیکھ کر دوبارہ کوشش کریں۔',
    rider_link_invalid: 'ڈیلیوری کا یہ لنک اب درست نہیں۔',
    pin_wrong: 'یہ پن درست نہیں۔',
    not_allowed: 'آپ کو یہ کرنے کی اجازت نہیں۔',
    network: 'رابطہ نہیں ہو سکا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔',
    unknown: 'کچھ مسئلہ ہو گیا۔ دوبارہ کوشش کریں۔',
    supabaseMissing: 'اپنا Supabase URL اور anon key .env.local میں ڈال کر ایپ دوبارہ چلائیں۔',
  },
  notFound: {
    code: '404',
    eyebrow: '404 / صفحہ نہیں ملا',
    title: 'یہ صفحہ رجسٹر میں نہیں ہے۔',
    description: 'ممکن ہے لنک پرانا ہو یا صفحہ کہیں اور چلا گیا ہو۔',
    home: 'ہوم پیج پر جائیں',
  },
} satisfies Widen<typeof en>

export default ur
