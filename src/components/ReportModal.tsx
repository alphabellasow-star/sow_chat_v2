import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { ReportTargetType, UserPublic } from '../types/sowchat';
import { createReport } from '../services/firestoreService';

interface ReportModalProps {
  t: Translations;
  reporter: UserPublic;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmitted: () => void;
}

const REASONS = [
  'Spam ou publicité abusive',
  'Harcèlement ou intimidation',
  'Contenu inapproprié ou dangereux',
  'Usurpation d’identité',
  'Fraude ou arnaque',
  'Autre motif',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  t,
  reporter,
  targetType,
  targetId,
  targetLabel,
  onClose,
  onSubmitted,
}) => {
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createReport({
        reporter,
        targetType,
        targetId,
        targetLabel,
        reason,
        details: details.trim(),
      });
      onSubmitted();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.report}
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-sow-in"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            {t.report} · {targetLabel}
          </h2>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.reportReason}
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-details" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.reportDetails} ({t.optional})
            </label>
            <textarea
              id="report-details"
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm resize-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-sm font-semibold disabled:opacity-60"
            >
              {busy ? t.loading : t.submitReport}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
