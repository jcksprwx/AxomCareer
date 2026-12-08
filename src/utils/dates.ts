export type ComputedStatus =
  | 'open'
  | 'closing-soon'
  | 'closed'
  | 'result-declared'
  | 'admit-card-available'
  | 'upcoming';

export interface StatusBadgeInfo {
  key: ComputedStatus;
  label: string;
  classes: string;
}

export function formatDate(dateInput: Date | string | undefined): string {
  if (!dateInput) return 'To be notified';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return 'To be notified';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function computeRecruitmentStatus(params: {
  manualStatus?: string;
  applicationStart?: Date | string;
  applicationEnd?: Date | string;
  referenceDate?: Date;
}): StatusBadgeInfo {
  const { manualStatus, applicationStart, applicationEnd, referenceDate = new Date() } = params;

  if (manualStatus === 'result-declared') {
    return {
      key: 'result-declared',
      label: 'Result Declared',
      classes: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
    };
  }

  if (manualStatus === 'admit-card-available') {
    return {
      key: 'admit-card-available',
      label: 'Admit Card Available',
      classes: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    };
  }

  if (manualStatus === 'closed') {
    return {
      key: 'closed',
      label: 'Application Closed',
      classes: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    };
  }

  const now = new Date(referenceDate);
  now.setHours(0, 0, 0, 0);

  if (applicationStart) {
    const start = new Date(applicationStart);
    start.setHours(0, 0, 0, 0);
    if (!Number.isNaN(start.getTime()) && now < start) {
      return {
        key: 'upcoming',
        label: 'Upcoming',
        classes: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
      };
    }
  }

  if (applicationEnd) {
    const end = new Date(applicationEnd);
    end.setHours(23, 59, 59, 999);
    if (!Number.isNaN(end.getTime())) {
      if (now > end) {
        return {
          key: 'closed',
          label: 'Application Closed',
          classes: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        };
      }
      const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 5) {
        return {
          key: 'closing-soon',
          label: 'Closing Soon',
          classes: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
        };
      }
    }
  }

  return {
    key: 'open',
    label: 'Application Open',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  };
}

export function daysRemaining(applicationEnd?: Date | string, referenceDate: Date = new Date()): number | null {
  if (!applicationEnd) return null;
  const end = new Date(applicationEnd);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date(referenceDate);
  now.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}
