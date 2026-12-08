import { getCollection, type CollectionEntry } from 'astro:content';
import { JOB_CATEGORIES } from '@/data/categories';

export type JobEntry = CollectionEntry<'jobs'>;

export async function getPublishedJobs(): Promise<JobEntry[]> {
  const entries = await getCollection('jobs', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export async function getPublishedAdmitCards() {
  const entries = await getCollection('admit-cards', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export async function getPublishedResults() {
  const entries = await getCollection('results', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export async function getPublishedAnswerKeys() {
  const entries = await getCollection('answer-keys', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export async function getPublishedAdmissions() {
  const entries = await getCollection('admissions', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export async function getPublishedScholarships() {
  const entries = await getCollection('scholarships', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export async function getPublishedSyllabus() {
  const entries = await getCollection('syllabus', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );
}

export function getCategoryLabel(slug: string): string {
  return JOB_CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;
}

export function getCategoryShortLabel(slug: string): string {
  return JOB_CATEGORIES.find((c) => c.slug === slug)?.shortName ?? slug;
}
