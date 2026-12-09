export interface PreflightArtifact {
  path: string;
  sha256: string | null;
  bytes: number | null;
}

export interface PreflightInput {
  config: Record<string, unknown>;
  localConfig?: Record<string, unknown>;
  stagingConfig?: Record<string, unknown>;
  migrationNames: string[];
  migrationFiles: PreflightArtifact[];
  artifactFiles: Array<string | PreflightArtifact>;
  clientSecretBindingNames?: string[];
  applicationVersion?: string;
  configSha256?: string | null;
  configSource?: "repository" | "external";
  dependencyLockSha256?: string | null;
  dependencyLockVersion?: number | null;
  dependencyRootVersion?: string | null;
  sourceSha?: string;
  sourceTree?: string;
  workingTreeClean?: boolean;
}

export interface PreflightResult {
  status: "ready_for_owner_review" | "blocked";
  releaseQualified: false;
  productionDeploymentAuthorized: false;
  deploymentPerformed: false;
  issues: string[];
  artifacts: PreflightArtifact[];
  candidateManifestSha256: string;
  [key: string]: unknown;
}

export function evaluateReleasePreflight(input: PreflightInput): PreflightResult;
export function findClientSecretBindings(directory: string): string[];
export function parseJsonc(source: string): unknown;
