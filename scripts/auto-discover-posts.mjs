import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const FEED_URL = 'https://www.assamcareer.com/feeds/posts/default?alt=json&max-results=20';
const STATE_PATH = path.resolve('scripts/auto-post-state.json');
const CONTENT_ROOT = path.resolve('src/content');
const MAX_POSTS_PER_RUN = Number(process.env.MAX_POSTS_PER_RUN || 6);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODELS = Array.from(
  new Set([
    process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.0-flash',
  ])
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  'www.google.com',
  'accounts.google.com',
  'ads.google.com',
  'support.google.com',
  'play.google.com',
  'maps.google.com',
  'doubleclick.net',
  'schema.org',
  'w3.org',
  'googleapis.com',
  'gstatic.com',
  'cloudflare.com',
  'jsdelivr.net',
  'fontawesome.com',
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

function extractPostBody(html) {
  const bodyMatch =
    html.match(/<div[^>]*class=["'][^"']*post-body[^"']*["'][^>]*>([\s\S]*?)<div[^>]*class=["'][^"']*post-footer/i) ||
    [null, html];
  return bodyMatch[1] || html;
}

function extractLabeledLinks(html) {
  const body = extractPostBody(html);

  const byUrl = new Map();
  const addLink = (rawHref, labelText) => {
    try {
      const u = new URL(rawHref.trim().replace(/&amp;/gi, '&'));
      const host = u.hostname.toLowerCase();
      if (BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return;
      if (!['http:', 'https:'].includes(u.protocol)) return;
      if (/\.(?:jpg|jpeg|png|webp|gif|svg)(?:\?|$)/i.test(u.pathname)) return;
      const urlStr = u.toString();
      const cleanLabel = String(labelText || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!byUrl.has(urlStr) || (cleanLabel && byUrl.get(urlStr) === u.hostname)) {
        byUrl.set(urlStr, cleanLabel || u.hostname);
      }
    } catch {
      // ignore invalid URLs
    }
  };

  // 1. Parse table rows first so deeply nested <span> tags don't hide column-1 labels
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(body)) !== null) {
    const rowHtml = rowMatch[1];
    const cells = [...rowHtml.matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map((c) => c[1]);
    if (cells.length < 2) continue;
    const rowLabel = stripHtml(cells[0]).slice(0, 80);
    const cellLinks = [...rowHtml.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    for (const a of cellLinks) {
      const anchorText = stripHtml(a[2]).slice(0, 60);
      const label = anchorText && !/^click\s*here$/i.test(anchorText)
        ? (rowLabel ? `${rowLabel} - ${anchorText}` : anchorText)
        : (rowLabel || anchorText);
      addLink(a[1], label);
    }
  }

  // 2. Parse remaining anchors in body with wider lookback for nested <span> tags
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = anchorRegex.exec(body)) !== null) {
    const anchorText = stripHtml(m[2]).slice(0, 60);
    const rawBefore = body.slice(Math.max(0, m.index - 1200), m.index).replace(/^[^<]*>/, '');
    const beforeText = stripHtml(rawBefore).slice(-90);
    const combined = anchorText && !/^click\s*here$/i.test(anchorText)
      ? anchorText
      : beforeText
        ? `${beforeText} (${anchorText || 'Link'})`
        : anchorText;
    addLink(m[1], combined);
  }

  const rawMatches = body.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  for (const raw of rawMatches) {
    addLink(raw.replace(/[),.;]+$/, ''), '');
  }

  return Array.from(byUrl.entries())
    .slice(0, 15)
    .map(([url, label]) => ({ label, url }));
}

async function fetchViaCurl(url) {
  try {
    const { stdout } = await execFileAsync(
      'curl',
      [
        '-sL',
        '--compressed',
        '--max-time',
        '20',
        '-A',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        '-H',
        'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        '-H',
        'Referer: https://www.assamcareer.com/',
        url,
      ],
      { maxBuffer: 5 * 1024 * 1024 }
    );
    return stdout || '';
  } catch {
    return '';
  }
}

