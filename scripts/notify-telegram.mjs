import fs from 'node:fs/promises';

const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();
const QUEUE_PATH = (process.env.TELEGRAM_QUEUE_PATH || '/tmp/telegram-queue.json').trim();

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

async function main() {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not configured; skipping Telegram notification.');
    return;
  }

  let items = [];
  try {
    const raw = await fs.readFile(QUEUE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    console.log('No Telegram queue file found; nothing to post.');
    return;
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
