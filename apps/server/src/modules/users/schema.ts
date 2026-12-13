import { z } from "@hono/zod-openapi";

const myAccountProfileSchema = z.object({
  createdAt: z.string().datetime().openapi({
    description: "Account creation timestamp",
  }),
  email: z.email().openapi({
    description: "User email address",
    example: "user@example.com",
  }),
  emailVerified: z.boolean().openapi({
    description: "Whether the email is verified",
  }),
  id: z.string().openapi({
    description: "User ID",
    example: "usr_abc123",
  }),
  image: z.string().nullable().openapi({
    description: "Avatar image URL",
  }),
  name: z.string().openapi({
    description: "User display name",
    example: "John Doe",
  }),
  updatedAt: z.string().datetime().openapi({
    description: "Last profile update timestamp",
  }),
});

export const getMyAccountResponseSchema = z.object({
  notifications: z.object({
    unreadCount: z.number().int().min(0).openapi({
      description: "Number of unread notifications",
    }),
  }),
  profile: myAccountProfileSchema,
});
