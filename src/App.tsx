import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FolderArchive,
  Loader2,
  Rocket,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { BuildHistoryPanel } from './components/BuildHistoryPanel';
import { ExportPanel } from './components/ExportPanel';
import { MobilePreview } from './components/MobilePreview';
import { WorkflowPanel } from './components/WorkflowPanel';
import {
  DEFAULT_APP_CONFIG,
  HTML_STARTER_TEMPLATES,
  exportCordovaZip,
  formatBytes,
  generatePackageIdFromName,
  isSafeHttpUrl,
  isValidPackageId,
} from './lib/cordovaTemplates';
import type { AppConfig, BuildState, ConfigStatus, StudioTab } from './types';

const STORAGE_KEY = 'appforge_studio_draft_v1';

const FALLBACK_WORKFLOW_YAML = `name: Build Android APK

on:
  workflow_dispatch:
    inputs:
      app_name:
        description: 'Name of the App'
        required: true
      package_id:
        description: 'Package ID (e.g. com.user.myapp)'
        required: true
      app_mode:
        description: 'url or html'
        required: true
      app_content:
        description: 'Website URL or Base64 HTML code'
        required: true
      theme_color:
        description: 'Primary theme hex color'
        required: false
        default: '#2563eb'

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Setup Java JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'
      - name: Setup Android SDK
        uses: android-actions/setup-android@v3
      - name: Install Cordova
        run: npm install -g cordova
      - name: Create & Configure Cordova Project
        env:
          APP_NAME: \${{ github.event.inputs.app_name }}
          PACKAGE_ID: \${{ github.event.inputs.package_id }}
          APP_MODE: \${{ github.event.inputs.app_mode }}
          APP_CONTENT: \${{ github.event.inputs.app_content }}
          THEME_COLOR: \${{ github.event.inputs.theme_color }}
        run: |
          cordova create app_project "$PACKAGE_ID" "$APP_NAME"
          cd app_project
          cordova platform add android
          cordova build android
      - name: Upload Generated APK
        uses: actions/upload-artifact@v4
        with:
          name: \${{ github.event.inputs.app_name }}-APK
          path: app_project/platforms/android/app/build/outputs/apk/debug/app-debug.apk
`;

const THEME_SWATCHES = ['#2563eb', '#0f172a', '#059669', '#dc2626'];

function loadSavedConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APP_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    return {
      appName: typeof parsed.appName === 'string' ? parsed.appName : DEFAULT_APP_CONFIG.appName,
      packageId:
        typeof parsed.packageId === 'string' ? parsed.packageId : DEFAULT_APP_CONFIG.packageId,
      version: typeof parsed.version === 'string' ? parsed.version : DEFAULT_APP_CONFIG.version,
      mode: parsed.mode === 'url' || parsed.mode === 'html' ? parsed.mode : DEFAULT_APP_CONFIG.mode,
      themeColor:
        typeof parsed.themeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.themeColor)
          ? parsed.themeColor
          : DEFAULT_APP_CONFIG.themeColor,
      appUrl: typeof parsed.appUrl === 'string' ? parsed.appUrl : DEFAULT_APP_CONFIG.appUrl,
      htmlCode: typeof parsed.htmlCode === 'string' ? parsed.htmlCode : DEFAULT_APP_CONFIG.htmlCode,
      showAppBar:
        typeof parsed.showAppBar === 'boolean' ? parsed.showAppBar : DEFAULT_APP_CONFIG.showAppBar,
    };
  } catch {
    return DEFAULT_APP_CONFIG;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('builder');
  const [config, setConfig] = useState<AppConfig>(loadSavedConfig);
  const [configStatus, setConfigStatus] = useState<ConfigStatus | null>(null);
  const [workflowYaml, setWorkflowYaml] = useState<string>(FALLBACK_WORKFLOW_YAML);
  const [buildState, setBuildState] = useState<BuildState>({ phase: 'idle', message: '' });
  const [exportingZip, setExportingZip] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const buildStartedAtRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    let active = true;
    fetch('/api/config-status')
      .then((res) => res.json())
      .then((data: ConfigStatus) => {
        if (active) setConfigStatus(data);
      })
      .catch(() => {
        // ignore startup check errors
      });

    fetch('/api/workflow-template')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { content?: string } | null) => {
        if (active && data?.content) setWorkflowYaml(data.content);
      })
      .catch(() => {
        // fallback copy already initialized
      });

    return () => {
      active = false;
    };
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const packageIdValid = isValidPackageId(config.packageId);
  const urlValid = config.mode === 'url' ? isSafeHttpUrl(config.appUrl) : true;
  const htmlBytes = new TextEncoder().encode(config.htmlCode).length;
  const formValid =
    config.appName.trim().length > 0 &&
    packageIdValid &&
    (config.mode === 'url' ? urlValid : config.htmlCode.trim().length > 0);

  const isBuilding =
    buildState.phase === 'dispatching' ||
    buildState.phase === 'queued' ||
    buildState.phase === 'in_progress';

  const startPollingStatus = useCallback(() => {
    stopPolling();
    buildStartedAtRef.current = Date.now();

    elapsedTimerRef.current = window.setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - buildStartedAtRef.current) / 1000);
      setBuildState((prev) => ({ ...prev, elapsedSeconds }));
    }, 1000);

    const checkOnce = async () => {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        if (!res.ok) return;

        if (data.status === 'completed' && data.conclusion === 'success') {
          stopPolling();
          setBuildState({
            phase: 'completed',
            message: 'APK build complete and ready to download.',
            runId: data.runId,
            htmlUrl: data.htmlUrl,
            downloadUrl: data.downloadUrl,
            artifactName: data.artifact?.name,
            artifactSizeBytes: data.artifact?.sizeInBytes,
            elapsedSeconds: Math.floor((Date.now() - buildStartedAtRef.current) / 1000),
          });
        } else if (data.status === 'completed') {
          stopPolling();
          setBuildState({
            phase: 'failed',
            message: `Cloud build finished with status: ${data.conclusion || 'failure'}.`,
            runId: data.runId,
            htmlUrl: data.htmlUrl,
            elapsedSeconds: Math.floor((Date.now() - buildStartedAtRef.current) / 1000),
          });
        } else if (data.status === 'in_progress') {
          setBuildState((prev) => ({
            ...prev,
            phase: 'in_progress',
            message: 'Compiling Android APK on GitHub Actions...',
            runId: data.runId,
            htmlUrl: data.htmlUrl,
          }));
        } else {
          setBuildState((prev) => ({
            ...prev,
            phase: 'queued',
            message: 'Waiting for GitHub Actions runner...',
            runId: data.runId,
            htmlUrl: data.htmlUrl,
          }));
        }
      } catch {
        // continue polling on transient network blip
      }
    };

    pollTimerRef.current = window.setInterval(checkOnce, 6000);
  }, [stopPolling]);

  const handleStartBuild = async () => {
    setActiveTab('builder');
    if (!formValid || isBuilding) return;

    setBuildState({
      phase: 'dispatching',
      message: 'Dispatching build job to GitHub Actions...',
      elapsedSeconds: 0,
    });

    try {
      const res = await fetch('/api/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: config.appName.trim(),
          packageId: config.packageId.trim(),
          mode: config.mode,
          content: config.mode === 'url' ? config.appUrl.trim() : config.htmlCode,
          themeColor: config.themeColor,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.code === 'GITHUB_NOT_CONFIGURED') {
          setBuildState({
            phase: 'unconfigured',
            message:
              data.error ||
              'Cloud build requires GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO in server environment secrets.',
          });
        } else {
          setBuildState({
            phase: 'failed',
            message: data.error || 'Failed to start cloud build.',
          });
        }
        return;
      }

      setBuildState({
        phase: 'queued',
        message: 'Build queued on GitHub Actions (typically takes ~2 minutes)...',
        elapsedSeconds: 0,
      });
      startPollingStatus();
    } catch {
      setBuildState({
        phase: 'failed',
        message: 'Network error while dispatching build request.',
      });
    }
  };

  const handleExportZip = async () => {
    setExportingZip(true);
    try {
      const blob = await exportCordovaZip(config, workflowYaml);
      const url = URL.createObjectURL(blob);
      const slug = (config.appName || 'cordova-app')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${slug || 'cordova-app'}-project.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingZip(false);
    }
  };

  const handleResetDefaults = () => {
    stopPolling();
    setConfig(DEFAULT_APP_CONFIG);
    setBuildState({ phase: 'idle', message: '' });
  };

  const navItems: Array<{ id: StudioTab; label: string }> = [
    { id: 'builder', label: 'Builder' },
    { id: 'workflow', label: 'Workflow YAML' },
    { id: 'export', label: 'Project Export' },
    { id: 'history', label: 'Build History' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900">
      {/* Top Bar Contract: Zone 1 Brand — Zone 2 4 Nav Links — Zone 3 1 Primary Action */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#builder"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('builder');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            AppForge Studio
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleStartBuild}
              disabled={!formValid || isBuilding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBuilding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Rocket className="w-4 h-4" />
              )}
              {isBuilding ? 'Building APK' : 'Build APK'}
            </button>
          </div>
        </div>

        {/* Mobile Tab Row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 px-4 flex items-center gap-4 overflow-x-auto"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-8">
        {activeTab === 'builder' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Workspace: App Configuration & Code Editor */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900">
                    Android App & APK Builder
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Cordova Android · WebView Wrapper · Cloud Compilation
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="appName" className="block text-xs font-medium text-slate-700 mb-1.5">
                    App Name
                  </label>
                  <input
                    id="appName"
                    type="text"
                    maxLength={60}
                    value={config.appName}
                    onChange={(e) => setConfig((prev) => ({ ...prev, appName: e.target.value }))}
                    placeholder="My Awesome App"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="packageId" className="block text-xs font-medium text-slate-700">
                      Package ID
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          packageId: generatePackageIdFromName(prev.appName),
                        }))
                      }
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      Auto-generate
                    </button>
                  </div>
                  <input
                    id="packageId"
                    type="text"
                    maxLength={100}
                    value={config.packageId}
                    onChange={(e) => setConfig((prev) => ({ ...prev, packageId: e.target.value }))}
                    placeholder="com.company.myapp"
                    className={`w-full px-3.5 py-2 text-sm font-mono rounded-lg border bg-white text-slate-900 focus:outline-none focus:ring-2 ${
                      packageIdValid
                        ? 'border-slate-300 focus:ring-blue-600/20 focus:border-blue-600'
                        : 'border-red-400 focus:ring-red-500/20 focus:border-red-600'
                    }`}
                  />
                  {!packageIdValid && (
                    <p className="text-xs text-red-600 mt-1">
                      Use reverse-domain format such as com.company.myapp
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="appVersion" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Version
                  </label>
                  <input
                    id="appVersion"
                    type="text"
                    maxLength={20}
                    value={config.version}
                    onChange={(e) => setConfig((prev) => ({ ...prev, version: e.target.value }))}
                    placeholder="1.0.0"
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="themeColor" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Header Theme Color
                  </label>
                  <div className="flex items-center gap-2.5">
                    <input
                      id="themeColor"
                      type="color"
                      value={config.themeColor}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, themeColor: e.target.value }))
                      }
                      className="w-10 h-9 p-0.5 rounded-lg border border-slate-300 bg-white cursor-pointer shrink-0"
                    />
                    <span className="font-mono text-xs text-slate-700 uppercase tabular-nums min-w-[68px]">
                      {config.themeColor}
                    </span>
                    <div className="flex items-center gap-1.5 ml-auto">
                      {THEME_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          aria-label={`Select color ${swatch}`}
                          onClick={() => setConfig((prev) => ({ ...prev, themeColor: swatch }))}
                          className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                            config.themeColor.toLowerCase() === swatch
                              ? 'border-slate-900 scale-110'
                              : 'border-slate-200 hover:scale-105'
                          }`}
                          style={{ backgroundColor: swatch }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-700">App Source Type</span>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, mode: 'url' }))}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.mode === 'url'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Website URL
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, mode: 'html' }))}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.mode === 'html'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Custom HTML / CSS / JS
                    </button>
                  </div>
                </div>

                {config.mode === 'url' ? (
                  <div>
                    <label htmlFor="appUrl" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Website URL
                    </label>
                    <input
                      id="appUrl"
                      type="url"
                      value={config.appUrl}
                      onChange={(e) => setConfig((prev) => ({ ...prev, appUrl: e.target.value }))}
                      placeholder="https://example.com"
                      className={`w-full px-3.5 py-2 text-sm font-mono rounded-lg border bg-white text-slate-900 focus:outline-none focus:ring-2 ${
                        urlValid
                          ? 'border-slate-300 focus:ring-blue-600/20 focus:border-blue-600'
                          : 'border-red-400 focus:ring-red-500/20 focus:border-red-600'
                      }`}
                    />
                    {!urlValid && (
                      <p className="text-xs text-red-600 mt-1">
                        Enter a valid URL starting with https:// or http://
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="htmlCode" className="text-xs font-medium text-slate-700">
                        Custom HTML / CSS / JS
                      </label>
                      <div className="flex items-center gap-2">
                        {HTML_STARTER_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, htmlCode: tpl.code }))}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <textarea
                      id="htmlCode"
                      value={config.htmlCode}
                      onChange={(e) => setConfig((prev) => ({ ...prev, htmlCode: e.target.value }))}
                      spellCheck={false}
                      className="w-full h-72 p-3.5 text-xs leading-relaxed font-mono rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-y"
                    />

                    <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                      <span>{config.htmlCode.split('\n').length} lines</span>
                      <span>{formatBytes(htmlBytes)} / 45 KB cloud input limit</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-6 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartBuild}
                    disabled={!formValid || isBuilding}
                    className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isBuilding ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Rocket className="w-4 h-4" />
                    )}
                    {isBuilding ? 'Compiling APK on Cloud...' : 'Generate & Download APK'}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportZip}
                    disabled={exportingZip || !formValid}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FolderArchive className="w-4 h-4" />
                    {exportingZip ? 'Exporting...' : 'Export Cordova ZIP'}
                  </button>
                </div>

                <p className="text-xs text-slate-500">
                  {configStatus?.configured
                    ? `Cloud target: ${configStatus.owner}/${configStatus.repo} (${configStatus.ref}) · GitHub Actions`
                    : 'Cloud target: Not configured on server · Export Cordova ZIP or configure GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO'}
                </p>

                {buildState.phase !== 'idle' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-lg border p-4 text-sm ${
                      buildState.phase === 'completed'
                        ? 'border-green-200 bg-green-50/70 text-green-900'
                        : buildState.phase === 'failed'
                        ? 'border-red-200 bg-red-50/70 text-red-900'
                        : buildState.phase === 'unconfigured'
                        ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        {buildState.phase === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                        ) : buildState.phase === 'failed' ? (
                          <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                        ) : buildState.phase === 'unconfigured' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                        )}
                        <div>
                          <p className="font-medium">{buildState.message}</p>
                          {(buildState.elapsedSeconds !== undefined || buildState.artifactSizeBytes) && (
                            <p className="text-xs opacity-80 font-mono tabular-nums mt-1">
                              {buildState.elapsedSeconds !== undefined &&
                                `Elapsed: ${buildState.elapsedSeconds}s`}
                              {buildState.elapsedSeconds !== undefined &&
                                buildState.artifactSizeBytes &&
                                ' · '}
                              {buildState.artifactSizeBytes &&
                                `Bundle size: ${formatBytes(buildState.artifactSizeBytes)}`}
                            </p>
                          )}
                        </div>
                      </div>

                      {buildState.htmlUrl && (
                        <a
                          href={buildState.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium underline whitespace-nowrap shrink-0"
                        >
                          Logs
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {buildState.phase === 'completed' && buildState.downloadUrl && (
                      <div className="mt-3 pt-3 border-t border-green-200/80 flex flex-wrap items-center gap-3">
                        <a
                          href={buildState.downloadUrl}
                          download
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download APK Bundle (.zip)
                        </a>
                        {buildState.artifactName && (
                          <span className="text-xs font-mono text-green-800">
                            {buildState.artifactName}
                          </span>
                        )}
                      </div>
                    )}

                    {buildState.phase === 'unconfigured' && (
                      <div className="mt-3 pt-3 border-t border-amber-200/80 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleExportZip}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <FolderArchive className="w-3.5 h-3.5" />
                          Download Cordova Project (.zip)
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('workflow')}
                          className="text-xs font-medium underline text-amber-900 cursor-pointer"
                        >
                          View Workflow Setup
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Focal Anchor Live Mobile Preview */}
            <div className="lg:col-span-5">
              <MobilePreview
                config={config}
                onToggleAppBar={() =>
                  setConfig((prev) => ({ ...prev, showAppBar: !prev.showAppBar }))
                }
              />
            </div>
          </div>
        )}

        {activeTab === 'workflow' && (
          <WorkflowPanel workflowYaml={workflowYaml} configStatus={configStatus} />
        )}

        {activeTab === 'export' && (
          <ExportPanel config={config} workflowYaml={workflowYaml} />
        )}

        {activeTab === 'history' && (
          <BuildHistoryPanel onGoToBuilder={() => setActiveTab('builder')} />
        )}
      </main>
    </div>
  );
}
