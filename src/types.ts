export type AppMode = 'url' | 'html';

export type StudioTab = 'builder' | 'workflow' | 'export' | 'history';

export interface AppConfig {
  appName: string;
  packageId: string;
  version: string;
  mode: AppMode;
  themeColor: string;
  appUrl: string;
  htmlCode: string;
  showAppBar: boolean;
}

export interface ConfigStatus {
  configured: boolean;
  hasToken: boolean;
  owner: string | null;
  repo: string | null;
  ref: string;
  workflowFile: string;
}

export type BuildPhase =
  | 'idle'
  | 'dispatching'
  | 'queued'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'unconfigured';

export interface BuildState {
  phase: BuildPhase;
  message: string;
  runId?: number;
  htmlUrl?: string;
  downloadUrl?: string;
  artifactName?: string;
  artifactSizeBytes?: number;
  elapsedSeconds?: number;
}

export interface WorkflowRunItem {
  id: number;
  runNumber: number;
  status: string;
  conclusion: string | null;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  event: string;
  branch: string;
  artifact: {
    id: number;
    name: string;
    sizeInBytes: number;
  } | null;
  downloadUrl: string | null;
}
