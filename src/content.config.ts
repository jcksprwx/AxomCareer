import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const faqSchema = z.object({
  question: z.string(),
  answer: z.string(),
});

const dateItemSchema = z.object({
  label: z.string(),
  date: z.string(),
});

const vacancyRowSchema = z.object({
  postName: z.string(),
  vacancies: z.union([z.number(), z.string()]),
  categoryBreakdown: z.string().optional(),
  qualification: z.string().optional(),
  payScale: z.string().optional(),
});

const importantLinkSchema = z.object({
  label: z.string(),
  url: z.string().url(),
});

const jobsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/jobs' }),
  schema: z.object({
    title: z.string(),
    organization: z.string(),
    category: z.enum([
      'assam-government-jobs',
      'central-government-jobs',
      'private-jobs',
      'northeast-jobs',
    ]),
    location: z.string(),
    districts: z.array(z.string()).default([]),
    vacancies: z.union([z.number(), z.string()]),
    qualification: z.array(z.string()).min(1),
    salary: z.string().optional(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    applicationStart: z.coerce.date().optional(),
    applicationEnd: z.coerce.date().optional(),
    examDate: z.string().optional(),
    status: z
      .enum(['open', 'closed', 'result-declared', 'admit-card-available', 'upcoming'])
      .default('open'),
    officialWebsite: z.string().url(),
    officialNotification: z.string().url().optional(),
    applyUrl: z.string().url().optional(),
    importantLinks: z.array(importantLinkSchema).optional(),
    ageLimit: z.string().optional(),
    ageRelaxation: z.string().optional(),
    applicationFee: z.string().optional(),
    selectionProcess: z.array(z.string()).optional(),
    importantDates: z.array(dateItemSchema).optional(),
    vacancyBreakdown: z.array(vacancyRowSchema).optional(),
    requiredDocuments: z.array(z.string()).optional(),
    faqs: z.array(faqSchema).optional(),
    featured: z.boolean().default(false),
    verified: z.boolean().default(false),
    isDemo: z.boolean().default(false),
    draft: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    description: z.string(),
  }),
});

const portalNoticeSchema = z.object({
  title: z.string(),
  organization: z.string(),
  publishedAt: z.coerce.date(),
  updatedAt: z.coerce.date().optional(),
  examDate: z.string().optional(),
  lastDate: z.coerce.date().optional(),
  status: z.string().default('Available'),
  location: z.string().default('Assam'),
  officialWebsite: z.string().url(),
  officialNotification: z.string().url().optional(),
  actionLabel: z.string().default('Visit Official Portal'),
  actionUrl: z.string().url().optional(),
  importantLinks: z.array(importantLinkSchema).optional(),
  featured: z.boolean().default(false),
  verified: z.boolean().default(false),
  isDemo: z.boolean().default(false),
  draft: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  description: z.string(),
  faqs: z.array(faqSchema).optional(),
});

const admitCardsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/admit-cards' }),
  schema: portalNoticeSchema,
});

const resultsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/results' }),
  schema: portalNoticeSchema,
});

const answerKeysCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/answer-keys' }),
  schema: portalNoticeSchema,
});

const admissionsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/admissions' }),
  schema: portalNoticeSchema.extend({
    qualification: z.array(z.string()).default([]),
  }),
});

const scholarshipsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/scholarships' }),
  schema: portalNoticeSchema.extend({
    amount: z.string().optional(),
    eligibility: z.string().optional(),
  }),
});

const syllabusCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/syllabus' }),
  schema: portalNoticeSchema.extend({
    examName: z.string().optional(),
    sectionType: z.enum(['syllabus', 'study-material', 'career-guidance']).default('syllabus'),
  }),
});

export const collections = {
  jobs: jobsCollection,
  'admit-cards': admitCardsCollection,
  results: resultsCollection,
  'answer-keys': answerKeysCollection,
  admissions: admissionsCollection,
  scholarships: scholarshipsCollection,
  syllabus: syllabusCollection,
};
