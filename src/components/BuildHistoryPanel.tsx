import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { formatBytes } from '../lib/cordovaTemplates';
import type { WorkflowRunItem } from '../types';

interface BuildHistoryPanelProps {
  onGoToBuilder: () => void;
}

type HistoryFilter = 'all' | 'success' | 'failure';

export function BuildHistoryPanel({ onGoToBuilder }: BuildHistoryPanelProps) {
  const [runs, setRuns] = useState<WorkflowRunItem[]>([]);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/runs');
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      setRuns(Array.isArray(data.runs) ? data.runs : []);
      if (data.error) setError(data.error);
    } catch {
      setError('Unable to reach server to fetch build history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  const filteredRuns = runs.filter((run) => {
    if (filter === 'success') return run.conclusion === 'success';
    if (filter === 'failure') return run.conclusion === 'failure' || run.conclusion === 'cancelled';
    return true;
  });

  const renderStatus = (run: WorkflowRunItem) => {
    if (run.status === 'completed' && run.conclusion === 'success') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Completed
        </span>
      );
    }
    if (run.status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
          <XCircle className="w-3.5 h-3.5" />
          {run.conclusion || 'Failed'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
        <Clock className="w-3.5 h-3.5" />
        {run.status === 'in_progress' ? 'Building' : 'Queued'}
      </span>
    );
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Cloud Build History</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Recent GitHub Actions APK builds and downloadable artifacts
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'success', 'failure'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'all' ? 'All Runs' : tab === 'success' ? 'Succeeded' : 'Failed'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadRuns}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {!configured ? (
        <div className="p-10 text-center max-w-lg mx-auto">
          <AlertCircle className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Cloud Build Credentials Not Configured</h3>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Set GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO in your server environment secrets to view live GitHub Actions runs and download compiled APKs directly from this console.
          </p>
          <button
            type="button"
            onClick={onGoToBuilder}
            className="mt-5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Return to Builder
          </button>
        </div>
      ) : loading ? (
        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="px-6 py-3.5 flex items-center justify-between gap-4">
              <div className="h-4 w-32 bg-slate-100 rounded" />
              <div className="h-4 w-24 bg-slate-100 rounded" />
              <div className="h-4 w-28 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-8 text-center">
          <p className="text-sm text-red-700 font-medium">{error}</p>
        </div>
      ) : filteredRuns.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No workflow builds found</p>
          <p className="text-xs text-slate-500 mt-1">
            Trigger a cloud build from the Builder tab to compile your first Android APK.
          </p>
          <button
            type="button"
            onClick={onGoToBuilder}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Open Builder
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/50">
                <th className="py-2.5 px-6">Run</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Branch</th>
                <th className="py-2.5 px-4">Started</th>
                <th className="py-2.5 px-4 text-right">Artifact Size</th>
                <th className="py-2.5 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRuns.map((run) => (
                <tr key={run.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-6 font-mono text-xs text-slate-900 tabular-nums">
                    #{run.runNumber}
                  </td>
                  <td className="py-2.5 px-4">{renderStatus(run)}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{run.branch}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                    {new Date(run.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums text-right">
                    {run.artifact ? formatBytes(run.artifact.sizeInBytes) : '—'}
                  </td>
                  <td className="py-2.5 px-6 text-right">
                    {run.downloadUrl ? (
                      <a
                        href={run.downloadUrl}
                        download
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download APK
                      </a>
                    ) : (
                      <a
                        href={run.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
                      >
                        View Logs
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
