import { z } from 'zod'

export const checkout = z.object({
  email: z.string().email()
})
