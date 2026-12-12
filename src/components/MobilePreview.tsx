import { useState } from 'react';
import { BatteryFull, ExternalLink, RotateCw, Smartphone, Wifi } from 'lucide-react';
import { getContrastTextColor, isSafeHttpUrl } from '../lib/cordovaTemplates';
import type { AppConfig } from '../types';

interface MobilePreviewProps {
  config: AppConfig;
  onToggleAppBar: () => void;
}

export function MobilePreview({ config, onToggleAppBar }: MobilePreviewProps) {
  const [reloadKey, setReloadKey] = useState(0);

  const appBarTextColor = getContrastTextColor(config.themeColor);
  const urlValid = config.mode === 'url' ? isSafeHttpUrl(config.appUrl) : true;

  return (
    <section
      aria-label="Live mobile preview"
      className="flex flex-col items-center bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="w-full flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Mobile Preview</h2>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            360 × 640 dp · Android WebView
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleAppBar}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {config.showAppBar ? 'Hide App Bar' : 'Show App Bar'}
          </button>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            aria-label="Reload mobile preview"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Reload
          </button>
        </div>
      </div>

      {/* Android Hardware Shell */}
      <div className="relative w-[312px] h-[610px] rounded-[38px] bg-[#090d16] p-[11px] shadow-xl border border-slate-800">
        {/* Camera Punch-Hole */}
        <div
          aria-hidden="true"
          className="absolute top-[19px] left-1/2 -translate-x-1/2 z-20 w-3 h-3 rounded-full bg-[#020617] border border-slate-800"
        />

        <div className="w-full h-full rounded-[28px] overflow-hidden bg-white flex flex-col">
          {/* Android System Status Bar */}
          <div className="h-7 bg-[#090d16] text-white px-5 flex items-center justify-between text-[11px] font-mono tabular-nums select-none shrink-0">
            <span>9:41</span>
            <div className="flex items-center gap-1.5">
              <span>5G</span>
              <Wifi className="w-3 h-3" />
              <BatteryFull className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Optional Android App Bar */}
          {config.showAppBar && (
            <div
              className="px-4 py-3 text-sm font-semibold tracking-tight truncate shrink-0 transition-colors duration-150"
              style={{
                backgroundColor: config.themeColor,
                color: appBarTextColor,
              }}
            >
              {config.appName.trim() || 'My Awesome App'}
            </div>
          )}

          {/* WebView Content */}
          <div className="relative flex-1 bg-white overflow-hidden">
            {config.mode === 'url' ? (
              urlValid ? (
                <iframe
                  key={`url-${reloadKey}-${config.appUrl}`}
                  src={config.appUrl.trim()}
                  title="Android WebView URL preview"
                  sandbox="allow-scripts allow-forms allow-popups allow-same-origin"
                  className="w-full h-full border-0 bg-white"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-50">
                  <Smartphone className="w-8 h-8 text-slate-400 mb-3" />
                  <p className="text-sm font-medium text-slate-800">Invalid website URL</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter a complete URL starting with https:// or http:// to load it in the preview.
                  </p>
                </div>
              )
            ) : (
              <iframe
                key={`html-${reloadKey}`}
                srcDoc={config.htmlCode}
                title="Android WebView HTML preview"
                sandbox="allow-scripts"
                className="w-full h-full border-0 bg-white"
              />
            )}
          </div>

          {/* Android Gesture Navigation Pill */}
          <div className="h-4 bg-white flex items-center justify-center shrink-0 border-t border-slate-100">
            <div className="w-24 h-1 rounded-full bg-slate-300" />
          </div>
        </div>
      </div>

      {config.mode === 'url' && urlValid && (
        <div className="w-full mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>Sites with X-Frame-Options block browser iframes, but load normally in APK WebView.</span>
          <a
            href={config.appUrl.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-blue-600 hover:underline whitespace-nowrap shrink-0 font-medium"
          >
            Open URL
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </section>
  );
}
