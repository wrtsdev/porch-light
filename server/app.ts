import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import type { Knex } from 'knex';
import type { Series } from '../shared/types.js';
import type { AppConfig } from './config.js';
import { csrfGuard, sessionMiddleware, stagingGate } from './auth.js';
import { fromRow } from './model.js';
import { apiRouter } from './routes.js';
import { HttpError } from './services.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function createApp(db: Knex, config: AppConfig) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Hostinger / LiteSpeed reverse proxy

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.b-cdn.net'],
          mediaSrc: ["'self'", 'blob:', 'https:'],
          // Bunny Stream: direct TUS uploads + HLS manifests/segments fetched by hls.js
          connectSrc: ["'self'", 'https://video.bunnycdn.com', 'https://*.b-cdn.net'],
          workerSrc: ["'self'", 'blob:'],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(stagingGate(config));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 60_000, limit: config.env === 'test' ? 10_000 : 300, standardHeaders: 'draft-7', legacyHeaders: false }));
  // Raw bodies: videos stream to disk; character images arrive as one buffer (≤10 MB).
  app.use('/api/studio/characters/:id/images', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '10mb' }));
  app.use('/api', (req, res, next) => (req.path.endsWith('/video') || /\/characters\/[^/]+\/images$/.test(req.path) ? next() : express.json({ limit: '1mb' })(req, res, next)));
  app.use('/api', csrfGuard(config));
  app.use('/api', sessionMiddleware(db));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', apiRouter(db, config));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

  // ---------- web app (built SPA) ----------
  const indexFile = path.join(config.webDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    const template = fs.readFileSync(indexFile, 'utf8');
    app.use(express.static(config.webDir, { index: false, maxAge: '7d', setHeaders: (res, p) => p.endsWith('sw.js') && res.set('Cache-Control', 'no-cache') }));

    // Server-rendered SEO + social metadata + schema.org JSON-LD for series pages.
    app.get('/series/:slug', async (req, res) => {
      const row = await db('series').where({ slug: req.params.slug, archived: false }).first();
      if (!row) return res.status(404).type('html').send(template);
      const s = fromRow<Series>('series', row);
      const url = `${config.publicOrigin}/series/${s.slug}`;
      const eps = await db('episodes').where({ series_id: s.id }).whereNot({ status: 'placeholder' }).orderBy('number');
      const ld = {
        '@context': 'https://schema.org',
        '@type': 'TVSeries',
        name: s.title,
        description: s.synopsis,
        genre: s.genres,
        contentRating: s.contentRating,
        url,
        productionCompany: { '@type': 'Organization', name: 'Porch Light Studios' },
        episode: eps.map((e) => ({ '@type': 'TVEpisode', episodeNumber: e.number, name: e.title })),
      };
      const tags = [
        `<link rel="canonical" href="${esc(url)}">`,
        `<meta property="og:url" content="${esc(url)}">`,
        `<meta property="og:type" content="video.tv_show">`,
        ...(fs.existsSync(path.join(config.webDir, 'og', `${s.slug}.jpg`))
          ? [`<meta property="og:image" content="${esc(`${config.publicOrigin}/og/${s.slug}.jpg`)}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`, `<meta name="twitter:image" content="${esc(`${config.publicOrigin}/og/${s.slug}.jpg`)}">`]
          : []),
        `<meta name="robots" content="${config.stagingBasicAuth ? 'noindex' : 'index,follow'}">`,
        `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
      ].join('');
      const html = template
        .replace(/<title>.*?<\/title>/, `<title>${esc(s.title)} — Porch Light Original</title>`)
        .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(s.synopsis.slice(0, 300))}`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(s.title)}`)
        .replace('<!--SEO-->', tags);
      res.type('html').send(html);
    });
    app.get('/robots.txt', (_req, res) => res.type('text').send(config.stagingBasicAuth ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /studio\nDisallow: /api\nSitemap: ${config.publicOrigin}/sitemap.xml\n`));
    app.get('/sitemap.xml', async (_req, res) => {
      const slugs = await db('series').where({ archived: false }).pluck('slug');
      const urls = ['/', '/discover', ...slugs.map((s: string) => `/series/${s}`)];
      res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(config.publicOrigin + u)}</loc></url>`).join('')}</urlset>`);
    });
    app.get(/^(?!\/api).*/, (_req, res) => res.type('html').send(template));
  }

  // ---------- errors ----------
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
