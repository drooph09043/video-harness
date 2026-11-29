import { z } from "zod";

/** Named camera positions a `camera` beat can ask for. Kept closed and small. */
export const cameraTargetSchema = z.enum([
  "wide",
  "close",
  "left",
  "right",
  "up",
  "down",
  "reset",
]);
export type CameraTarget = z.infer<typeof cameraTargetSchema>;

export const CAMERA_TARGETS_LIST = cameraTargetSchema.options.join(", ");
