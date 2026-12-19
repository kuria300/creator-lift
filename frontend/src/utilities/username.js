import { uniqueNamesGenerator, colors, animals } from 'unique-names-generator'

// Username suggestions for the signup form. Every result fits the signup rule: starts with a letter,
// 5–15 letters/numbers (AuthSchema.js / Usernames.PATTERN on the backend).
//   from the email:   wanjiku.kamau@gmail.com -> WanjikuK27
//   before an email:  unique-names-generator picks <word><word><2 digits>, e.g. CheerfulReel42 or AmberOtter07

const MAX = 15
const PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{4,14}$/

// the second word follows the role so suggestions read like a creator or a brand
const ROLE_WORDS = {
  creator: ['Reel', 'Lens', 'Story', 'Studio', 'Frame', 'Vlog', 'Beat', 'Pixel', 'Muse', 'Clip', 'Creates', 'Voice', 'Snap', 'Vibes'],
  brand: ['Labs', 'Works', 'Studio', 'Hub', 'House', 'Goods', 'Market', 'Co', 'Brand', 'Ventures', 'Supply'],
}

// the library's own adjective list includes words nobody wants as a username (dead, drunk, ugly, criminal...),
// so it gets this hand-picked friendly subset instead; its colors are fine, its animals are filtered below
const FRIENDLY = [
  'able', 'active', 'adorable', 'agile', 'alert', 'amazing', 'ambitious', 'artistic', 'awesome', 'balanced', 'bold',
  'brainy', 'brave', 'breezy', 'bright', 'brilliant', 'bubbly', 'calm', 'capable', 'charming', 'cheerful', 'chief',
  'classic', 'clever', 'coastal', 'colorful', 'confident', 'cool', 'cosmic', 'creative', 'cuddly', 'curious', 'cute',
  'daring', 'dazzling', 'decisive', 'delightful', 'devoted', 'digital', 'dynamic', 'eager', 'easy', 'elegant',
  'energetic', 'epic', 'exotic', 'fair', 'famous', 'fancy', 'fantastic', 'fearless', 'fierce', 'fine', 'flying',
  'fresh', 'friendly', 'fun', 'funny', 'fuzzy', 'gentle', 'genuine', 'giant', 'glad', 'gleaming', 'glorious',
  'golden', 'good', 'gorgeous', 'graceful', 'grand', 'grateful', 'great', 'handy', 'happy', 'helpful', 'heroic',
  'honest', 'humble', 'ideal', 'jolly', 'joyous', 'keen', 'kind', 'lively', 'lovely', 'loyal', 'lucky', 'magic',
  'magnetic', 'majestic', 'mellow', 'melodic', 'mighty', 'mindful', 'modern', 'musical', 'neat', 'nice', 'noble',
  'peaceful', 'perfect', 'playful', 'pleasant', 'polite', 'popular', 'positive', 'precious', 'prime', 'proud',
  'quick', 'quiet', 'radiant', 'rapid', 'rare', 'ready', 'real', 'relaxed', 'rising', 'robust', 'royal', 'sharp',
  'shiny', 'simple', 'sincere', 'skilled', 'sleek', 'smart', 'smiling', 'smooth', 'snappy', 'social', 'solar',
  'sparkling', 'special', 'speedy', 'splendid', 'steady', 'stellar', 'striking', 'strong', 'sunny', 'super',
  'superb', 'sweet', 'swift', 'tidy', 'tropical', 'trusty', 'ultimate', 'unique', 'upbeat', 'urban', 'valiant',
  'vibrant', 'vital', 'vivid', 'warm', 'wealthy', 'whimsical', 'wise', 'witty', 'wonderful', 'worthy', 'youthful',
  'zany', 'zealous', 'zesty', 'zippy',
]

// the library's animals, minus pests, insults and textbook words nobody would pick (bedbug, rat, booby, felidae...)
const NOT_FOR_NAMES = new Set([
  'aphid', 'bedbug', 'booby', 'bovid', 'bug', 'canid', 'canidae', 'cattle', 'centipede', 'cephalopod', 'cockroach',
  'cow', 'donkey', 'earthworm', 'earwig', 'felidae', 'flea', 'fly', 'galliform', 'gayal', 'hookworm', 'leech',
  'louse', 'mammal', 'marsupial', 'mite', 'mosquito', 'mule', 'ox', 'pig', 'pinniped', 'planarian', 'primate',
  'quelea', 'rat', 'reptile', 'rodent', 'roundworm', 'silverfish', 'skunk', 'slug', 'tahr', 'takin', 'termite',
  'tick', 'urial', 'vulture', 'worm', 'xerinae', 'amphibian', 'asp', 'aardwolf', 'lamprey', 'barnacle', 'limpet',
])
const NICE_ANIMALS = animals.filter((a) => !NOT_FOR_NAMES.has(a))

const twoDigits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 100).padStart(2, '0')
const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

// "wanjiku.kamau+promo@gmail.com" -> "WanjikuK"; null when the email has too few letters to build on
export function baseFromEmail(email) {
  const local = (email || '').split('@')[0].split('+')[0]
  const parts = local.split(/[^a-zA-Z]+/).filter(Boolean)
  if (!parts.length) return null

  const [first, second] = parts
  // first name (shortened to leave room) + last initial, like most apps: christopherson.l -> ChristopherL
  let base = capital(first).slice(0, second ? MAX - 3 : MAX - 2)
  if (second) base += second.charAt(0).toUpperCase()
  if (base.length < 3) return null
  return base.slice(0, MAX - 2)
}

// half the time a describer + role word (CheerfulReel42), half the time a colour + animal (AmberOtter07)
export function randomUsername(role) {
  const roleWords = ROLE_WORDS[role] ?? ROLE_WORDS.creator
  for (;;) {
    const coin = crypto.getRandomValues(new Uint8Array(1))[0] % 2
    const dictionaries = coin ? [FRIENDLY, roleWords] : [colors, NICE_ANIMALS]
    const name = uniqueNamesGenerator({ dictionaries, separator: '', style: 'capital', length: 2 }) + twoDigits()
    if (name.length <= MAX && PATTERN.test(name)) return name  // skips the few long adjective pairs
  }
}

// email-based when the email gives us a name, otherwise a random one
export function suggestUsername({ email, role }) {
  const base = baseFromEmail(email)
  if (!base) return randomUsername(role)
  return base + twoDigits()  // base is 3–13 letters, so this is always 5–15
}
