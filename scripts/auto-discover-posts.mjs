import fs from 'node:fs/promises';
import path from 'node:path';

const FEED_URL = 'https://www.assamcareer.com/feeds/posts/default?alt=json&max-results=10';
const STATE_PATH = path.resolve('scripts/auto-post-state.json');
const JOBS_DIR = path.resolve('src/content/jobs');
const MAX_POSTS_PER_RUN = Number(process.env.MAX_POSTS_PER_RUN || 3);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const ALLOWED_CATEGORIES = new Set([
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
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function yamlStr(val) {
  return JSON.stringify(String(val ?? ''));
}

function buildMarkdown(data) {
  const today = new Date().toISOString().slice(0, 10);
  const category = ALLOWED_CATEGORIES.has(data.category) ? data.category : 'assam-government-jobs';
  const quals = Array.isArray(data.qualification)
    ? data.qualification.filter((q) => ALLOWED_QUALIFICATIONS.has(q))
    : [];
  const finalQuals = quals.length ? quals : ['Graduate'];
  const districts = Array.isArray(data.districts)
    ? data.districts.map((d) => String(d).toLowerCase().trim()).filter(Boolean)
    : [];

  let officialWebsite = 'https://assam.gov.in';
  try {
    const parsed = new URL(data.officialWebsite);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      officialWebsite = parsed.toString();
    }
  } catch {
    // fallback already set
  }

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

async function generateWithGemini({ title, published, officialUrls, factDigest }) {
  const prompt = `You are an editor for Axom Career Hub (an independent Assam & Northeast India career portal).
Write a 100% ORIGINAL, concise, factual recruitment summary in JSON format based ONLY on the facts below.
Do NOT copy sentences from any source. Do NOT invent fake dates, fees, or URLs.
If this item is NOT a job/recruitment notification (e.g. an admit card, result, holiday list, or general article), return {"skip": true, "reason": "not a recruitment post"}.

Topic Title: ${title}
Feed Published Date: ${published}
Detected Official URLs: ${JSON.stringify(officialUrls)}
Extracted Facts Digest (for factual reference only): ${factDigest.slice(0, 3500)}

Return ONLY valid JSON with this exact structure (no markdown code fences):
{
  "skip": false,
  "slug": "kebab-case-filename-ending-in-2026-or-2027",
  "title": "Clean SEO title (e.g. Organization Recruitment 2026 – X Posts)",
  "organization": "Official organization name",
  "category": "assam-government-jobs | central-government-jobs | private-jobs | northeast-jobs",
  "location": "City / District (Assam) or All India",
  "districts": ["lowercase-assam-district-slug-if-applicable"],
  "vacancies": 10,
  "qualification": ["one or more of: Class 8 Pass, Class 10 Pass, Class 12 Pass, ITI, Diploma, Graduate, Post Graduate, Engineering, Other Qualifications"],
  "salary": "Optional verified pay scale string",
  "publishedAt": "YYYY-MM-DD",
  "applicationStart": "YYYY-MM-DD or omit",
  "applicationEnd": "YYYY-MM-DD or omit",
  "examDate": "Optional exam/interview date string",
  "officialWebsite": "https://official-domain-from-detected-urls",
  "applyUrl": "Optional https:// apply URL",
  "ageLimit": "Optional age limit summary",
  "applicationFee": "Optional fee summary",
  "selectionProcess": ["Step 1", "Step 2"],
  "importantDates": [{"label": "Last Date to Apply", "date": "DD Mon YYYY"}],
  "vacancyBreakdown": [{"postName": "Post Name", "vacancies": 10, "qualification": "Required qualification"}],
  "requiredDocuments": ["Doc 1", "Doc 2"],
  "faqs": [{"question": "Question?", "answer": "Short factual answer."}],
  "tags": ["Tag1", "Tag2", "Tag3"],
  "description": "1-sentence meta description under 160 chars",
  "overviewMarkdown": "2-3 original sentences summarizing the recruitment.",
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
  const existingFiles = new Set(await fs.readdir(JOBS_DIR));

  const feedRes = await fetch(FEED_URL, {
    headers: { 'User-Agent': 'AxomCareerHub-DiscoveryBot/1.0' },
  });
  if (!feedRes.ok) {
    throw new Error(`Failed to fetch discovery feed: HTTP ${feedRes.status}`);
  }

  const feedJson = await feedRes.json();
  const entries = feedJson?.feed?.entry || [];

  let createdCount = 0;

  for (const entry of entries) {
    if (createdCount >= MAX_POSTS_PER_RUN) break;

    const entryId = entry?.id?.$t;
    const title = entry?.title?.$t?.trim();
    const published = (entry?.published?.$t || new Date().toISOString()).slice(0, 10);
    const rawHtml = entry?.content?.$t || entry?.summary?.$t || '';

    if (!entryId || !title || processedIds.has(entryId)) continue;

    const officialUrls = extractOfficialUrls(rawHtml);
    const factDigest = stripHtml(rawHtml);

    console.log(`Evaluating: ${title}`);
    const generated = await generateWithGemini({ title, published, officialUrls, factDigest });

    processedIds.add(entryId);

    if (generated?.skip) {
      console.log(`  Skipped (${generated.reason || 'non-job entry'})`);
      continue;
    }

    const slug = slugify(generated.slug || generated.title || title);
    const filename = `${slug}.md`;
    if (!slug || existingFiles.has(filename)) {
      console.log(`  Skipped duplicate filename: ${filename}`);
      continue;
    }

    const markdown = buildMarkdown(generated);
    await fs.writeFile(path.join(JOBS_DIR, filename), markdown, 'utf8');
    existingFiles.add(filename);
    createdCount += 1;
    console.log(`  Created draft article: src/content/jobs/${filename}`);
  }

  state.processedIds = Array.from(processedIds).slice(-200);
  state.lastRunAt = new Date().toISOString();
  await fs.writeFile(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');

  console.log(`Done. Created ${createdCount} new draft recruitment post(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