async function fetchFullPostHtml(entry, fallbackHtml) {
  const altUrl = (entry?.link || []).find((l) => l?.rel === 'alternate')?.href;
  if (!altUrl) return { html: fallbackHtml, isFull: false };
  const mobileUrl = altUrl.includes('?') ? `${altUrl}&m=1` : `${altUrl}?m=1`;
  const candidates = [altUrl, mobileUrl, altUrl];

  for (let attempt = 0; attempt < candidates.length; attempt++) {
    const targetUrl = candidates[attempt];
    try {
      const res = await fetch(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          Referer: 'https://www.assamcareer.com/',
        },
      });
      if (res.ok) {
        const fullHtml = await res.text();
        if (fullHtml && fullHtml.length > fallbackHtml.length && /post-body/i.test(fullHtml)) {
          return { html: fullHtml, isFull: true };
        }
      } else {
        console.warn(`  fetchFullPostHtml HTTP ${res.status} for ${targetUrl} (attempt ${attempt + 1})`);
      }
    } catch (err) {
      console.warn(`  fetchFullPostHtml error for ${targetUrl} (attempt ${attempt + 1}): ${err?.message || err}`);
    }
    await sleep(2000 * (attempt + 1));
  }

  // Fallback to curl (different TLS/HTTP2 fingerprint if Node fetch is challenged)
  const curlHtml = await fetchViaCurl(altUrl);
  if (curlHtml && curlHtml.length > fallbackHtml.length && /post-body/i.test(curlHtml)) {
    return { html: curlHtml, isFull: true };
  }

  console.warn(`  Could not fetch full post HTML for ${altUrl}; will retry on next run`);
  return { html: fallbackHtml, isFull: false };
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
      const filePath = path.join(dir, file);
      slugSet.add(`${col}/${slug}`);

      const raw = await fs.readFile(filePath, 'utf8');
      const title = extractFrontmatterField(raw, 'title') || slug.replace(/-/g, ' ');
      const organization = extractFrontmatterField(raw, 'organization');
      const publishedAt = extractFrontmatterField(raw, 'publishedAt');
      const applicationEnd = extractFrontmatterField(raw, 'applicationEnd');
      const lastDate = extractFrontmatterField(raw, 'lastDate');
      const examDate = extractFrontmatterField(raw, 'examDate');
      const vacancies = extractFrontmatterField(raw, 'vacancies');
      const status = extractFrontmatterField(raw, 'status');
      const officialWebsite = extractFrontmatterField(raw, 'officialWebsite');
      const officialNotification = extractFrontmatterField(raw, 'officialNotification');
      const applyUrl = extractFrontmatterField(raw, 'applyUrl');
      const actionUrl = extractFrontmatterField(raw, 'actionUrl');
      const verified = extractFrontmatterField(raw, 'verified') === 'true';
      const featured = extractFrontmatterField(raw, 'featured') === 'true';

      catalog.push({
        collection: col,
        slug,
        filePath,
        title,
        organization,
        publishedAt,
        applicationEnd,
        lastDate,
        examDate,
        vacancies,
        status,
        officialWebsite,
        officialNotification,
        applyUrl,
        actionUrl,
        verified,
        featured,
        normTitle: normalizeText(title),
        tokens: distinctiveTokens(`${title} ${organization}`),
      });
    }
  }

  return { catalog, slugSet };
}

function findMatchingPost(candidateTitle, candidateCollection, catalog) {
  const normCandidate = normalizeText(candidateTitle);
  const candTokens = distinctiveTokens(candidateTitle);
  if (candTokens.size === 0) return null;

  for (const item of catalog) {
    if (candidateCollection && item.collection !== candidateCollection) continue;

    if (item.normTitle === normCandidate) return item;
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
      return item;
    }
  }
  return null;
}

function yamlStr(val) {
  return JSON.stringify(String(val ?? ''));
}

function normalizeMarkdownTables(md) {
  let text = String(md ?? '').trim();
  if (!text) return '';
  // Split flattened Markdown table rows like `| col1 | col2 | | :--- | :--- |` onto separate lines
  text = text.replace(/\|\s+\|(?=\s*[:-]*\s*\S)/g, '|\n|');
  // Ensure a blank line before a table block when preceded by non-table text
  text = text.replace(/([^\n|])\n(\|[^\n]+\|\n\|[\s:|-]+\|)/g, '$1\n\n$2');
  return text;
}

function sanitizeUrl(url, fallback = 'https://assam.gov.in', allowMailto = false) {
  try {
    const parsed = new URL(String(url || ''));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || (allowMailto && parsed.protocol === 'mailto:')) {
      return parsed.toString();
    }
  } catch {
    // use fallback
  }
  return fallback;
}

