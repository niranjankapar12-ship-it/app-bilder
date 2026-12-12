import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const PACKAGE_ID_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const GITHUB_SLUG_REGEX = /^[a-zA-Z0-9._-]+$/;
const GITHUB_REF_REGEX = /^[a-zA-Z0-9._/-]+$/;
const NUMERIC_ID_REGEX = /^\d+$/;
const MAX_WORKFLOW_INPUT_CHARS = 60000;
const MAX_HTML_BYTES = 512000;

interface GitHubConfig {
  configured: boolean;
  hasToken: boolean;
  owner: string;
  repo: string;
  ref: string;
  workflowFile: string;
}

function getGitHubConfig(): GitHubConfig {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const owner = (process.env.GITHUB_OWNER || '').trim();
  const repo = (process.env.GITHUB_REPO || '').trim();
  const ref = (process.env.GITHUB_REF || 'main').trim();
  const workflowFile = (process.env.GITHUB_WORKFLOW_FILE || 'build-apk.yml').trim();

  const validOwner = GITHUB_SLUG_REGEX.test(owner);
  const validRepo = GITHUB_SLUG_REGEX.test(repo);
  const validRef = GITHUB_REF_REGEX.test(ref) && !ref.includes('..');
  const validWorkflow = GITHUB_SLUG_REGEX.test(workflowFile);

  const configured = Boolean(token && validOwner && validRepo && validRef && validWorkflow);

  return {
    configured,
    hasToken: Boolean(token),
    owner: validOwner ? owner : '',
    repo: validRepo ? repo : '',
    ref: validRef ? ref : 'main',
    workflowFile: validWorkflow ? workflowFile : 'build-apk.yml',
  };
}

function getGitHubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'AppForge-APK-Studio',
  };
}

