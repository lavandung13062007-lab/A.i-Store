interface ApiReq {
  query?: { url?: string | string[]; force?: string | string[] };
}

interface ApiRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiRes;
  json: (body: unknown) => void;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower || lower === 'localhost' || lower === '::1' || lower === '0.0.0.0') {
    return true;
  }
  if (lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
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

export default async function handler(req: ApiReq, res: ApiRes) {
  const rawParam = Array.isArray(req.query?.url) ? req.query.url[0] : req.query?.url;
  const forceParam = Array.isArray(req.query?.force) ? req.query.force[0] : req.query?.force;
  const raw = typeof rawParam === 'string' ? rawParam.trim() : '';
  const forceRefresh = forceParam === '1';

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

  res.setHeader(
    'Cache-Control',
    forceRefresh ? 'no-store' : 's-maxage=300, stale-while-revalidate=600',
  );

  const fallbackTitle = targetUrl.hostname.replace(/^www\./, '');
  const fallbackIcon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
    targetUrl.hostname,
  )}&sz=128`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const upstream = await fetch(targetUrl.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AiStoreBot/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!upstream.ok) {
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

    const html = (await upstream.text()).slice(0, 120_000);
    const ogTitle = extractMetaContent(html, 'property', 'og:title');
    const twTitle = extractMetaContent(html, 'name', 'twitter:title');
    const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = (
      ogTitle ||
      twTitle ||
      (titleTagMatch?.[1] ? decodeHtmlEntities(titleTagMatch[1]) : '') ||
      fallbackTitle
    ).slice(0, 80);

    const description = (
      extractMetaContent(html, 'property', 'og:description') ||
      extractMetaContent(html, 'name', 'description') ||
      extractMetaContent(html, 'name', 'twitter:description') ||
      ''
    ).slice(0, 1000);

    const rawImage =
      extractMetaContent(html, 'property', 'og:image') ||
      extractMetaContent(html, 'name', 'twitter:image') ||
      '';
    const image = resolveMaybeRelativeUrl(rawImage, targetUrl.toString());

    const appleIconMatch =
      html.match(/<link[^>]*rel=["']apple-touch-icon(?:-precomposed)?["'][^>]*href=["']([^"']+)["'][^>]*>/i) ||
      html.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']apple-touch-icon(?:-precomposed)?["'][^>]*>/i);
    const iconMatch =
      html.match(/<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']+)["'][^>]*>/i) ||
      html.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["'](?:shortcut )?icon["'][^>]*>/i);
    const icon =
      resolveMaybeRelativeUrl(appleIconMatch?.[1] || iconMatch?.[1] || '', targetUrl.toString()) ||
      fallbackIcon;

    res.json({
      url: targetUrl.toString(),
      title,
      description,
      image,
      icon,
      partial: false,
    });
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
}
