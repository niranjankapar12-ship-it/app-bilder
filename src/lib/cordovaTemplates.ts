import JSZip from 'jszip';
import type { AppConfig } from '../types';

export interface HtmlStarterTemplate {
  id: string;
  label: string;
  description: string;
  code: string;
}

export const HTML_STARTER_TEMPLATES: HtmlStarterTemplate[] = [
  {
    id: 'interactive-counter',
    label: 'Interactive App',
    description: 'Interactive counter & status card with responsive mobile layout',
    code: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 18px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }
    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 16px;
    }
    h2 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0 0 16px; color: #475569; font-size: 14px; line-height: 1.5; }
    .counter {
      font-size: 36px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      margin: 12px 0 18px;
      color: #2563eb;
    }
    .actions { display: flex; gap: 10px; }
    button {
      flex: 1;
      padding: 12px 14px;
      border-radius: 10px;
      border: none;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .primary { background: #2563eb; color: #ffffff; }
    .secondary { background: #e2e8f0; color: #0f172a; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Field Tally App</h2>
    <p>Edit this HTML, CSS, and JavaScript to build a standalone Android APK.</p>
    <div class="counter" id="count">0</div>
    <div class="actions">
      <button class="primary" onclick="updateCount(1)">Add +1</button>
      <button class="secondary" onclick="resetCount()">Reset</button>
    </div>
  </div>
  <script>
    let total = 0;
    function updateCount(delta) {
      total += delta;
      document.getElementById('count').textContent = String(total);
    }
    function resetCount() {
      total = 0;
      document.getElementById('count').textContent = '0';
    }
  </script>
</body>
</html>`,
  },
  {
    id: 'task-checklist',
    label: 'Offline Checklist',
    description: 'Interactive mobile checklist that works offline in Android WebView',
    code: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }
    h2 { margin: 0 0 12px; font-size: 19px; }
    form { display: flex; gap: 8px; margin-bottom: 16px; }
    input {
      flex: 1;
      padding: 10px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font-size: 14px;
      background: #fff;
    }
    button {
      padding: 10px 16px;
      border: none;
      border-radius: 10px;
      background: #2563eb;
      color: #fff;
      font-weight: 600;
      font-size: 14px;
    }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
    li {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 14px;
      cursor: pointer;
    }
    li.done span { text-decoration: line-through; color: #94a3b8; }
  </style>
</head>
<body>
  <h2>Daily Checklist</h2>
  <form onsubmit="addTask(event)">
    <input id="taskInput" type="text" placeholder="Add a mobile task..." required />
    <button type="submit">Add</button>
  </form>
  <ul id="list"></ul>
  <script>
    const items = [
      { text: 'Test mobile layout responsiveness', done: true },
      { text: 'Verify package ID format', done: false },
      { text: 'Compile APK with Cordova', done: false }
    ];
    function render() {
      const list = document.getElementById('list');
      list.innerHTML = '';
      items.forEach((item, idx) => {
        const li = document.createElement('li');
        if (item.done) li.className = 'done';
        const span = document.createElement('span');
        span.textContent = item.text;
        const status = document.createElement('small');
        status.textContent = item.done ? 'Done' : 'Tap';
        li.appendChild(span);
        li.appendChild(status);
        li.onclick = () => { items[idx].done = !items[idx].done; render(); };
        list.appendChild(li);
      });
    }
    function addTask(e) {
      e.preventDefault();
      const input = document.getElementById('taskInput');
      if (!input.value.trim()) return;
      items.unshift({ text: input.value.trim(), done: false });
      input.value = '';
      render();
    }
    render();
  </script>
</body>
</html>`,
  },
];

export const DEFAULT_APP_CONFIG: AppConfig = {
  appName: 'My Awesome App',
  packageId: 'com.myapp.android',
  version: '1.0.0',
  mode: 'html',
  themeColor: '#2563eb',
  appUrl: 'https://example.com',
  htmlCode: HTML_STARTER_TEMPLATES[0].code,
  showAppBar: true,
};

export const PACKAGE_ID_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

export function isValidPackageId(packageId: string): boolean {
  return PACKAGE_ID_REGEX.test(packageId.trim()) && packageId.trim().length <= 100;
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function generatePackageIdFromName(appName: string): string {
  const slug = appName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24);
  return `com.appforge.${slug || 'myapp'}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getContrastTextColor(hex: string): '#ffffff' | '#0f172a' {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.36 ? '#0f172a' : '#ffffff';
}

export function generateCordovaConfigXml(config: AppConfig): string {
  const safeId = escapeXml(config.packageId.trim() || 'com.myapp.android');
  const safeVersion = escapeXml(config.version.trim() || '1.0.0');
  const safeName = escapeXml(config.appName.trim() || 'My Awesome App');
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(config.themeColor) ? config.themeColor : '#2563eb';
  const safeNav =
    config.mode === 'url' && isSafeHttpUrl(config.appUrl)
      ? `<allow-navigation href="${escapeXml(config.appUrl.trim())}/*" />`
      : '<allow-intent href="https://*/*" />';

  return `<?xml version='1.0' encoding='utf-8'?>
<widget id="${safeId}" version="${safeVersion}" xmlns="http://www.w3.org/ns/widgets" xmlns:cdv="http://cordova.apache.org/ns/1.0">
    <name>${safeName}</name>
    <description>Built with AppForge APK Studio</description>
    <content src="index.html" />
    <preference name="StatusBarBackgroundColor" value="${safeColor}" />
    <preference name="Fullscreen" value="${config.showAppBar ? 'false' : 'true'}" />
    <access origin="*" />
    ${safeNav}
    <allow-intent href="http://*/*" />
    <allow-intent href="https://*/*" />
</widget>
`;
}

export function generateCordovaIndexHtml(config: AppConfig): string {
  if (config.mode === 'url') {
    const safeTarget = isSafeHttpUrl(config.appUrl) ? config.appUrl.trim() : 'https://example.com';
    const serializedTarget = JSON.stringify(safeTarget);
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="${config.themeColor}" />
  <title>${escapeXml(config.appName || 'App')}</title>
  <script>
    window.location.replace(${serializedTarget});
  </script>
</head>
<body></body>
</html>
`;
  }
  return config.htmlCode;
}

