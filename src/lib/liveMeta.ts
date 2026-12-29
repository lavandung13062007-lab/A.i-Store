import { useEffect, useState } from 'react';
import { fetchLinkMetadata, LinkMetadata } from './dataService';
import { normalizeUrl } from '../types';

const CACHE_KEY_PREFIX = 'vibe_live_meta_v1:';
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedMeta {
  ts: number;
  data: LinkMetadata;
}

const memoryCache = new Map<string, CachedMeta>();
const inflight = new Map<string, Promise<LinkMetadata | null>>();
let metaEndpointMissing = false;
let activeRequests = 0;
const MAX_CONCURRENT = 2;
const queue: Array<() => void> = [];

function runWithLimit<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeRequests += 1;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeRequests -= 1;
          const next = queue.shift();
          if (next) next();
        });
    };
    if (activeRequests < MAX_CONCURRENT) {
      start();
    } else {
      queue.push(start);
    }
  });
}

function readCached(key: string): LinkMetadata | null {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
    return mem.data;
  }
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedMeta;
    if (parsed?.data && Date.now() - parsed.ts < CACHE_TTL_MS) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCached(key: string, data: LinkMetadata) {
  const entry: CachedMeta = { ts: Date.now(), data };
  memoryCache.set(key, entry);
  try {
    window.sessionStorage.setItem(CACHE_KEY_PREFIX + key, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLiveMeta(rawUrl: string): Promise<LinkMetadata | null> {
  if (metaEndpointMissing) return Promise.resolve(null);
  const normalized = normalizeUrl(rawUrl);
  if (!normalized || !normalized.includes('.')) return Promise.resolve(null);
  const key = normalized.toLowerCase();

  const cached = readCached(key);
  if (cached) return Promise.resolve(cached);

  const existing = inflight.get(key);
  if (existing) return existing;

  const promise = runWithLimit(() => fetchLinkMetadata(normalized))
    .then((data) => {
      if (data && !data.partial) {
        writeCached(key, data);
      }
      return data;
    })
    .catch((err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        (err as { status?: number }).status === 404
      ) {
        metaEndpointMissing = true;
      }
      return null;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

/**
 * Automatically syncs the creator's latest app title & icon from their live URL.
 * Falls back cleanly to stored title / favicon when remote site blocks metadata requests.
 */
export function useLiveAppMeta(rawUrl: string, fallbackTitle: string) {
  const normalized = normalizeUrl(rawUrl);
  const key = normalized.toLowerCase();
  const initialCached = normalized ? readCached(key) : null;

  const [meta, setMeta] = useState<LinkMetadata | null>(initialCached);

  useEffect(() => {
    if (!normalized || !normalized.includes('.')) return;
    const hit = readCached(key);
    if (hit) {
      setMeta(hit);
      return;
    }
    let active = true;
    void loadLiveMeta(normalized).then((res) => {
      if (active && res) {
        setMeta(res);
      }
    });
    return () => {
      active = false;
    };
  }, [normalized, key]);

  const title = meta && !meta.partial && meta.title ? meta.title : fallbackTitle;
  const icon = meta && meta.icon ? meta.icon : null;
  return { title, icon };
}
