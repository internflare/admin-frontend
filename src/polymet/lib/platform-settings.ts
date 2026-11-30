import { z } from "zod";
import { apiClient } from "@/polymet/lib/api-client";
import { invalidResponse, mutateAdmin } from "@/polymet/lib/admin-service";

const platformSchema = z.object({
  name: z.string().min(2).max(120),
  supportEmail: z.string().email(),
  maintenanceEnabled: z.boolean(),
  maintenanceMessage: z.string().min(1).max(1000),
});
const securitySchema = z.object({
  adminSessionMinutes: z.number().int().min(5).max(480),
  passwordMinLength: z.number().int().min(8).max(128),
});
const configurationSchema = z.object({
  success: z.literal(true),
  settings: z.object({
    platform: platformSchema,
    security: securitySchema,
    revision: z.number().int().nonnegative(),
    updatedAt: z.string().datetime(),
  }),
  authentication: z.object({
    emailVerificationRequired: z.literal(true),
    adminSignIn: z.literal("email_otp"),
    otpLength: z.literal(6),
    otpExpiresSeconds: z.literal(300),
    otpAttempts: z.literal(5),
  }),
});

export type PlatformSettings = z.infer<typeof platformSchema>;
export type SecuritySettings = z.infer<typeof securitySchema>;
export type ConfigurationResponse = z.infer<typeof configurationSchema>;

export function readConfiguration(response: unknown): ConfigurationResponse {
  const parsed = configurationSchema.safeParse(response);
  if (!parsed.success) invalidResponse("/settings/configuration");
  return parsed.data;
}

export async function fetchConfiguration(signal: AbortSignal) {
  return readConfiguration(await apiClient.get<unknown>("/settings/configuration", { signal }));
}

export async function savePlatform(platform: PlatformSettings, expectedRevision: number, reason: string) {
  return readConfiguration(await mutateAdmin("/settings/platform", { platform, expectedRevision, reason }, "patch"));
}

export async function saveSecurity(security: SecuritySettings, expectedRevision: number, reason: string) {
  return readConfiguration(await mutateAdmin("/settings/security", { security, expectedRevision, reason }, "patch"));
}

export async function revokeSessions(audience: "admins" | "users", reason: string) {
  const response = await mutateAdmin("/settings/security/revoke-sessions", { audience, reason, acknowledged: true });
  if (response.audience !== audience || typeof response.revokedCount !== "number" ||
      !Number.isSafeInteger(response.revokedCount) || response.revokedCount < 0)
    invalidResponse("/settings/security/revoke-sessions");
  return response.revokedCount;
}
