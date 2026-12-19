import z from 'zod'

// same values as Offers.CONTENT_TYPE_CHOICES in the backend
export const CONTENT_TYPES = [
  { value: 'video', label: 'Video' },
  { value: 'photography', label: 'Photography' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'social', label: 'Social' },
  { value: 'other', label: 'Other' },
]
const contentTypeValues = CONTENT_TYPES.map((type) => type.value)

// same values as Requests.PLATFORM_CHOICES (and the request_platform enum in Postgres)
export const PLATFORMS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'youtube', label: 'YouTube' },
]
const platformValues = PLATFORMS.map((platform) => platform.value)

export const MAX_TAGS = 5

const tags = z
  .array(z.string().trim().min(1).max(30, { message: "Each tag must be 30 characters or less" }))
  .max(MAX_TAGS, { message: `Up to ${MAX_TAGS} tags` })

// number inputs arrive as strings; coerce, then empty ("" -> 0) fails the min check with a clear message
const amount = z.coerce
  .number({ message: "Enter an amount" })
  .min(1, { message: "Amount must be at least KES 1" })
  .max(99999999, { message: "Amount is too large" })

export const OfferSchema = z.object({
  title: z.string().trim().min(3, { message: "Title must be at least 3 characters" }).max(255),
  description: z.string().trim().max(2000, { message: "Description must be 2000 characters or less" }),
  amount,
  delivery_days: z.coerce
    .number({ message: "Enter delivery days" })
    .int({ message: "Delivery days must be a whole number" })
    .min(1, { message: "Delivery takes at least 1 day" })
    .max(365, { message: "Delivery can't be more than 365 days" }),
  content_type: z.enum(contentTypeValues, { message: "Choose a content type" }),
  tags,
})

export const RequestSchema = z.object({
  title: z.string().trim().min(3, { message: "Title must be at least 3 characters" }).max(255),
  description: z.string().trim().max(2000, { message: "Description must be 2000 characters or less" }),
  amount,
  platform: z.union([z.enum(platformValues), z.literal('')]),
  deadline: z
    .string()
    // compare as YYYY-MM-DD strings in local time, the same way the date input gives it
    .refine((value) => !value || value >= new Date().toLocaleDateString('en-CA'), { message: "Deadline can't be in the past" }),
  content_type: z.union([z.enum(contentTypeValues), z.literal('')]),
  tags,
})
