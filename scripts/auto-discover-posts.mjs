import fs from 'node:fs/promises';
import path from 'node:path';

const FEED_URL = 'https://www.assamcareer.com/feeds/posts/default?alt=json&max-results=15';
const STATE_PATH = path.resolve('scripts/auto-post-state.json');
const CONTENT_ROOT = path.resolve('src/content');
const MAX_POSTS_PER_RUN = Number(process.env.MAX_POSTS_PER_RUN || 3);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const COLLECTIONS = [
  'jobs',
  'admit-cards',
  'results',
  'answer-keys',
  'admissions',
  'scholarships',
  'syllabus',
];

const ALLOWED_JOB_CATEGORIES = new Set([
  'assam-government-jobs',
  'central-government-jobs',
  'private-jobs',
  'northeast-jobs',
]);

const ALLOWED_QUALIFICATIONS = new Set([
  'Class 8 Pass',
  'Class 10 Pass',
  'Class 12 Pass',
  'ITI',
  'Diploma',
  'Graduate',
  'Post Graduate',
  'Engineering',
  'Other Qualifications',
]);

const ALLOWED_SYLLABUS_SECTIONS = new Set([
  'syllabus',
  'study-material',
  'career-guidance',
]);

const BLOCKED_DOMAINS = [
  'assamcareer.com',
  'blogspot.com',
  'blogger.com',
  'googleusercontent.com',
  'ggpht.com',
  'facebook.com',
  'twitter.com',
  'x.com',
  't.me',
  'telegram.me',
  'whatsapp.com',
  'youtube.com',
  'youtu.be',
  'instagram.com',
  'linkedin.com',
  'google.com',
  'doubleclick.net',
];

const GENERIC_TOKENS = new Set([
  'recruitment', 'vacancy', 'vacancies', 'post', 'posts', 'online', 'apply', 'form',
  'notification', 'notice', 'admit', 'card', 'cards', 'result', 'results', 'answer',
  'key', 'keys', 'syllabus', 'exam', 'examination', 'admission', 'admissions', 'scholarship',
  'scholarships', 'assam', 'india', 'govt', 'government', 'released', 'out', 'download',
  'check', 'date', 'dates', 'last', 'for', 'and', 'the', 'of', 'in', 'to', 'at', 'by',
  'with', '2025', '2026', '2027', '2028',
]);

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractOfficialUrls(html) {
  const matches = html.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  const unique = new Set();
  for (const raw of matches) {
    try {
      const u = new URL(raw.replace(/[),.;]+$/, ''));
      const host = u.hostname.toLowerCase();
      if (BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) continue;
      if (!['http:', 'https:'].includes(u.protocol)) continue;
      unique.add(u.toString());
    } catch {
      // ignore invalid URLs
    }
  }
  return Array.from(unique).slice(0, 8);
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function distinctiveTokens(text) {
  return new Set(
    normalizeText(text)
      .split(' ')
      .filter((t) => t.length >= 2 && !GENERIC_TOKENS.has(t))
  );
}

