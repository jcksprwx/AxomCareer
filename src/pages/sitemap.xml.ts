import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE_CONFIG } from '@/data/site';
import { ASSAM_DISTRICTS } from '@/data/districts';

export const prerender = true;

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(date?: Date): string | undefined {
  if (!date || Number.isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10);
}

function fullUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_CONFIG.url.replace(/\/+$/, '')}${normalized}`;
}

export const GET: APIRoute = async () => {
  const today = new Date().toISOString().slice(0, 10);

  const staticPages: SitemapEntry[] = [
    { loc: fullUrl('/'), lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: fullUrl('/jobs/'), lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: fullUrl('/assam-government-jobs/'), lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: fullUrl('/central-government-jobs/'), lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: fullUrl('/private-jobs/'), lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: fullUrl('/northeast-jobs/'), lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: fullUrl('/admit-cards/'), lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: fullUrl('/results/'), lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: fullUrl('/answer-keys/'), lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { loc: fullUrl('/admissions/'), lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { loc: fullUrl('/scholarships/'), lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { loc: fullUrl('/syllabus/'), lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { loc: fullUrl('/study-materials/'), lastmod: today, changefreq: 'weekly', priority: '0.7' },
    { loc: fullUrl('/career-guidance/'), lastmod: today, changefreq: 'weekly', priority: '0.7' },
    { loc: fullUrl('/tools/'), lastmod: today, changefreq: 'monthly', priority: '0.8' },
    { loc: fullUrl('/districts/'), lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { loc: fullUrl('/search/'), lastmod: today, changefreq: 'weekly', priority: '0.6' },
    { loc: fullUrl('/about/'), lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: fullUrl('/contact/'), lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: fullUrl('/privacy-policy/'), lastmod: today, changefreq: 'monthly', priority: '0.4' },
    { loc: fullUrl('/terms/'), lastmod: today, changefreq: 'monthly', priority: '0.4' },
    { loc: fullUrl('/disclaimer/'), lastmod: today, changefreq: 'monthly', priority: '0.4' },
  ];

  const districtEntries: SitemapEntry[] = ASSAM_DISTRICTS.map((d) => ({
    loc: fullUrl(`/districts/${d.slug}/`),
    lastmod: today,
    changefreq: 'weekly',
    priority: '0.7',
  }));

  const [jobs, admitCards, results, answerKeys, admissions, scholarships, syllabus] = await Promise.all([
    getCollection('jobs', (e) => !e.data.draft),
    getCollection('admit-cards', (e) => !e.data.draft),
    getCollection('results', (e) => !e.data.draft),
    getCollection('answer-keys', (e) => !e.data.draft),
    getCollection('admissions', (e) => !e.data.draft),
    getCollection('scholarships', (e) => !e.data.draft),
    getCollection('syllabus', (e) => !e.data.draft),
  ]);

  type SitemapCollectionItem = {
    id: string;
    data: { updatedAt?: Date; publishedAt: Date };
  };

  const collectionMap: Array<{
    prefix: string;
    items: SitemapCollectionItem[];
    priority: string;
    changefreq: 'daily' | 'weekly';
  }> = [
    { prefix: '/jobs/', items: jobs, priority: '0.85', changefreq: 'daily' },
    { prefix: '/admit-cards/', items: admitCards, priority: '0.85', changefreq: 'daily' },
    { prefix: '/results/', items: results, priority: '0.85', changefreq: 'daily' },
    { prefix: '/answer-keys/', items: answerKeys, priority: '0.8', changefreq: 'weekly' },
    { prefix: '/admissions/', items: admissions, priority: '0.8', changefreq: 'weekly' },
    { prefix: '/scholarships/', items: scholarships, priority: '0.8', changefreq: 'weekly' },
    { prefix: '/syllabus/', items: syllabus, priority: '0.75', changefreq: 'weekly' },
  ];

  const contentEntries: SitemapEntry[] = [];
  for (const group of collectionMap) {
    for (const item of group.items) {
      contentEntries.push({
        loc: fullUrl(`${group.prefix}${item.id}/`),
        lastmod: toIsoDate(item.data.updatedAt ?? item.data.publishedAt) ?? today,
        changefreq: group.changefreq,
        priority: group.priority,
      });
    }
  }

  const allEntries = [...staticPages, ...districtEntries, ...contentEntries];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...allEntries.map((entry) => {
      const parts = [`    <loc>${escapeXml(entry.loc)}</loc>`];
      if (entry.lastmod) parts.push(`    <lastmod>${entry.lastmod}</lastmod>`);
      if (entry.changefreq) parts.push(`    <changefreq>${entry.changefreq}</changefreq>`);
      if (entry.priority) parts.push(`    <priority>${entry.priority}</priority>`);
      return `  <url>\n${parts.join('\n')}\n  </url>`;
    }),
    '</urlset>',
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
