import z from 'zod'

// same topics and limits as ContactSerializer in the backend
export const CONTACT_TOPICS = ['General question', 'Creator account', 'Brand account', 'Payments and escrow', 'Report a problem', 'Partnerships']

export const ContactSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100, 'Keep your name under 100 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  topic: z.enum(CONTACT_TOPICS, { message: 'Choose a topic' }),
  message: z.string().trim().min(10, 'Tell us a bit more (at least 10 characters)').max(3000, 'Keep your message under 3,000 characters'),
})