function normalizeImportantLinks(rawLinks, excludeUrls = []) {
  if (!Array.isArray(rawLinks)) return [];
  const seen = new Set(excludeUrls.filter(Boolean));
  const out = [];
  for (const item of rawLinks) {
    const label = String(item?.label || '').trim();
    const url = sanitizeUrl(item?.url, '');
    if (!label || !url || seen.has(url)) continue;
    seen.add(url);
    out.push({ label, url });
    if (out.length >= 6) break;
  }
  return out;
}

function inferLinksFromLabeledLinks(labeledLinks = []) {
  let applyUrl = '';
  let officialNotification = '';
  let officialWebsite = '';

  for (const item of labeledLinks) {
    const label = String(item?.label || '');
    const url = sanitizeUrl(item?.url, '', true);
    if (!url) continue;

    if (!applyUrl && /\b(apply|application|registration|online\s*form|admit\s*card|result|merit\s*list|answer\s*key|download\s*link)\b/i.test(label)) {
      applyUrl = url;
    } else if (url.startsWith('mailto:')) {
      continue;
    } else if (!officialNotification && (/\b(notification|advertisement|advt|corrigendum|notice|prospectus|brochure)\b/i.test(label) || /\.pdf(?:\?|$)/i.test(url))) {
      officialNotification = url;
    } else if (!officialWebsite && /\b(official\s*website|website|home\s*page|portal)\b/i.test(label)) {
      officialWebsite = url;
    }
  }

  if (!officialWebsite) {
    officialWebsite = sanitizeUrl(labeledLinks.find((l) => l?.url)?.url, '');
  }

  return { applyUrl, officialNotification, officialWebsite };
}

function resolveUrls({ data, existing = null, labeledLinks = [] }) {
  const inferred = inferLinksFromLabeledLinks(labeledLinks);
  const pick = (...candidates) => {
    for (const c of candidates) {
      const clean = sanitizeUrl(c, '');
      if (clean) return clean;
    }
    return '';
  };

  const rawWebsite = sanitizeUrl(data.officialWebsite, '');
  const nonGenericWebsite = rawWebsite && rawWebsite !== 'https://assam.gov.in' ? rawWebsite : '';

  const officialWebsite =
    pick(nonGenericWebsite, inferred.officialWebsite, existing?.officialWebsite) || 'https://assam.gov.in';
  const officialNotification = pick(
    data.officialNotification,
    inferred.officialNotification,
    existing?.officialNotification
  );

  const norm = (u) => String(u || '').replace(/\/+$/, '');
  const rawApply = sanitizeUrl(data.applyUrl, '', true) || sanitizeUrl(data.actionUrl, '', true);
  const applyIsGenericHomepage =
    rawApply && (norm(rawApply) === norm(officialWebsite) || norm(rawApply) === 'https://assam.gov.in');
  const applyUrl =
    (applyIsGenericHomepage && inferred.applyUrl)
      ? inferred.applyUrl
      : rawApply || inferred.applyUrl || sanitizeUrl(existing?.applyUrl, '', true) || sanitizeUrl(existing?.actionUrl, '', true);

  return { officialWebsite, officialNotification, applyUrl };
}

