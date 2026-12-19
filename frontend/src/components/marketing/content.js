// facts shown on the public pages. They mirror the backend so the pages never promise something the app doesn't do:
// PLATFORM_FEE_RATE in settings.py and split_amount() in payments/escrow_service.py
export const FEE_RATE = 0.08

// same rounding as split_amount: fee to the cent (half up), creator gets the rest
export function splitAmount(amount) {
  const fee = Math.round(amount * FEE_RATE * 100) / 100
  return { fee, creator: Math.round((amount - fee) * 100) / 100 }
}

export const formatKes = (n) =>
  `KES ${n.toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

export const DEAL_STEPS = [
  { title: 'Agree on the work', body: 'A brand posts a request or picks a creator’s offer. You settle the deliverables, price and delivery days in a proposal before anyone pays.' },
  { title: 'Brand funds escrow', body: 'The brand pays the agreed price by M-Pesa. The money is held for that deal only, and the creator can see it is funded before starting.' },
  { title: 'Creator delivers', body: 'Upload the work to the deal. The brand reviews it in the same place, with messages and files kept together.' },
  { title: 'Approve and release', body: 'When the brand approves, 92% goes to the creator’s M-Pesa number and the 8% fee is kept. If something goes wrong, either side can open a dispute and the money stays held until it is resolved.' },
]

export const FAQS = [
  { q: 'Does it cost anything to join?', a: 'No. Creating a creator or brand account, posting offers and requests, and messaging are free. The only charge is the 8% fee on a deal when its payment is released.' },
  { q: 'Who pays the 8% fee?', a: 'It comes out of the agreed price when escrow is released. On a KES 10,000 deal the brand pays KES 10,000 and the creator receives KES 9,200.' },
  { q: 'How do brands pay?', a: 'By M-Pesa. When a brand funds a deal they get a payment prompt on their phone, and the deal shows as funded once the payment is confirmed.' },
  { q: 'When does the creator get paid?', a: 'As soon as the brand approves the delivered work. The payout is sent to the M-Pesa number saved in the creator’s settings.' },
  { q: 'What if the work isn’t delivered or isn’t what was agreed?', a: 'Either side can open a dispute on a funded deal. The money stays in escrow while it is reviewed, and it is either released to the creator or refunded to the brand in full.' },
  { q: 'Can I message before agreeing to a deal?', a: 'Yes. Brands and creators can chat, share files and agree on details before a proposal is accepted.' },
]
