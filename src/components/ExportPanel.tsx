import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  exportCordovaZip,
  generateCordovaConfigXml,
  generateCordovaIndexHtml,
  generateCordovaPackageJson,
} from '../lib/cordovaTemplates';
import type { AppConfig } from '../types';

interface ExportPanelProps {
  config: AppConfig;
  workflowYaml: string;
}

type ExportFileKey = 'config.xml' | 'www/index.html' | 'package.json' | '.github/workflows/build-apk.yml';

export function ExportPanel({ config, workflowYaml }: ExportPanelProps) {
  const [selectedFile, setSelectedFile] = useState<ExportFileKey>('config.xml');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const generatedFiles = useMemo<Record<ExportFileKey, string>>(
    () => ({
      'config.xml': generateCordovaConfigXml(config),
      'www/index.html': generateCordovaIndexHtml(config),
      'package.json': generateCordovaPackageJson(config),
      '.github/workflows/build-apk.yml': workflowYaml,
    }),
    [config, workflowYaml]
  );

  const fileNames: ExportFileKey[] = [
    'config.xml',
    'www/index.html',
    'package.json',
    '.github/workflows/build-apk.yml',
  ];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedFiles[selectedFile]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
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
      setDownloading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Cordova Project Export</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {config.appName || 'My Awesome App'} · {config.packageId} · v{config.version}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {downloading ? 'Packaging ZIP...' : 'Download Project (.zip)'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <nav
          aria-label="Project files"
          className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 space-y-1 bg-slate-50/50"
        >
          {fileNames.map((file) => {
            const active = selectedFile === file;
            return (
              <button
                key={file}
                type="button"
                onClick={() => setSelectedFile(file)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono truncate transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white font-medium'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {file}
              </button>
            );
          })}
        </nav>

        <div className="lg:col-span-9 flex flex-col">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
            <span className="font-mono text-xs text-slate-600 truncate">{selectedFile}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy File'}
            </button>
          </div>
          <pre className="p-6 text-xs leading-relaxed font-mono text-slate-800 bg-slate-50 overflow-x-auto max-h-[540px]">
            <code>{generatedFiles[selectedFile]}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
