import { z } from "zod";

export const castEntrySchema = z.object({
  voice: z.string(),
  personality: z.string(),
  speakingStyle: z.string(),
});
export type CastEntry = z.infer<typeof castEntrySchema>;

// cast.json: character name -> cast entry.
export const castSchema = z.record(z.string(), castEntrySchema);
export type Cast = z.infer<typeof castSchema>;
