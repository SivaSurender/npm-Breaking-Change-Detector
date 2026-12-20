import { z } from 'zod'

export const checkout = z.object({
  address: z.string().ip(),
  email: z.string().email()
})
