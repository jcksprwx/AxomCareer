export interface NavItem {
  label: string;
  href: string;
}

export const PRIMARY_NAV: NavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'Latest Jobs', href: '/jobs/' },
  { label: 'Assam Jobs', href: '/assam-government-jobs/' },
  { label: 'Central Jobs', href: '/central-government-jobs/' },
  { label: 'Admit Cards', href: '/admit-cards/' },
  { label: 'Results', href: '/results/' },
  { label: 'Answer Keys', href: '/answer-keys/' },
  { label: 'Admissions', href: '/admissions/' },
  { label: 'Scholarships', href: '/scholarships/' },
];

export const MORE_NAV: NavItem[] = [
  { label: 'Candidate Tools', href: '/tools/' },
  { label: 'Private Jobs', href: '/private-jobs/' },
  { label: 'Northeast Jobs', href: '/northeast-jobs/' },
  { label: 'Exam Syllabus', href: '/syllabus/' },
  { label: 'Study Materials', href: '/study-materials/' },
  { label: 'Career Guidance', href: '/career-guidance/' },
  { label: 'District-wise Jobs', href: '/districts/' },
];

export const FOOTER_CATEGORIES: NavItem[] = [
  { label: 'Assam Government Jobs', href: '/assam-government-jobs/' },
  { label: 'Central Government Jobs', href: '/central-government-jobs/' },
  { label: 'Private Sector Jobs', href: '/private-jobs/' },
  { label: 'Northeast India Jobs', href: '/northeast-jobs/' },
  { label: 'Admit Cards', href: '/admit-cards/' },
  { label: 'Examination Results', href: '/results/' },
  { label: 'Answer Keys', href: '/answer-keys/' },
  { label: 'Exam Syllabus', href: '/syllabus/' },
];

export const FOOTER_RESOURCES: NavItem[] = [
  { label: 'Candidate Tools', href: '/tools/' },
  { label: 'Admission Updates', href: '/admissions/' },
  { label: 'Scholarships', href: '/scholarships/' },
  { label: 'Study Materials', href: '/study-materials/' },
  { label: 'Career Guidance', href: '/career-guidance/' },
  { label: 'District-wise Jobs', href: '/districts/' },
  { label: 'Search Portal', href: '/search/' },
];

export const FOOTER_LEGAL: NavItem[] = [
  { label: 'About Us', href: '/about/' },
  { label: 'Contact Us', href: '/contact/' },
  { label: 'Privacy Policy', href: '/privacy-policy/' },
  { label: 'Disclaimer', href: '/disclaimer/' },
  { label: 'Terms & Conditions', href: '/terms/' },
];
