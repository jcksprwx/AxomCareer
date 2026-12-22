import type { APIRoute } from 'astro';
import { getStaticAndDistrictEntries, renderUrlSetXml } from '@/utils/sitemap';

export const prerender = true;

export const GET: APIRoute = async () => {
  const entries = getStaticAndDistrictEntries();
  return new Response(renderUrlSetXml(entries), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};