function buildJobMarkdown(data, existing = null, labeledLinks = []) {
  const nowIso = new Date().toISOString();
  const category = ALLOWED_JOB_CATEGORIES.has(data.category) ? data.category : 'assam-government-jobs';
  const quals = Array.isArray(data.qualification)
    ? data.qualification.filter((q) => ALLOWED_QUALIFICATIONS.has(q))
    : [];
  const finalQuals = quals.length ? quals : ['Graduate'];
  const districts = Array.isArray(data.districts)
    ? data.districts.map((d) => String(d).toLowerCase().trim()).filter(Boolean)
    : [];

  const { officialWebsite, officialNotification, applyUrl } = resolveUrls({
    data,
    existing,
    labeledLinks,
  });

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
  lines.push(`publishedAt: ${yamlStr(existing?.publishedAt || data.publishedAt || nowIso)}`);
  lines.push(`updatedAt: ${yamlStr(nowIso)}`);
  if (data.applicationStart && /^\d{4}-\d{2}-\d{2}$/.test(data.applicationStart)) {
    lines.push(`applicationStart: ${yamlStr(data.applicationStart)}`);
  }
  if (data.applicationEnd && /^\d{4}-\d{2}-\d{2}$/.test(data.applicationEnd)) {
    lines.push(`applicationEnd: ${yamlStr(data.applicationEnd)}`);
  }
  if (data.examDate) lines.push(`examDate: ${yamlStr(data.examDate)}`);

  lines.push(`status: ${yamlStr(data.status || 'open')}`);
  lines.push(`officialWebsite: ${yamlStr(officialWebsite)}`);
  if (officialNotification) {
    lines.push(`officialNotification: ${yamlStr(officialNotification)}`);
  }
  if (applyUrl) {
    lines.push(`applyUrl: ${yamlStr(applyUrl)}`);
  }
  const extraLinks = normalizeImportantLinks(data.importantLinks, [
    officialWebsite,
    officialNotification,
    applyUrl,
  ]);
  if (extraLinks.length) {
    lines.push('importantLinks:');
    for (const l of extraLinks) {
      lines.push(`  - label: ${yamlStr(l.label)}`);
      lines.push(`    url: ${yamlStr(l.url)}`);
    }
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

  lines.push(`featured: ${existing?.featured ? 'true' : 'false'}`);
  lines.push(`verified: ${existing?.verified ? 'true' : 'false'}`);
  lines.push('isDemo: false');

  const tags = Array.isArray(data.tags) && data.tags.length ? data.tags : [data.organization || 'Assam Jobs'];
  lines.push('tags:');
  for (const t of tags.slice(0, 6)) lines.push(`  - ${yamlStr(t)}`);

  lines.push(`description: ${yamlStr(data.description || data.title)}`);
  lines.push('---');
  lines.push('');
  lines.push('## Recruitment Overview');
  lines.push('');
  lines.push(normalizeMarkdownTables(data.overviewMarkdown));
  lines.push('');
  lines.push('## How to Apply');
  lines.push('');
  lines.push(normalizeMarkdownTables(data.howToApplyMarkdown));
  lines.push('');

  return lines.join('\n');
}

function buildPortalNoticeMarkdown(collection, data, existing = null, labeledLinks = []) {
  const nowIso = new Date().toISOString();
  const { officialWebsite, officialNotification, applyUrl } = resolveUrls({
    data,
    existing,
    labeledLinks,
  });

  const lines = [
    '---',
    `title: ${yamlStr(data.title)}`,
    `organization: ${yamlStr(data.organization)}`,
    `publishedAt: ${yamlStr(existing?.publishedAt || data.publishedAt || nowIso)}`,
    `updatedAt: ${yamlStr(nowIso)}`,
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
  if (officialNotification) {
    lines.push(`officialNotification: ${yamlStr(officialNotification)}`);
  }
  lines.push(`actionLabel: ${yamlStr(data.actionLabel || 'Visit Official Portal')}`);
  const actionUrl = applyUrl || officialWebsite;
  lines.push(`actionUrl: ${yamlStr(actionUrl)}`);
  const extraLinks = normalizeImportantLinks(data.importantLinks, [
    officialWebsite,
    officialNotification,
    actionUrl,
  ]);
  if (extraLinks.length) {
    lines.push('importantLinks:');
    for (const l of extraLinks) {
      lines.push(`  - label: ${yamlStr(l.label)}`);
      lines.push(`    url: ${yamlStr(l.url)}`);
    }
  }

  lines.push(`featured: ${existing?.featured ? 'true' : 'false'}`);
  lines.push(`verified: ${existing?.verified ? 'true' : 'false'}`);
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
  lines.push(normalizeMarkdownTables(data.overviewMarkdown));
  lines.push('');
  lines.push('## Important Steps & Instructions');
  lines.push('');
  lines.push(normalizeMarkdownTables(data.howToApplyMarkdown));
  lines.push('');

  return lines.join('\n');
}

async function generateWithGemini({ title, published, labeledLinks, factDigest, existingTitlesList, matchedPost }) {
  const modeBlock = matchedPost
    ? `EXISTING MATCH FOUND ON OUR SITE:
- Collection: ${matchedPost.collection}
- Slug: ${matchedPost.slug}
- Existing Title: ${matchedPost.title}
- Existing Vacancies: ${matchedPost.vacancies || 'N/A'}
- Existing Application End / Last Date: ${matchedPost.applicationEnd || matchedPost.lastDate || 'N/A'}
- Existing Exam Date: ${matchedPost.examDate || 'N/A'}
- Existing Status: ${matchedPost.status || 'N/A'}

Compare the new facts below with this existing post:
- If there are NO meaningful updates (same deadline, same vacancies, same exam date, same status), return {"action": "skip", "reason": "duplicate with no new updates"}.
- If there ARE real updates (extended last date, revised vacancies, new exam date, new result/admit-card link, or status change), return {"action": "update", ...full updated JSON fields...} keeping the same "collection" and "slug" so our existing post is updated in place!`
    : `Review the existing posts list below. If this announcement covers the SAME recruitment/exam/notice already published without new data, return {"action": "skip", "reason": "duplicate of existing post"}. Otherwise return {"action": "create", ...}.

Existing Published Posts (collection: title):
${existingTitlesList}`;

  const prompt = `You are an editor for JobArchive (jobarchive.in), an independent Assam & Northeast India career portal.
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

${modeBlock}

New Candidate Topic Title: ${title}
Feed Published Date: ${published}
Detected Official & Important Links (use exact URLs from here for Advertisement PDF, Direct Apply Link, Official Website & extra links): ${JSON.stringify(labeledLinks)}
Extracted Facts Digest (for factual reference only): ${factDigest.slice(0, 3500)}

Return ONLY valid JSON with this structure (no markdown code fences):
{
  "action": "create | update | skip",
  "reason": "Optional reason if skipped or brief summary of what changed if updated",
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
  "status": "open | Available | Admit Card Available | Result Declared | Answer Key Released | Registration Open",
  "sectionType": "(for syllabus only) syllabus | study-material | career-guidance",
  "examName": "(for syllabus only) Exam or topic name",
  "amount": "(for scholarships only) Scholarship amount",
  "eligibility": "(for scholarships only) Short eligibility summary",
  "officialWebsite": "https://official-domain-from-detected-links",
  "officialNotification": "Direct Advertisement / Official Notification PDF URL from detected links (or omit)",
  "applyUrl": "Direct Application / Apply Online / Download URL from detected links (or omit)",
  "importantLinks": [{"label": "Application Form / Admit Card / Syllabus / Corrigendum", "url": "https://exact-url-from-detected-links"}],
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

  const retryDelays = [3000, 6000, 12000, 20000, 30000];
  let lastError = null;

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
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

        if (res.ok) {
          const json = await res.json();
          const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!rawText) throw new Error(`Empty response from ${model}`);
          return JSON.parse(rawText);
        }

        const errText = (await res.text()).slice(0, 300);
        lastError = new Error(`Gemini (${model}) HTTP ${res.status}: ${errText}`);

        // Model deprecated / unavailable -> skip retries on this model and try next fallback model
        if (res.status === 404) {
          console.warn(`  Model ${model} unavailable (404). Trying next fallback model...`);
          break;
        }

        // Transient rate-limit or server overload -> retry with backoff
        if ([429, 500, 502, 503, 504].includes(res.status) && attempt < retryDelays.length) {
          const waitMs = retryDelays[attempt];
          console.warn(`  ${model} returned HTTP ${res.status}. Retrying in ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }

        break;
      } catch (err) {
        lastError = err;
        if (attempt < retryDelays.length) {
          const waitMs = retryDelays[attempt];
          console.warn(`  ${model} request error (${err.message}). Retrying in ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }
      }
    }
  }

  throw lastError || new Error('All Gemini models failed');
}

async function main() {
  if (!GEMINI_API_KEY) {
    console.error('Missing GEMINI_API_KEY environment variable. Add it in GitHub Repository Secrets.');
    process.exit(1);
  }

  const state = JSON.parse(await fs.readFile(STATE_PATH, 'utf8'));
  const processedEntries = state.processedEntries || {};
  for (const legacyId of state.processedIds || []) {
    if (!processedEntries[legacyId]) processedEntries[legacyId] = 'legacy';
  }

  const { catalog, slugSet } = await loadExistingCatalog();
  console.log(`Scanned ${catalog.length} existing posts across ${COLLECTIONS.length} collections.`);

  let feedRes = null;
  for (let i = 0; i < 5; i++) {
    feedRes = await fetch(FEED_URL, {
      headers: { 'User-Agent': 'JobArchive-DiscoveryBot/1.0' },
    });
    if (feedRes.ok) break;
    await sleep(3000 * (i + 1));
  }
  if (!feedRes || !feedRes.ok) {
    throw new Error(`Failed to fetch discovery feed: HTTP ${feedRes?.status || 'network error'}`);
  }

  const feedJson = await feedRes.json();
  const entries = feedJson?.feed?.entry || [];

  const existingTitlesList = catalog
    .slice(0, 120)
    .map((c) => `- [${c.collection}] ${c.title}`)
    .join('\n');

  let changedCount = 0;

  for (const entry of entries) {
    if (changedCount >= MAX_POSTS_PER_RUN) break;

    const entryId = entry?.id?.$t;
    const title = entry?.title?.$t?.trim();
    const published = entry?.published?.$t || new Date().toISOString();
    const updatedStamp = entry?.updated?.$t || published;
    const rawHtml = entry?.content?.$t || entry?.summary?.$t || '';

    if (!entryId || !title) continue;

    // Skip if we already processed this exact entry version (unchanged updated timestamp)
    if (processedEntries[entryId] === updatedStamp) continue;

    const matchedPost = findMatchingPost(title, null, catalog);
    await sleep(1000);
    const { html: fullHtml, isFull } = await fetchFullPostHtml(entry, rawHtml);
    if (!isFull) {
      console.log(`  Deferred "${title}" because full page HTML could not be fetched (will retry next run).`);
      continue;
    }
    const labeledLinks = extractLabeledLinks(fullHtml);
    const factDigest = stripHtml(extractPostBody(fullHtml));
    const emailMatch = factDigest.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
    if (emailMatch && !labeledLinks.some((l) => /apply|application/i.test(l.label))) {
      labeledLinks.push({ label: 'Application Email', url: `mailto:${emailMatch[0]}` });
    }

    console.log(
      matchedPost
        ? `Checking for updates on existing post (${matchedPost.collection}/${matchedPost.slug}): ${title}`
        : `Evaluating new topic: ${title}`
    );

    const generated = await generateWithGemini({
      title,
      published,
      labeledLinks,
      factDigest,
      existingTitlesList,
      matchedPost,
    });

    processedEntries[entryId] = updatedStamp;

    if (!generated || generated.action === 'skip' || generated.skip) {
      console.log(`  Skipped (${generated?.reason || 'no new updates'})`);
      continue;
    }

    if (generated.action === 'update' && matchedPost) {
      const col = matchedPost.collection;
      const markdown =
        col === 'jobs'
          ? buildJobMarkdown(generated, matchedPost, labeledLinks)
          : buildPortalNoticeMarkdown(col, generated, matchedPost, labeledLinks);

      await fs.writeFile(matchedPost.filePath, markdown, 'utf8');
      changedCount += 1;
      console.log(`  Updated existing post: src/content/${col}/${matchedPost.slug}.md (${generated.reason || 'new data'})`);
      continue;
    }

    // Create new post
    const collection = COLLECTIONS.includes(generated.collection) ? generated.collection : 'jobs';
    const slug = slugify(generated.slug || generated.title || title);
    const key = `${collection}/${slug}`;

    if (!slug || slugSet.has(key)) {
      console.log(`  Skipped duplicate slug: ${key}`);
      continue;
    }

    const postDup = findMatchingPost(generated.title || title, collection, catalog);
    if (postDup) {
      console.log(`  Skipped duplicate of existing post: ${postDup.collection}/${postDup.slug}`);
      continue;
    }

    const markdown =
      collection === 'jobs'
        ? buildJobMarkdown(generated, null, labeledLinks)
        : buildPortalNoticeMarkdown(collection, generated, null, labeledLinks);

    const outPath = path.join(CONTENT_ROOT, collection, `${slug}.md`);
    await fs.writeFile(outPath, markdown, 'utf8');

    slugSet.add(key);
    catalog.push({
      collection,
      slug,
      filePath: outPath,
      title: generated.title || title,
      organization: generated.organization || '',
      normTitle: normalizeText(generated.title || title),
      tokens: distinctiveTokens(`${generated.title || title} ${generated.organization || ''}`),
    });

    changedCount += 1;
    console.log(`  Created draft article: src/content/${collection}/${slug}.md`);
  }

  // Keep most recent 250 tracked entry timestamps
  const recentKeys = Object.keys(processedEntries).slice(-250);
  const trimmedEntries = {};
  for (const k of recentKeys) trimmedEntries[k] = processedEntries[k];

  state.processedEntries = trimmedEntries;
  delete state.processedIds;
  state.lastRunAt = new Date().toISOString();
  await fs.writeFile(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');

  console.log(`Done. Created or updated ${changedCount} post(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