function sanitizeAppName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (trimmed.length < 1 || trimmed.length > 60) return null;
  return trimmed;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/config-status', (_req, res) => {
    const cfg = getGitHubConfig();
    res.json({
      configured: cfg.configured,
      hasToken: cfg.hasToken,
      owner: cfg.owner || null,
      repo: cfg.repo || null,
      ref: cfg.ref,
      workflowFile: cfg.workflowFile,
    });
  });

  app.get('/api/workflow-template', (_req, res) => {
    const workflowPath = path.resolve(process.cwd(), '.github', 'workflows', 'build-apk.yml');
    if (!fs.existsSync(workflowPath)) {
      res.status(404).json({ error: 'Workflow template file not found' });
      return;
    }
    const content = fs.readFileSync(workflowPath, 'utf8');
    res.json({ filename: '.github/workflows/build-apk.yml', content });
  });

  app.post('/api/build', async (req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      res.status(503).json({
        success: false,
        code: 'GITHUB_NOT_CONFIGURED',
        error:
          'Cloud build is not configured yet. Add GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO in Settings -> Secrets, or download the Cordova project bundle to build locally or on your own repository.',
      });
      return;
    }

    const body = req.body ?? {};
    const appName = sanitizeAppName(body.appName);
    const packageId = typeof body.packageId === 'string' ? body.packageId.trim() : '';
    const mode = body.mode === 'url' || body.mode === 'html' ? body.mode : null;
    const rawContent = typeof body.content === 'string' ? body.content : '';
    const themeColor =
      typeof body.themeColor === 'string' && HEX_COLOR_REGEX.test(body.themeColor.trim())
        ? body.themeColor.trim()
        : '#2563eb';

    if (!appName) {
      res.status(400).json({ success: false, error: 'App Name must be 1 to 60 characters.' });
      return;
    }

    if (!PACKAGE_ID_REGEX.test(packageId) || packageId.length > 100) {
      res.status(400).json({
        success: false,
        error: 'Package ID must use reverse-domain format (e.g. com.company.myapp).',
      });
      return;
    }

    if (!mode) {
      res.status(400).json({ success: false, error: 'Mode must be "url" or "html".' });
      return;
    }

    let encodedContent = '';
    if (mode === 'url') {
      const candidateUrl = rawContent.trim();
      if (!candidateUrl || candidateUrl.length > 2048) {
        res.status(400).json({ success: false, error: 'Website URL must be 1 to 2048 characters.' });
        return;
      }
      try {
        const parsed = new URL(candidateUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.status(400).json({
            success: false,
            error: 'Website URL must use http:// or https://.',
          });
          return;
        }
        encodedContent = Buffer.from(parsed.toString(), 'utf8').toString('base64');
      } catch {
        res.status(400).json({ success: false, error: 'Please enter a valid Website URL.' });
        return;
      }
    } else {
      const byteLen = Buffer.byteLength(rawContent, 'utf8');
      if (byteLen === 0) {
        res.status(400).json({ success: false, error: 'Custom HTML code cannot be empty.' });
        return;
      }
      if (byteLen > MAX_HTML_BYTES) {
        res.status(400).json({
          success: false,
          error: 'HTML code exceeds 512 KB. Use Project Export for larger bundles.',
        });
        return;
      }
      encodedContent = Buffer.from(rawContent, 'utf8').toString('base64');
      if (encodedContent.length > MAX_WORKFLOW_INPUT_CHARS) {
        res.status(400).json({
          success: false,
          error:
            'Encoded HTML exceeds GitHub workflow dispatch input limit (60 KB). Simplify the inline HTML or export the Cordova project bundle instead.',
        });
        return;
      }
    }

    const token = (process.env.GITHUB_TOKEN || '').trim();
    const dispatchUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/workflows/${cfg.workflowFile}/dispatches`;

    try {
      const ghResponse = await fetch(dispatchUrl, {
        method: 'POST',
        headers: {
          ...getGitHubHeaders(token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: cfg.ref,
          inputs: {
            app_name: appName,
            package_id: packageId,
            app_mode: mode,
            app_content: encodedContent,
            theme_color: themeColor,
          },
        }),
      });

      if (!ghResponse.ok) {
        const errBody = await ghResponse.text();
        let errMessage = `GitHub Actions returned ${ghResponse.status}`;
        try {
          const parsedErr = JSON.parse(errBody);
          if (parsedErr?.message) errMessage = parsedErr.message;
        } catch {
          // keep default message
        }
        res.status(502).json({ success: false, error: errMessage });
        return;
      }

      res.json({
        success: true,
        message: 'Build dispatched to GitHub Actions.',
        dispatchedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('GitHub dispatch error:', error);
      res.status(502).json({ success: false, error: 'Failed to reach GitHub Actions API.' });
    }
  });

  app.get('/api/status', async (req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      res.status(503).json({
        configured: false,
        status: 'unconfigured',
        error: 'GitHub Actions credentials are not configured.',
      });
      return;
    }

    const token = (process.env.GITHUB_TOKEN || '').trim();
    const headers = getGitHubHeaders(token);
    const runIdParam = typeof req.query.runId === 'string' ? req.query.runId.trim() : '';

    try {
      let latestRun: Record<string, unknown> | undefined;

      if (runIdParam) {
        if (!NUMERIC_ID_REGEX.test(runIdParam)) {
          res.status(400).json({ error: 'Invalid runId parameter' });
          return;
        }
        const singleRunRes = await fetch(
          `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/runs/${runIdParam}`,
          { headers }
        );
        if (singleRunRes.ok) {
          latestRun = (await singleRunRes.json()) as Record<string, unknown>;
        }
      } else {
        const runsRes = await fetch(
          `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/workflows/${cfg.workflowFile}/runs?per_page=1`,
          { headers }
        );
        if (!runsRes.ok) {
          res.status(502).json({ error: `GitHub API returned ${runsRes.status}` });
          return;
        }
        const runsData = (await runsRes.json()) as { workflow_runs?: Record<string, unknown>[] };
        latestRun = runsData.workflow_runs?.[0];
      }

      if (!latestRun) {
        res.json({ status: 'waiting' });
        return;
      }

      const status = String(latestRun.status || 'waiting');
      const conclusion = latestRun.conclusion ? String(latestRun.conclusion) : null;
      const runId = Number(latestRun.id);
      const htmlUrl = typeof latestRun.html_url === 'string' ? latestRun.html_url : null;

      if (status === 'completed' && conclusion === 'success') {
        const artifactsRes = await fetch(
          `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/runs/${runId}/artifacts`,
          { headers }
        );
        if (artifactsRes.ok) {
          const artifactsData = (await artifactsRes.json()) as {
            artifacts?: Array<{ id: number; name: string; size_in_bytes: number }>;
          };
          const artifact = artifactsData.artifacts?.[0];
          res.json({
            status: 'completed',
            conclusion,
            runId,
            htmlUrl,
            createdAt: latestRun.created_at,
            updatedAt: latestRun.updated_at,
            artifact: artifact
              ? {
                  id: artifact.id,
                  name: artifact.name,
                  sizeInBytes: artifact.size_in_bytes,
                }
              : null,
            downloadUrl: artifact ? `/api/download/${artifact.id}` : htmlUrl,
          });
          return;
        }
      }

      res.json({
        status,
        conclusion,
        runId,
        htmlUrl,
        createdAt: latestRun.created_at,
        updatedAt: latestRun.updated_at,
      });
    } catch (error) {
      console.error('GitHub status error:', error);
      res.status(502).json({ error: 'Failed to check build status.' });
    }
  });

  app.get('/api/runs', async (_req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      res.json({ configured: false, runs: [] });
      return;
    }

    const token = (process.env.GITHUB_TOKEN || '').trim();
    const headers = getGitHubHeaders(token);

    try {
      const runsRes = await fetch(
        `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/workflows/${cfg.workflowFile}/runs?per_page=10`,
        { headers }
      );
      if (!runsRes.ok) {
        res.status(502).json({ configured: true, error: `GitHub API returned ${runsRes.status}`, runs: [] });
        return;
      }

      const data = (await runsRes.json()) as {
        workflow_runs?: Array<{
          id: number;
          run_number: number;
          status: string;
          conclusion: string | null;
          created_at: string;
          updated_at: string;
          html_url: string;
          event: string;
          head_branch: string;
        }>;
      };

      const runs = await Promise.all(
        (data.workflow_runs || []).map(async (run) => {
          let artifact: { id: number; name: string; sizeInBytes: number } | null = null;
          if (run.status === 'completed' && run.conclusion === 'success') {
            try {
              const artRes = await fetch(
                `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/runs/${run.id}/artifacts`,
                { headers }
              );
              if (artRes.ok) {
                const artData = (await artRes.json()) as {
                  artifacts?: Array<{ id: number; name: string; size_in_bytes: number }>;
                };
                const first = artData.artifacts?.[0];
                if (first) {
                  artifact = {
                    id: first.id,
                    name: first.name,
                    sizeInBytes: first.size_in_bytes,
                  };
                }
              }
            } catch {
              // ignore artifact lookup failure for individual historical row
            }
          }

          return {
            id: run.id,
            runNumber: run.run_number,
            status: run.status,
            conclusion: run.conclusion,
            createdAt: run.created_at,
            updatedAt: run.updated_at,
            htmlUrl: run.html_url,
            event: run.event,
            branch: run.head_branch,
            artifact,
            downloadUrl: artifact ? `/api/download/${artifact.id}` : null,
          };
        })
      );

      res.json({ configured: true, runs });
    } catch (error) {
      console.error('GitHub runs error:', error);
      res.status(502).json({ configured: true, error: 'Failed to load workflow runs.', runs: [] });
    }
  });

  app.get('/api/download/:artifactId', async (req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      res.status(503).send('GitHub Actions credentials are not configured.');
      return;
    }

    const artifactId = req.params.artifactId;
    if (!NUMERIC_ID_REGEX.test(artifactId)) {
      res.status(400).send('Invalid artifact ID.');
      return;
    }

    const token = (process.env.GITHUB_TOKEN || '').trim();
    const downloadUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/artifacts/${artifactId}/zip`;

    try {
      const ghRes = await fetch(downloadUrl, {
        headers: getGitHubHeaders(token),
      });

      if (!ghRes.ok || !ghRes.body) {
        res.status(ghRes.status || 502).send('Failed to download artifact from GitHub.');
        return;
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="app-apk-${artifactId}.zip"`);

      const nodeStream = Readable.fromWeb(ghRes.body as unknown as import('node:stream/web').ReadableStream);
      nodeStream.pipe(res);
    } catch (error) {
      console.error('Download error:', error);
      res.status(502).send('Download error.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AppForge APK Studio running on http://localhost:${PORT}`);
  });
}

startServer();
