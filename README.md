# Axom Career Hub

An independent, static-first career, recruitment, admit card, result, scholarship, and education portal for **Assam and Northeast India**, built with **Astro**, **TypeScript**, **Tailwind CSS v4**, **Lucide Icons**, and **Pagefind**.

> **Important:** All initial sample articles in `src/content/` are clearly marked with `isDemo: true` and `[DEMO]` labels. Replace or remove demo entries before publishing live notifications.

---

## Tech Stack

- **Framework:** Astro (Static Site Generation)
- **Styling:** Tailwind CSS v4 (Light & Dark mode with system detection & persistence)
- **Language:** TypeScript (strict mode)
- **Content:** Astro Content Collections with Zod schema validation (`src/content.config.ts`)
- **Search:** Pagefind static full-text search + instant client-side suggestions
- **Icons:** `@lucide/astro`
- **Hosting:** Cloudflare Pages + GitHub

---

## Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run TypeScript & Astro checks
npm run check

# Build production static site + Pagefind search index
npm run build

# Preview production build locally
npm run preview
```

---

## Publishing a New Recruitment Notification (Git-based CMS)

1. Create a new `.md` file inside `src/content/jobs/` (e.g., `apsc-cce-2027.md`).
2. Copy the template below and fill in verified details from the official notification PDF.
3. Set `isDemo: false` and `verified: true` once verified against the official `.gov.in` / `.nic.in` source.
4. Commit and push to `main`. Cloudflare Pages will automatically rebuild and re-index Pagefind.

### Article Markdown Template (`src/content/jobs/`)

```markdown
---
title: "Organization Name Recruitment 2027 – 100 Posts"
organization: "Official Board / Department Name"
category: "assam-government-jobs" # assam-government-jobs | central-government-jobs | private-jobs | northeast-jobs
location: "Guwahati / All Assam"
districts:
  - "kamrup-metropolitan"
vacancies: 100
qualification:
  - "Graduate"
salary: "₹14,000 – ₹70,000 + Grade Pay"
publishedAt: "2027-01-10"
updatedAt: "2027-01-10"
applicationStart: "2027-01-12"
applicationEnd: "2027-02-05"
status: "open" # open | closed | result-declared | admit-card-available | upcoming
officialWebsite: "https://official-board.gov.in"
officialNotification: "https://official-board.gov.in/notification.pdf"
applyUrl: "https://official-board.gov.in/apply"
ageLimit: "18 to 40 years as on 01-01-2027"
ageRelaxation: "SC/ST: 5 years, OBC/MOBC: 3 years"
applicationFee: "General: ₹300 | SC/ST/PwBD: Exempted"
selectionProcess:
  - "Written Examination"
  - "Document Verification"
featured: false
verified: true
isDemo: false
draft: false
tags:
  - "Assam Govt"
  - "Graduate"
description: "Concise SEO summary of the recruitment notification, vacancy count, and last date."
---

## Recruitment Overview

Write a concise, original summary of the notification here.

## How to Apply

1. Visit the official application portal.
2. Register and complete the application form.
3. Upload required documents and submit before the closing date.
```

---

## SEO Configuration Guide

1. **Production Domain:** Update `site` in `astro.config.mjs` and `url` in `src/data/site.ts` to your custom domain.
2. **Google Search Console:** Replace `googleSiteVerification` in `src/data/site.ts` with your GSC verification token.
3. **Robots & Sitemap:** Update the sitemap URL in `public/robots.txt`. Sitemap is generated automatically at `/sitemap-index.xml`.
4. **Demo Indexing Protection:** Demo pages (`isDemo: true`) automatically output `<meta name="robots" content="noindex, nofollow">` so search engines do not index placeholder content.

---

## Cloudflare Pages Deployment

1. Push this repository to GitHub.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select your repository.
3. Configure build settings:
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Deploy. `public/_headers` is automatically applied by Cloudflare Pages for security headers and asset caching.

---

## License

This project's source code is licensed under the [MIT License](LICENSE). Official government notifications and linked PDFs remain the property of their respective issuing authorities.
