import { z } from "zod";

// PHP uses mb_strlen (Unicode code points), not UTF-16 code units.
const chars = (value: string) => Array.from(value).length;
const nonblank = (limit: number) => z.string().refine(
  (value) => value.trim().length > 0 && chars(value) <= limit,
  `Must be nonempty and at most ${limit} characters`,
);

export const createRequestSchema = z.object({
  email: z.string().email().refine((value) => Buffer.byteLength(value, "utf8") <= 254, "At most 254 bytes")
    .describe("Your clients' registered AIRONIK email address; at most 254 bytes."),
  bot_name: nonblank(100).describe("Bot name for your clients; at most 100 characters."),
  external_bot_id: nonblank(191).describe("Bot identifier in your service; at most 191 characters. Together with email, identifies repeated requests."),
  description: z.string().refine((value) => chars(value) <= 4000, "At most 4000 characters").optional()
    .describe("Optional description, at most 4000 characters; AIRONIK defaults to an empty string."),
}).strict();

export const requestStatusSchema = z.object({
  request_id: z.string().uuid().describe("The id returned when creating the connection request."),
}).strict();

export const listBotsSchema = z.object({}).strict();
