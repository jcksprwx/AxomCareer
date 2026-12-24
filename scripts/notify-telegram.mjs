import fs from 'node:fs/promises';
import path from 'node:path';

const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '')
  .trim()
  .replace(/^https?:\/\/api\.telegram\.org\/bot/i, '')
  .replace(/^bot(?=\d+:)/i, '');
const CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();
const QUEUE_PATH = (process.env.TELEGRAM_QUEUE_PATH || '/tmp/telegram-queue.json').trim();
const PUSH_LATEST_POST = process.env.PUSH_LATEST_POST === 'true';

const COLLECTIONS = [
  'jobs',
  'admit-cards',
  'results',
  'answer-keys',
  'admissions',
  'scholarships',
  'syllabus',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatCollectionLabel(collection) {
  const map = {
    jobs: 'Recruitment',
    'admit-cards': 'Admit Card',
    results: 'Result',
    'answer-keys': 'Answer Key',
    admissions: 'Admission',
    scholarships: 'Scholarship',
    syllabus: 'Syllabus & Guide',
  };
  return map[collection] || 'Update';
}

function formatMessage(item) {
  const badge = item.action === 'update' ? '🔄 <b>Updated</b>' : '🆕 <b>New</b>';
  const typeLabel = escapeHtml(formatCollectionLabel(item.collection));
  const title = escapeHtml(item.title);
  const lines = [`${badge} · <i>${typeLabel}</i>`, '', `<b>${title}</b>`];

  if (item.organization) {
    lines.push(`🏢 <b>Organization:</b> ${escapeHtml(item.organization)}`);
  }
  if (item.vacancies && item.vacancies !== 'See Notice') {
    lines.push(`👥 <b>Vacancies:</b> ${escapeHtml(item.vacancies)}`);
  }
  if (item.lastDate) {
    lines.push(`📅 <b>Last Date:</b> ${escapeHtml(item.lastDate)}`);
  } else if (item.examDate && item.examDate !== 'N/A') {
    lines.push(`📝 <b>Exam Date:</b> ${escapeHtml(item.examDate)}`);
  }

  lines.push('');
  lines.push(`🔗 <a href="${escapeHtml(item.url)}">View Full Details &amp; Official Links</a>`);
  lines.push('');
  lines.push('📌 <b>JobArchive.in</b> — Assam &amp; NE Career Portal');

  return lines.join('\n');
}

async function sendTelegramMessage(item) {
  const endpoint = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
  const buttons = [[{ text: 'View Full Details →', url: item.url }]];
  if (item.applyUrl && /^https?:\/\//i.test(item.applyUrl)) {
    buttons[0].push({ text: 'Apply / Official Link ↗', url: item.applyUrl });
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: CHAT_ID,
      text: formatMessage(item),
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      reply_markup: { inline_keyboard: buttons },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Telegram API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
}

function extractField(raw, field) {
  const m = raw.match(new RegExp(`^${field}:\\s*["']?(.+?)["']?\\s*$`, 'm'));
  return m ? m[1].replace(/^["']|["']$/g, '').trim() : '';
}

async function getLatestPostItem() {
  const contentRoot = path.resolve('src/content');
  let latest = null;

  for (const col of COLLECTIONS) {
    const dir = path.join(contentRoot, col);
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      continue;
    }

    for (const file of files) {
      if (!file.endsWith('.md') && !file.endsWith('.mdx')) continue;
      const raw = await fs.readFile(path.join(dir, file), 'utf8');
      if (extractField(raw, 'draft') === 'true') continue;
      const slug = file.replace(/\.(md|mdx)$/i, '');
      const updatedAt = extractField(raw, 'updatedAt') || extractField(raw, 'publishedAt') || '1970-01-01';
      const ts = Date.parse(updatedAt) || 0;

      if (!latest || ts > latest.ts) {
        latest = {
          ts,
          action: 'create',
          collection: col,
          slug,
          title: extractField(raw, 'title') || slug,
          organization: extractField(raw, 'organization'),
          vacancies: extractField(raw, 'vacancies'),
          lastDate: extractField(raw, 'applicationEnd') || extractField(raw, 'lastDate'),
          examDate: extractField(raw, 'examDate'),
          applyUrl: extractField(raw, 'applyUrl') || extractField(raw, 'actionUrl'),
          url: `https://jobarchive.in/${col}/${slug}/`,
        };
      }
    }
  }

  return latest ? [latest] : [];
}

async function main() {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not configured; skipping Telegram notification.');
    return;
  }

  let items = [];
  if (PUSH_LATEST_POST) {
    items = await getLatestPostItem();
  } else {
    try {
      const raw = await fs.readFile(QUEUE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      console.log('No Telegram queue file found; nothing to post.');
      return;
    }
  }

  if (!items.length) {
    console.log('No new or updated posts to send to Telegram.');
    return;
  }

  let sent = 0;
  for (const item of items) {
    try {
      await sendTelegramMessage(item);
      sent += 1;
      console.log(`Posted to Telegram: ${item.title}`);
      await sleep(1100);
    } catch (err) {
      console.warn(`Warning: Failed to post "${item.title}" to Telegram: ${err?.message || err}`);
    }
  }

  console.log(`Telegram notification complete: ${sent}/${items.length} posted.`);
}

main().catch((err) => {
  console.warn('Telegram notification error:', err?.message || err);
});