function extractFrontmatterField(raw, field) {
  const match = raw.match(new RegExp(`^${field}:\\s*["']?(.+?)["']?\\s*$`, 'm'));
  return match ? match[1].replace(/^["']|["']$/g, '').trim() : '';
}

async function loadExistingCatalog() {
  const catalog = [];
  const slugSet = new Set();

  for (const col of COLLECTIONS) {
    const dir = path.join(CONTENT_ROOT, col);
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      continue;
    }

    for (const file of files) {
      if (!file.endsWith('.md') && !file.endsWith('.mdx')) continue;
      const slug = file.replace(/\.(md|mdx)$/i, '');
      slugSet.add(`${col}/${slug}`);

      const raw = await fs.readFile(path.join(dir, file), 'utf8');
      const title = extractFrontmatterField(raw, 'title') || slug.replace(/-/g, ' ');
      const organization = extractFrontmatterField(raw, 'organization');
      catalog.push({
        collection: col,
        slug,
        title,
        organization,
        normTitle: normalizeText(title),
        tokens: distinctiveTokens(`${title} ${organization}`),
      });
    }
  }

  return { catalog, slugSet };
}

function findDuplicate(candidateTitle, candidateCollection, catalog) {
  const normCandidate = normalizeText(candidateTitle);
  const candTokens = distinctiveTokens(candidateTitle);
  if (candTokens.size === 0) return null;

  for (const item of catalog) {
    if (candidateCollection && item.collection !== candidateCollection) continue;

    if (item.normTitle === normCandidate) {
      return `${item.collection}/${item.slug} (exact title match)`;
    }

    if (item.tokens.size === 0) continue;

    let overlap = 0;
    for (const t of candTokens) {
      if (item.tokens.has(t)) overlap += 1;
    }

    const minLen = Math.min(candTokens.size, item.tokens.size);
    const unionLen = new Set([...candTokens, ...item.tokens]).size;
    const jaccard = overlap / unionLen;
    const containment = overlap / minLen;

    if ((overlap >= 2 && containment >= 0.72) || jaccard >= 0.58) {
      return `${item.collection}/${item.slug} (${item.title})`;
    }
  }
  return null;
}

function yamlStr(val) {
  return JSON.stringify(String(val ?? ''));
}

function sanitizeUrl(url, fallback = 'https://assam.gov.in') {
  try {
    const parsed = new URL(String(url || ''));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // use fallback
  }
  return fallback;
}

function buildJobMarkdown(data) {
  const today = new Date().toISOString().slice(0, 10);
  const category = ALLOWED_JOB_CATEGORIES.has(data.category) ? data.category : 'assam-government-jobs';
  const quals = Array.isArray(data.qualification)
    ? data.qualification.filter((q) => ALLOWED_QUALIFICATIONS.has(q))
    : [];
  const finalQuals = quals.length ? quals : ['Graduate'];
  const districts = Array.isArray(data.districts)
    ? data.districts.map((d) => String(d).toLowerCase().trim()).filter(Boolean)
    : [];

  const officialWebsite = sanitizeUrl(data.officialWebsite);

  const lines = [
    '---',
    `title: ${yamlStr(data.title)}`,
    `organization: ${yamlStr(data.organization)}`,
    `category: ${yamlStr(category)}`,
    `location: ${yamlStr(data.location || 'Assam')}`,
  ];

  if (districts.length) {
    lines.push('districts:');
    for (const d of districts) lines.push(`  - ${yamlStr(d)}`);
  }

  const vac = typeof data.vacancies === 'number' ? data.vacancies : String(data.vacancies || 'See Notice');
  lines.push(`vacancies: ${typeof vac === 'number' ? vac : yamlStr(vac)}`);

  lines.push('qualification:');
  for (const q of finalQuals) lines.push(`  - ${yamlStr(q)}`);

  if (data.salary) lines.push(`salary: ${yamlStr(data.salary)}`);
  lines.push(`publishedAt: ${yamlStr(data.publishedAt || today)}`);
  lines.push(`updatedAt: ${yamlStr(today)}`);
  if (data.applicationStart && /^\d{4}-\d{2}-\d{2}$/.test(data.applicationStart)) {
    lines.push(`applicationStart: ${yamlStr(data.applicationStart)}`);
  }
  if (data.applicationEnd && /^\d{4}-\d{2}-\d{2}$/.test(data.applicationEnd)) {
    lines.push(`applicationEnd: ${yamlStr(data.applicationEnd)}`);
  }
  if (data.examDate) lines.push(`examDate: ${yamlStr(data.examDate)}`);

  lines.push('status: "open"');
  lines.push(`officialWebsite: ${yamlStr(officialWebsite)}`);
  if (data.applyUrl && /^https?:\/\//i.test(data.applyUrl)) {
    lines.push(`applyUrl: ${yamlStr(data.applyUrl)}`);
  }
  if (data.ageLimit) lines.push(`ageLimit: ${yamlStr(data.ageLimit)}`);
  if (data.applicationFee) lines.push(`applicationFee: ${yamlStr(data.applicationFee)}`);

  if (Array.isArray(data.selectionProcess) && data.selectionProcess.length) {
    lines.push('selectionProcess:');
    for (const step of data.selectionProcess) lines.push(`  - ${yamlStr(step)}`);
  }

  if (Array.isArray(data.importantDates) && data.importantDates.length) {
    lines.push('importantDates:');
    for (const item of data.importantDates) {
      if (item?.label && item?.date) {
        lines.push(`  - label: ${yamlStr(item.label)}`);
        lines.push(`    date: ${yamlStr(item.date)}`);
      }
    }
  }

  if (Array.isArray(data.vacancyBreakdown) && data.vacancyBreakdown.length) {
    lines.push('vacancyBreakdown:');
    for (const row of data.vacancyBreakdown) {
      if (row?.postName) {
        lines.push(`  - postName: ${yamlStr(row.postName)}`);
        const rowVac = typeof row.vacancies === 'number' ? row.vacancies : yamlStr(row.vacancies || 'As per notice');
        lines.push(`    vacancies: ${rowVac}`);
        if (row.qualification) lines.push(`    qualification: ${yamlStr(row.qualification)}`);
        if (row.payScale) lines.push(`    payScale: ${yamlStr(row.payScale)}`);
      }
    }
  }

  if (Array.isArray(data.requiredDocuments) && data.requiredDocuments.length) {
    lines.push('requiredDocuments:');
    for (const doc of data.requiredDocuments) lines.push(`  - ${yamlStr(doc)}`);
  }

  if (Array.isArray(data.faqs) && data.faqs.length) {
    lines.push('faqs:');
    for (const f of data.faqs) {
      if (f?.question && f?.answer) {
        lines.push(`  - question: ${yamlStr(f.question)}`);
        lines.push(`    answer: ${yamlStr(f.answer)}`);
      }
    }
  }

  lines.push('featured: false');
  lines.push('verified: false');
  lines.push('isDemo: false');

  const tags = Array.isArray(data.tags) && data.tags.length ? data.tags : [data.organization || 'Assam Jobs'];
  lines.push('tags:');
  for (const t of tags.slice(0, 6)) lines.push(`  - ${yamlStr(t)}`);

  lines.push(`description: ${yamlStr(data.description || data.title)}`);
  lines.push('---');
  lines.push('');
  lines.push('## Recruitment Overview');
  lines.push('');
  lines.push(String(data.overviewMarkdown || '').trim());
  lines.push('');
  lines.push('## How to Apply');
  lines.push('');
  lines.push(String(data.howToApplyMarkdown || '').trim());
  lines.push('');

  return lines.join('\n');
}

function buildPortalNoticeMarkdown(collection, data) {
  const today = new Date().toISOString().slice(0, 10);
  const officialWebsite = sanitizeUrl(data.officialWebsite);

  const lines = [
    '---',
    `title: ${yamlStr(data.title)}`,
    `organization: ${yamlStr(data.organization)}`,
    `publishedAt: ${yamlStr(data.publishedAt || today)}`,
    `updatedAt: ${yamlStr(today)}`,
  ];

  if (data.examDate) lines.push(`examDate: ${yamlStr(data.examDate)}`);
  if (data.lastDate && /^\d{4}-\d{2}-\d{2}$/.test(data.lastDate)) {
    lines.push(`lastDate: ${yamlStr(data.lastDate)}`);
  }

  lines.push(`status: ${yamlStr(data.status || 'Available')}`);
  lines.push(`location: ${yamlStr(data.location || 'Assam')}`);

  if (collection === 'admissions') {
    const quals = Array.isArray(data.qualification)
      ? data.qualification.filter((q) => ALLOWED_QUALIFICATIONS.has(q))
      : [];
    lines.push('qualification:');
    for (const q of (quals.length ? quals : ['Class 12 Pass'])) {
      lines.push(`  - ${yamlStr(q)}`);
    }
  }

  if (collection === 'scholarships') {
    if (data.amount) lines.push(`amount: ${yamlStr(data.amount)}`);
    if (data.eligibility) lines.push(`eligibility: ${yamlStr(data.eligibility)}`);
  }

  if (collection === 'syllabus') {
    if (data.examName) lines.push(`examName: ${yamlStr(data.examName)}`);
    const sec = ALLOWED_SYLLABUS_SECTIONS.has(data.sectionType) ? data.sectionType : 'syllabus';
    lines.push(`sectionType: ${yamlStr(sec)}`);
  }

  lines.push(`officialWebsite: ${yamlStr(officialWebsite)}`);
  lines.push(`actionLabel: ${yamlStr(data.actionLabel || 'Visit Official Portal')}`);
  if (data.applyUrl && /^https?:\/\//i.test(data.applyUrl)) {
    lines.push(`actionUrl: ${yamlStr(data.applyUrl)}`);
  } else {
    lines.push(`actionUrl: ${yamlStr(officialWebsite)}`);
  }

  lines.push('featured: false');
  lines.push('verified: false');
  lines.push('isDemo: false');

  const tags = Array.isArray(data.tags) && data.tags.length ? data.tags : [data.organization || collection];
  lines.push('tags:');
  for (const t of tags.slice(0, 6)) lines.push(`  - ${yamlStr(t)}`);

  lines.push(`description: ${yamlStr(data.description || data.title)}`);

  if (Array.isArray(data.faqs) && data.faqs.length) {
    lines.push('faqs:');
    for (const f of data.faqs) {
      if (f?.question && f?.answer) {
        lines.push(`  - question: ${yamlStr(f.question)}`);
        lines.push(`    answer: ${yamlStr(f.answer)}`);
      }
    }
  }

  lines.push('---');
  lines.push('');
  lines.push('## Overview');
  lines.push('');
  lines.push(String(data.overviewMarkdown || '').trim());
  lines.push('');
  lines.push('## Important Steps & Instructions');
  lines.push('');
  lines.push(String(data.howToApplyMarkdown || '').trim());
  lines.push('');

  return lines.join('\n');
}

async function generateWithGemini({ title, published, officialUrls, factDigest, existingTitlesList }) {
  const prompt = `You are an editor for Axom Career Hub (an independent Assam & Northeast India career portal).
Classify this announcement into one of these collections:
- "jobs": Recruitment notifications (govt, PSU, college, private)
- "admit-cards": Admit cards / hall tickets / exam city slips / exam schedules
- "results": Exam results / merit lists / selection lists
- "answer-keys": Provisional or final answer keys
- "admissions": College/university admissions & entrance exams
- "scholarships": Student scholarships & fellowships
- "syllabus": Exam syllabus, study materials, career guidance, or official holiday calendars

Write a 100% ORIGINAL, concise, factual summary in JSON format based ONLY on the facts below.
Do NOT copy sentences from any source. Do NOT invent fake dates, fees, or URLs.

CRITICAL DUPLICATE CHECK:
Review the existing posts list below. If this announcement covers the SAME recruitment/exam/notice that is already published (even if worded slightly differently), return {"skip": true, "reason": "duplicate of existing post"}.

Existing Published Posts (collection: title):
${existingTitlesList}

New Candidate Topic Title: ${title}
Feed Published Date: ${published}
Detected Official URLs: ${JSON.stringify(officialUrls)}
Extracted Facts Digest (for factual reference only): ${factDigest.slice(0, 3500)}

Return ONLY valid JSON with this structure (no markdown code fences):
{
  "skip": false,
  "collection": "jobs | admit-cards | results | answer-keys | admissions | scholarships | syllabus",
  "slug": "kebab-case-filename-ending-in-2026-or-2027",
  "title": "Clean SEO title",
  "organization": "Official organization name",
  "category": "(for jobs only) assam-government-jobs | central-government-jobs | private-jobs | northeast-jobs",
  "location": "City / District (Assam) or All India",
  "districts": ["(for jobs only) lowercase-assam-district-slug"],
  "vacancies": "(for jobs only) number or short string",
  "qualification": ["one or more of: Class 8 Pass, Class 10 Pass, Class 12 Pass, ITI, Diploma, Graduate, Post Graduate, Engineering, Other Qualifications"],
  "salary": "Optional verified pay scale",
  "publishedAt": "YYYY-MM-DD",
  "applicationStart": "YYYY-MM-DD or omit",
  "applicationEnd": "YYYY-MM-DD or omit",
  "lastDate": "(for non-jobs) YYYY-MM-DD or omit",
  "examDate": "Optional exam/interview date string",
  "status": "Available | Admit Card Available | Result Declared | Answer Key Released | Registration Open",
  "sectionType": "(for syllabus only) syllabus | study-material | career-guidance",
  "examName": "(for syllabus only) Exam or topic name",
  "amount": "(for scholarships only) Scholarship amount",
  "eligibility": "(for scholarships only) Short eligibility summary",
  "officialWebsite": "https://official-domain-from-detected-urls",
  "applyUrl": "Optional https:// action or apply URL",
  "actionLabel": "(for non-jobs) Visit Official Portal / Download Admit Card / Check Result",
  "ageLimit": "Optional age limit summary",
  "applicationFee": "Optional fee summary",
  "selectionProcess": ["Step 1", "Step 2"],
  "importantDates": [{"label": "Last Date", "date": "DD Mon YYYY"}],
  "vacancyBreakdown": [{"postName": "Post Name", "vacancies": 10, "qualification": "Required qualification"}],
  "requiredDocuments": ["Doc 1", "Doc 2"],
  "faqs": [{"question": "Question?", "answer": "Short factual answer."}],
  "tags": ["Tag1", "Tag2", "Tag3"],
  "description": "1-sentence meta description under 160 chars",
  "overviewMarkdown": "2-3 original sentences summarizing the notice.",
  "howToApplyMarkdown": "1. Step one\\n2. Step two\\n3. Step three"
}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }

  const json = await res.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Empty response from Gemini API');
  return JSON.parse(rawText);
}

async function main() {
  if (!GEMINI_API_KEY) {
    console.error('Missing GEMINI_API_KEY environment variable. Add it in GitHub Repository Secrets.');
    process.exit(1);
  }

  const state = JSON.parse(await fs.readFile(STATE_PATH, 'utf8'));
  const processedIds = new Set(state.processedIds || []);
  const { catalog, slugSet } = await loadExistingCatalog();

  console.log(`Scanned ${catalog.length} existing posts across ${COLLECTIONS.length} collections.`);

  const feedRes = await fetch(FEED_URL, {
    headers: { 'User-Agent': 'AxomCareerHub-DiscoveryBot/1.0' },
  });
  if (!feedRes.ok) {
    throw new Error(`Failed to fetch discovery feed: HTTP ${feedRes.status}`);
  }

  const feedJson = await feedRes.json();
  const entries = feedJson?.feed?.entry || [];

  const existingTitlesList = catalog
    .slice(0, 120)
    .map((c) => `- [${c.collection}] ${c.title}`)
    .join('\n');

  let createdCount = 0;

  for (const entry of entries) {
    if (createdCount >= MAX_POSTS_PER_RUN) break;

    const entryId = entry?.id?.$t;
    const title = entry?.title?.$t?.trim();
    const published = (entry?.published?.$t || new Date().toISOString()).slice(0, 10);
    const rawHtml = entry?.content?.$t || entry?.summary?.$t || '';

    if (!entryId || !title || processedIds.has(entryId)) continue;

    // Pre-check against ALL existing posts before calling Gemini
    const preDup = findDuplicate(title, null, catalog);
    if (preDup) {
      console.log(`Skipped (pre-scan duplicate of ${preDup}): ${title}`);
      processedIds.add(entryId);
      continue;
    }

    const officialUrls = extractOfficialUrls(rawHtml);
    const factDigest = stripHtml(rawHtml);

    console.log(`Evaluating: ${title}`);
    const generated = await generateWithGemini({
      title,
      published,
      officialUrls,
      factDigest,
      existingTitlesList,
    });

    processedIds.add(entryId);

    if (generated?.skip) {
      console.log(`  Skipped (${generated.reason || 'non-applicable / duplicate'})`);
      continue;
    }

    const collection = COLLECTIONS.includes(generated.collection) ? generated.collection : 'jobs';
    const slug = slugify(generated.slug || generated.title || title);
    const key = `${collection}/${slug}`;

    if (!slug || slugSet.has(key)) {
      console.log(`  Skipped duplicate slug: ${key}`);
      continue;
    }

    // Post-check generated title against existing catalog in the target collection
    const postDup = findDuplicate(generated.title || title, collection, catalog);
    if (postDup) {
      console.log(`  Skipped (post-scan duplicate of ${postDup}): ${generated.title}`);
      continue;
    }

    const markdown =
      collection === 'jobs'
        ? buildJobMarkdown(generated)
        : buildPortalNoticeMarkdown(collection, generated);

    const outPath = path.join(CONTENT_ROOT, collection, `${slug}.md`);
    await fs.writeFile(outPath, markdown, 'utf8');

    slugSet.add(key);
    catalog.push({
      collection,
      slug,
      title: generated.title || title,
      organization: generated.organization || '',
      normTitle: normalizeText(generated.title || title),
      tokens: distinctiveTokens(`${generated.title || title} ${generated.organization || ''}`),
    });

    createdCount += 1;
    console.log(`  Created draft article: src/content/${collection}/${slug}.md`);
  }

  state.processedIds = Array.from(processedIds).slice(-250);
  state.lastRunAt = new Date().toISOString();
  await fs.writeFile(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');

  console.log(`Done. Created ${createdCount} new draft post(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
