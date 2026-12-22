import type { APIRoute, GetStaticPaths } from 'astro';
import { getMonthlyPostSitemaps, renderUrlSetXml } from '@/utils/sitemap';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const buckets = await getMonthlyPostSitemaps();
  return buckets.map((bucket) => ({
    params: { month: bucket.month },
    props: { entries: bucket.entries },
  }));
};

export const GET: APIRoute = async ({ props }) => {
  const entries = (props as { entries: Parameters<typeof renderUrlSetXml>[0] }).entries;
  return new Response(renderUrlSetXml(entries), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};
