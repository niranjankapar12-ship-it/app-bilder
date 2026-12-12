import { useState } from 'react';
import { Check, Copy, FileCode2, KeyRound } from 'lucide-react';
import type { ConfigStatus } from '../types';

interface WorkflowPanelProps {
  workflowYaml: string;
  configStatus: ConfigStatus | null;
}

export function WorkflowPanel({ workflowYaml, configStatus }: WorkflowPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(workflowYaml);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              GitHub Actions Build Workflow
            </h2>
            <p className="text-xs text-slate-500 font-mono truncate mt-0.5">
              .github/workflows/build-apk.yml · Ubuntu Latest · JDK 17 · Cordova Android
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy YAML'}
          </button>
        </div>

        <pre className="p-6 text-xs leading-relaxed font-mono text-slate-800 bg-slate-50 overflow-x-auto max-h-[620px]">
          <code>{workflowYaml}</code>
        </pre>
      </section>

      <aside className="lg:col-span-4 space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-3">
            <KeyRound className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Server Configuration</h3>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            Cloud APK compilation dispatches this workflow to your GitHub repository via server-side environment variables.
          </p>

          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="font-mono text-xs text-slate-600">GITHUB_TOKEN</dt>
              <dd className="text-xs font-medium text-slate-900">
                {configStatus?.hasToken ? 'Configured on server' : 'Not set'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="font-mono text-xs text-slate-600">GITHUB_OWNER</dt>
              <dd className="font-mono text-xs text-slate-900 truncate">
                {configStatus?.owner || 'Not set'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="font-mono text-xs text-slate-600">GITHUB_REPO</dt>
              <dd className="font-mono text-xs text-slate-900 truncate">
                {configStatus?.repo || 'Not set'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="font-mono text-xs text-slate-600">GITHUB_REF</dt>
              <dd className="font-mono text-xs text-slate-900">{configStatus?.ref || 'main'}</dd>
            </div>
          </dl>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-3">
            <FileCode2 className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Pipeline Stages</h3>
          </div>
          <ol className="space-y-3 text-sm text-slate-600">
            <li>
              <span className="font-medium text-slate-900">01. Runtime Provisioning</span>
              <p className="text-xs text-slate-500 mt-0.5">
                Installs Node.js 20, Temurin JDK 17, Android SDK, and Apache Cordova CLI.
              </p>
            </li>
            <li>
              <span className="font-medium text-slate-900">02. Cordova Project Assembly</span>
              <p className="text-xs text-slate-500 mt-0.5">
                Generates the Android platform wrapper and writes your URL redirect or custom HTML into www/index.html.
              </p>
            </li>
            <li>
              <span className="font-medium text-slate-900">03. Gradle APK Compilation</span>
              <p className="text-xs text-slate-500 mt-0.5">
                Compiles app-debug.apk and publishes it as a downloadable GitHub Actions artifact.
              </p>
            </li>
          </ol>
        </section>
      </aside>
    </div>
  );
}