export function generateCordovaPackageJson(config: AppConfig): string {
  const slug = (config.appName || 'my-awesome-app')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return JSON.stringify(
    {
      name: slug || 'my-awesome-app',
      displayName: config.appName || 'My Awesome App',
      version: config.version || '1.0.0',
      description: 'Cordova Android application generated by AppForge APK Studio',
      main: 'index.js',
      scripts: {
        'android:add': 'cordova platform add android',
        'android:build': 'cordova build android',
      },
      dependencies: {
        'cordova-android': '^13.0.0',
      },
    },
    null,
    2
  );
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export async function exportCordovaZip(config: AppConfig, workflowYaml: string): Promise<Blob> {
  const zip = new JSZip();
  zip.file('config.xml', generateCordovaConfigXml(config));
  zip.file('package.json', generateCordovaPackageJson(config));
  zip.file('www/index.html', generateCordovaIndexHtml(config));
  zip.file('.github/workflows/build-apk.yml', workflowYaml);
  zip.file(
    'README.md',
    `# ${config.appName || 'My Awesome App'}

Package ID: \`${config.packageId}\`
Mode: \`${config.mode}\`

## Build locally with Cordova

\`\`\`bash
npm install -g cordova
cordova platform add android
cordova build android
\`\`\`

## Build in the cloud with GitHub Actions

Push this repository to GitHub and trigger the **Build Android APK** workflow from the Actions tab.
`
  );

  return zip.generateAsync({ type: 'blob' });
}
