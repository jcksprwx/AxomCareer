import { getCollection, type CollectionEntry } from 'astro:content';
import { JOB_CATEGORIES } from '@/data/categories';

export type JobEntry = CollectionEntry<'jobs'>;

function sortByLatest<T extends { data: { publishedAt: Date; updatedAt?: Date } }>(entries: T[]): T[] {
  return entries.sort((a, b) => {
    const aTime = (a.data.updatedAt ?? a.data.publishedAt).getTime();
    const bTime = (b.data.updatedAt ?? b.data.publishedAt).getTime();
    if (bTime !== aTime) return bTime - aTime;
    return b.data.publishedAt.getTime() - a.data.publishedAt.getTime();
  });
}

export async function getPublishedJobs(): Promise<JobEntry[]> {
  const entries = await getCollection('jobs', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export async function getPublishedAdmitCards() {
  const entries = await getCollection('admit-cards', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export async function getPublishedResults() {
  const entries = await getCollection('results', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export async function getPublishedAnswerKeys() {
  const entries = await getCollection('answer-keys', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export async function getPublishedAdmissions() {
  const entries = await getCollection('admissions', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export async function getPublishedScholarships() {
  const entries = await getCollection('scholarships', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export async function getPublishedSyllabus() {
  const entries = await getCollection('syllabus', ({ data }) => !data.draft);
  return sortByLatest(entries);
}

export function getCategoryLabel(slug: string): string {
  return JOB_CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;
}

export function getCategoryShortLabel(slug: string): string {
  return JOB_CATEGORIES.find((c) => c.slug === slug)?.shortName ?? slug;
}
