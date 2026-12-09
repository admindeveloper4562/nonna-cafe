export const ownerEmailRolloutKeys: readonly string[];
export const ownerEmailTables: readonly string[];
export function ownerEmailRolloutBindings(
  input: Readonly<Record<string, string | undefined>>,
  context: Readonly<{
    profile: string; website: string; ownerMfaRollout: string; ownerAddress: string;
    origin: string; wallKey: string; ownerKey: string; now?: number; legacyApproval?: string;
  }>,
): Record<string, string>;
