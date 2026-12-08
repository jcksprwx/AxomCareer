export interface CategoryMeta {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  href: string;
}

export const JOB_CATEGORIES: CategoryMeta[] = [
  {
    slug: 'assam-government-jobs',
    name: 'Assam Government Jobs',
    shortName: 'Assam Govt',
    description: 'State-level recruitment notifications from APSC, SLRC (ADRE), SLPRB Assam Police, DHS, Education, and state departments.',
    href: '/assam-government-jobs/',
  },
  {
    slug: 'central-government-jobs',
    name: 'Central Government Jobs',
    shortName: 'Central Govt',
    description: 'All-India and regional vacancies from SSC, UPSC, RRB Railways, IBPS, Defence, and Central PSUs.',
    href: '/central-government-jobs/',
  },
  {
    slug: 'private-jobs',
    name: 'Private Sector Jobs',
    shortName: 'Private Jobs',
    description: 'Verified corporate, banking, IT, healthcare, and industrial job openings across Guwahati, Assam, and Northeast India.',
    href: '/private-jobs/',
  },
  {
    slug: 'northeast-jobs',
    name: 'Northeast India Jobs',
    shortName: 'NE Jobs',
    description: 'Government and institutional recruitment across Arunachal Pradesh, Meghalaya, Manipur, Mizoram, Nagaland, Sikkim, and Tripura.',
    href: '/northeast-jobs/',
  },
];

export const QUALIFICATIONS = [
  { label: 'Class 8 Pass', slug: 'class-8-pass' },
  { label: 'Class 10 Pass', slug: 'class-10-pass' },
  { label: 'Class 12 Pass', slug: 'class-12-pass' },
  { label: 'ITI', slug: 'iti' },
  { label: 'Diploma', slug: 'diploma' },
  { label: 'Graduate', slug: 'graduate' },
  { label: 'Post Graduate', slug: 'post-graduate' },
  { label: 'Engineering', slug: 'engineering' },
  { label: 'Other Qualifications', slug: 'other-qualifications' },
] as const;

export const COMPETITIVE_EXAMS = [
  { name: 'APSC CCE', fullName: 'Assam Public Service Commission Combined Competitive Exam', href: '/syllabus/' },
  { name: 'ADRE Grade III & IV', fullName: 'Assam Direct Recruitment Examination', href: '/syllabus/' },
  { name: 'Assam Police SI & Constable', fullName: 'State Level Police Recruitment Board Assam', href: '/assam-government-jobs/' },
  { name: 'Assam TET', fullName: 'Teacher Eligibility Test (LP & UP / GT & PGT)', href: '/syllabus/' },
  { name: 'SSC CGL & CHSL', fullName: 'Staff Selection Commission Combined Exams', href: '/central-government-jobs/' },
  { name: 'RRB NTPC & Group D', fullName: 'Railway Recruitment Board Examinations', href: '/central-government-jobs/' },
  { name: 'IBPS PO & Clerk', fullName: 'Institute of Banking Personnel Selection', href: '/central-government-jobs/' },
  { name: 'UPSC Civil Services', fullName: 'Union Public Service Commission IAS / IPS / IFS', href: '/central-government-jobs/' },
];
