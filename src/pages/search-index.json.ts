import type { APIRoute } from 'astro';
import {
  getPublishedJobs,
  getPublishedAdmitCards,
  getPublishedResults,
  getPublishedAnswerKeys,
  getPublishedAdmissions,
  getPublishedScholarships,
  getPublishedSyllabus,
  getCategoryLabel,
} from '@/utils/content';

export const prerender = true;

export const GET: APIRoute = async () => {
  const [jobs, admitCards, results, answerKeys, admissions, scholarships, syllabusList] =
    await Promise.all([
      getPublishedJobs(),
      getPublishedAdmitCards(),
      getPublishedResults(),
      getPublishedAnswerKeys(),
      getPublishedAdmissions(),
      getPublishedScholarships(),
      getPublishedSyllabus(),
    ]);

  const index = [
    ...jobs.map((j) => ({
      title: j.data.title,
      url: `/jobs/${j.id}/`,
      excerpt: `${j.data.organization} • ${j.data.location} • ${j.data.qualification.join(', ')} • ${j.data.vacancies} Vacancies`,
      category: getCategoryLabel(j.data.category),
      tags: j.data.tags.join(' '),
    })),
    ...admitCards.map((a) => ({
      title: a.data.title,
      url: `/admit-cards/${a.id}/`,
      excerpt: `${a.data.organization} • ${a.data.status}`,
      category: 'Admit Cards',
      tags: a.data.tags.join(' '),
    })),
    ...results.map((r) => ({
      title: r.data.title,
      url: `/results/${r.id}/`,
      excerpt: `${r.data.organization} • ${r.data.status}`,
      category: 'Results',
      tags: r.data.tags.join(' '),
    })),
    ...answerKeys.map((k) => ({
      title: k.data.title,
      url: `/answer-keys/${k.id}/`,
      excerpt: `${k.data.organization} • ${k.data.status}`,
      category: 'Answer Keys',
      tags: k.data.tags.join(' '),
    })),
    ...admissions.map((a) => ({
      title: a.data.title,
      url: `/admissions/${a.id}/`,
      excerpt: `${a.data.organization} • ${a.data.location}`,
      category: 'Admissions',
      tags: a.data.tags.join(' '),
    })),
    ...scholarships.map((s) => ({
      title: s.data.title,
      url: `/scholarships/${s.id}/`,
      excerpt: `${s.data.organization} • ${s.data.amount ?? s.data.status}`,
      category: 'Scholarships',
      tags: s.data.tags.join(' '),
    })),
    ...syllabusList.map((s) => ({
      title: s.data.title,
      url: `/syllabus/${s.id}/`,
      excerpt: `${s.data.organization} • ${s.data.status}`,
      category: 'Syllabus & Guidance',
      tags: s.data.tags.join(' '),
    })),
  ];

  return new Response(JSON.stringify(index), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
