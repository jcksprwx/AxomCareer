import type { APIRoute } from 'astro';
import { escapeXml, fullUrl, getMonthlyPostSitemaps } from '@/utils/sitemap';

export const prerender = true;

export const GET: APIRoute = async () => {
  const today = new Date().toISOString().slice(0, 10);
  const monthlyBuckets = await getMonthlyPostSitemaps();

  const subSitemaps = [
    { loc: fullUrl('/sitemap-pages.xml'), lastmod: today },
    ...monthlyBuckets.map((b) => ({
      loc: fullUrl(`/sitemap-posts-${b.month}.xml`),
      lastmod: b.lastmod,
    })),
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...subSitemaps.map(
      (s) => `  <sitemap>\n    <loc>${escapeXml(s.loc)}</loc>\n    <lastmod>${s.lastmod}</lastmod>\n  </sitemap>`
    ),
    '</sitemapindex>',
    '',
  ].join('\n');

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};
