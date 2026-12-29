import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower || lower === 'localhost' || lower === '::1' || lower === '0.0.0.0') {
    return true;
  }
  if (lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  // Block direct IPv4 private / loopback / link-local / metadata ranges
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern1 = new RegExp(
    `<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    'i',
  );
  const pattern2 = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`,
    'i',
  );
  const match = html.match(pattern1) || html.match(pattern2);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

function resolveMaybeRelativeUrl(candidate: string, baseUrl: string): string {
  if (!candidate) return '';
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Instant server-side redirect from old published AI Studio domain to Vercel (preserves ?app= links)
  app.use((req, res, next) => {
    const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
    const host = String(rawHost).split(',')[0].split(':')[0].trim().toLowerCase();
    if (
      (host === 'vibehub-kho-s-n-ph-m-vibe-coding.ai.studio' || host.endsWith('.ai.studio')) &&
      !req.path.startsWith('/api/')
    ) {
      res.redirect(302, `https://ai-store-flax.vercel.app${req.originalUrl}`);
      return;
    }
    next();
  });

  // Lightweight in-memory metadata cache so creator updates sync smoothly without hammering sites
  const metaCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();
  const META_CACHE_TTL_MS = 5 * 60 * 1000;

  // SSRF-safe webpage metadata extractor for Admin auto-fill & live creator sync
  app.get('/api/fetch-meta', async (req, res) => {
    const raw = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const forceRefresh = req.query.force === '1';
    if (!raw || raw.length > 500) {
      res.status(400).json({ error: 'Đường dẫn không hợp lệ.' });
      return;
    }

    let targetUrl: URL;
    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      targetUrl = new URL(normalized);
      if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'Chỉ hỗ trợ link http:// hoặc https://.' });
        return;
      }
      if (isBlockedHostname(targetUrl.hostname)) {
        res.status(400).json({ error: 'Tên miền này không được phép truy vấn.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Đường dẫn không đúng định dạng.' });
      return;
    }

    const cacheKey = targetUrl.toString().toLowerCase();
    if (!forceRefresh) {
      const cached = metaCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }
    }

    const fallbackTitle = targetUrl.hostname.replace(/^www\./, '');
    const fallbackIcon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
      targetUrl.hostname,
    )}&sz=128`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(targetUrl.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; VibeStore/1.0)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });

      if (!response.ok) {
        res.json({
          url: targetUrl.toString(),
          title: fallbackTitle,
          description: '',
          image: '',
          icon: fallbackIcon,
          partial: true,
        });
        return;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        res.json({
          url: targetUrl.toString(),
          title: fallbackTitle,
          description: '',
          image: '',
          icon: fallbackIcon,
          partial: true,
        });
        return;
      }

      const reader = response.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8', { fatal: false });
        let bytesRead = 0;
        const maxBytes = 256 * 1024;
        while (bytesRead < maxBytes) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          bytesRead += value.byteLength;
          html += decoder.decode(value, { stream: true });
          if (html.toLowerCase().includes('</head>')) break;
        }
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
      } else {
        html = (await response.text()).slice(0, 256 * 1024);
      }

      const ogTitle = extractMetaContent(html, 'property', 'og:title');
      const twitterTitle = extractMetaContent(html, 'name', 'twitter:title');
      const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const titleTag = titleTagMatch?.[1] ? decodeHtmlEntities(titleTagMatch[1]) : '';

      const ogDesc = extractMetaContent(html, 'property', 'og:description');
      const twitterDesc = extractMetaContent(html, 'name', 'twitter:description');
      const metaDesc = extractMetaContent(html, 'name', 'description');

      const ogImageRaw =
        extractMetaContent(html, 'property', 'og:image') ||
        extractMetaContent(html, 'name', 'twitter:image');
      const appleIconMatch = html.match(
        /<link[^>]*rel=["']apple-touch-icon(?:-precomposed)?["'][^>]*href=["']([^"']+)["'][^>]*>/i,
      );
      const iconMatch = html.match(
        /<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']+)["'][^>]*>/i,
      );

      const finalUrl = response.url || targetUrl.toString();
      const title = (ogTitle || twitterTitle || titleTag || fallbackTitle).slice(0, 80);
      const description = (ogDesc || twitterDesc || metaDesc || '').slice(0, 280);
      const image = resolveMaybeRelativeUrl(ogImageRaw, finalUrl);
      const icon =
        resolveMaybeRelativeUrl(appleIconMatch?.[1] ?? '', finalUrl) ||
        resolveMaybeRelativeUrl(iconMatch?.[1] ?? '', finalUrl) ||
        fallbackIcon;

      const payload = {
        url: targetUrl.toString(),
        title,
        description,
        image,
        icon,
        partial: false,
      };
      if (metaCache.size >= 300) {
        const firstKey = metaCache.keys().next().value;
        if (firstKey) metaCache.delete(firstKey);
      }
      metaCache.set(cacheKey, { expiresAt: Date.now() + META_CACHE_TTL_MS, payload });

      res.json(payload);
    } catch {
      res.json({
        url: targetUrl.toString(),
        title: fallbackTitle,
        description: '',
        image: '',
        icon: fallbackIcon,
        partial: true,
      });
    } finally {
      clearTimeout(timer);
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`A.i Store server listening on http://localhost:${PORT}`);
  });
}

void startServer();
