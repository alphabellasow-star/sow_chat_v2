import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  HelpCircle,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type {
  AnnouncementDoc,
  PlatformSettings,
  ReportDoc,
  SecurityAlertDoc,
  SupportedLang,
  SupportTicketDoc,
  UserPublic,
} from '../types/sowchat';
import {
  adminUpdateUserModeration,
  createAnnouncement,
  deleteAnnouncement,
  getAdminStats,
  getAllSupportTickets,
  getPlatformSettings,
  getReportsForAdmin,
  getSecurityAlerts,
  replySupportTicket,
  savePlatformSettings,
  searchUsersDirectory,
  subscribeAnnouncements,
  subscribeSecurityAlerts,
  updateAnnouncement,
  updateReportStatus,
  updateSecurityAlertStatus,
} from '../services/firestoreService';
import { formatMessageTime } from '../utils/validation';
import { Avatar } from './Avatar';

interface AdminDashboardProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
}

type AdminTab = 'users' | 'support' | 'security' | 'reports' | 'announcements' | 'platform';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ t, lang, currentUser }) => {
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [tickets, setTickets] = useState<SupportTicketDoc[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlertDoc[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementDoc[]>([]);
  const [totalGroups, setTotalGroups] = useState(0);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const [settings, setSettings] = useState<Omit<PlatformSettings, 'id' | 'updatedAt'>>({
    appName: 'SowChat',
    slogan: '',
    allowRegistrations: true,
    maintenanceMode: false,
    supportEmail: 'abouzhoubayrsow@gmail.com',
  });

  // New announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'important'>('normal');
  const [feedback, setFeedback] = useState('');
  const [loadingData, setLoadingData] = useState(true);

  const loadAll = async () => {
    setLoadingData(true);
    try {
    const [uList, rList, tList, aList, stats, ps] = await Promise.all([
      searchUsersDirectory('', true).catch(() => []),
      getReportsForAdmin().catch(() => []),
      getAllSupportTickets().catch(() => []),
      getSecurityAlerts().catch(() => []),
      getAdminStats(),
      getPlatformSettings(),
    ]);
    setUsers(uList);
    setReports(rList);
    setTickets(tList);
    setAlerts(aList);
    setTotalGroups(stats.totalGroups);
    if (ps) {
      setSettings({
        appName: ps.appName,
        slogan: ps.slogan,
        allowRegistrations: ps.allowRegistrations,
        maintenanceMode: ps.maintenanceMode,
        supportEmail: ps.supportEmail || '',
      });
    }
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    void loadAll();
    const unsubAnn = subscribeAnnouncements(true, setAnnouncements);
    const unsubSec = subscribeSecurityAlerts(setAlerts);
    return () => {
      unsubAnn();
      unsubSec();
    };
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 2500);
  };

  const filteredUsers = users.filter((u) => {
    const needle = userSearch.trim().toLowerCase();
    if (!needle) return true;
    return (
      u.fullName.toLowerCase().includes(needle) ||
      (u.country || '').toLowerCase().includes(needle)
    );
  });

  const activeUsersCount = users.filter((u) => !u.isSuspended).length;
  const openTicketsCount = tickets.filter((tk) => tk.status === 'open').length;
  const newAlertsCount = alerts.filter((a) => a.status === 'new').length;
  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await createAnnouncement({
      author: currentUser,
      title: annTitle,
      body: annBody,
      priority: annPriority,
      published: true,
    });
    setAnnTitle('');
    setAnnBody('');
    setAnnPriority('normal');
    flash('Annonce publiée.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePlatformSettings(settings);
    flash('Paramètres enregistrés.');
  };

  return (
    <div className="h-full overflow-y-auto sow-app-bg p-4 sm:p-6 pb-24 lg:pb-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-blue-800 dark:text-violet-400" />
              {t.adminDashboard}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Gestion de la plateforme, support et sécurité
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loadingData}
              className="px-3 py-2 rounded-xl bg-white/85 dark:bg-slate-900/85 border border-indigo-200 dark:border-indigo-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-white disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            {feedback && (
              <span className="text-xs font-medium text-blue-900 dark:text-blue-200 inline-flex items-center gap-1.5 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 rounded-full border border-indigo-200 dark:border-indigo-700">
                <Check className="w-4 h-4" /> {feedback}
              </span>
            )}
          </div>
        </div>

        {/* KPI row (visible strictly to admin) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: t.totalUsers, val: users.length, tone: 'text-slate-950 dark:text-white' },
            { label: t.activeUsers, val: activeUsersCount, tone: 'text-blue-800 dark:text-blue-300' },
            { label: t.totalGroups, val: totalGroups, tone: 'text-violet-800 dark:text-violet-300' },
            { label: t.supportTab, val: openTicketsCount, tone: openTicketsCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-950 dark:text-white' },
            { label: t.securityTab, val: newAlertsCount, tone: newAlertsCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400' },
            { label: t.totalReports, val: pendingReportsCount, tone: 'text-slate-950 dark:text-white' },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-sm border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{kpi.label}</p>
              <p className={`font-mono tabular-nums font-bold text-2xl mt-1 ${kpi.tone}`}>
                {kpi.val}
              </p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-indigo-200/70 dark:border-indigo-800/60 w-fit max-w-full overflow-x-auto">
          {([
            { id: 'users', label: t.usersTab, badge: 0 },
            { id: 'support', label: t.supportTab, badge: openTicketsCount },
            { id: 'security', label: t.securityTab, badge: newAlertsCount },
            { id: 'reports', label: t.reportsTab, badge: pendingReportsCount },
            { id: 'announcements', label: t.announcementsTab, badge: 0 },
            { id: 'platform', label: t.platformTab, badge: 0 },
          ] as { id: AdminTab; label: string; badge: number }[]).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                tab === item.id
                  ? 'bg-gradient-to-r from-blue-800 to-violet-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
              {item.badge > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                  item.id === 'security' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white'
                }`}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Users Tab */}
        {tab === 'users' && (
          <div className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl overflow-hidden shadow-sm">
            <div className="p-4 border-b border-indigo-100 dark:border-slate-800 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-7 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Rechercher un compte par nom ou pays..."
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-indigo-100 dark:border-slate-800">
                    <th className="py-3 px-4 font-medium">Utilisateur</th>
                    <th className="py-3 px-4 font-medium">{t.country}</th>
                    <th className="py-3 px-4 font-medium">Statut</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100/70 dark:divide-slate-800">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={u.fullName} src={u.photoUrl} size="xs" />
                          <p className="font-semibold text-xs text-slate-900 dark:text-white">{u.fullName}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">{u.country || '—'}</td>
                      <td className="py-3 px-4 text-xs">
                        {u.isSuspended ? (
                          <span className="text-red-700 dark:text-red-400 font-medium">{t.suspended}</span>
                        ) : u.deletionRequested ? (
                          <span className="text-amber-700 dark:text-amber-400 font-medium">Suppression demandée</span>
                        ) : (
                          <span className="text-blue-800 dark:text-violet-300 font-medium">{t.active}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.uid !== currentUser.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpdateUserModeration(u.uid, { isSuspended: !u.isSuspended });
                              await loadAll();
                              flash(u.isSuspended ? 'Compte réactivé.' : 'Compte suspendu.');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-slate-700 text-xs font-medium"
                          >
                            {u.isSuspended ? t.reactivate : t.suspend}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Direct Help / Support Tickets Tab */}
        {tab === 'support' && (
          <div className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl divide-y divide-indigo-100 dark:divide-slate-800 shadow-sm">
            {tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <HelpCircle className="w-6 h-6 text-indigo-400" />
                <span>Aucun message d’aide reçu pour le moment.</span>
              </div>
            ) : (
              tickets.map((tk) => (
                <div key={tk.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{tk.subject}</p>
                      <p className="text-xs text-slate-500">
                        {tk.userName}{tk.userCountry ? ` · ${tk.userCountry}` : ''} · {formatMessageTime(tk.createdAt, lang)}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200">
                      {tk.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{tk.message}</p>
                  {tk.adminReply && (
                    <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-slate-800 text-xs">
                      <p className="font-semibold text-blue-800 dark:text-violet-300 mb-0.5">Votre réponse :</p>
                      <p className="whitespace-pre-wrap">{tk.adminReply}</p>
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={replyDrafts[tk.id] ?? ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [tk.id]: e.target.value }))}
                      placeholder="Écrire une réponse à l’utilisateur..."
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const msg = (replyDrafts[tk.id] || '').trim();
                        if (!msg) return;
                        await replySupportTicket(tk.id, msg, 'answered');
                        setReplyDrafts((prev) => ({ ...prev, [tk.id]: '' }));
                        await loadAll();
                        flash('Réponse envoyée.');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" /> {t.replyTicket}
                    </button>
                    {tk.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await replySupportTicket(tk.id, tk.adminReply || 'Problème résolu.', 'resolved');
                          await loadAll();
                          flash('Ticket classé résolu.');
                        }}
                        className="px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-slate-700 text-xs font-medium"
                      >
                        {t.markResolved}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Security & Virus Threat Alerts Tab (Admin ONLY) */}
        {tab === 'security' && (
          <div className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl divide-y divide-indigo-100 dark:divide-slate-800 shadow-sm">
            {alerts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <ShieldAlert className="w-6 h-6 text-emerald-500" />
                <span>{t.noSecurityAlerts}</span>
              </div>
            ) : (
              alerts.map((al) => (
                <div key={al.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${
                      al.severity === 'high' ? 'text-rose-600' : 'text-amber-500'
                    }`} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {al.type === 'blocked_file'
                          ? 'Fichier dangereux / virus bloqué'
                          : al.type === 'auth_bruteforce'
                            ? 'Tentatives de connexion suspectes'
                            : 'Activité suspecte'}
                        <span className="ms-2 text-[11px] font-mono text-rose-700 dark:text-rose-300 uppercase">
                          {al.severity}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{al.detail}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Auteur : {al.actorName} · {formatMessageTime(al.createdAt, lang)} · Statut : {al.status}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {al.status === 'new' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSecurityAlertStatus(al.id, 'reviewed');
                          await loadAll();
                          flash('Alerte marquée vue.');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-slate-700 text-xs font-medium"
                      >
                        {t.markReviewed}
                      </button>
                    )}
                    {al.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSecurityAlertStatus(al.id, 'resolved');
                          await loadAll();
                          flash('Alerte sécurisée.');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold"
                      >
                        {t.markResolved}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Reports Tab */}
        {tab === 'reports' && (
          <div className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl divide-y divide-indigo-100 dark:divide-slate-800 shadow-sm">
            {reports.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">{t.noReports}</p>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {r.reason} · <span className="text-slate-500 font-normal">{r.targetLabel || r.targetType}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Par {r.reporterName} · {formatMessageTime(r.createdAt, lang)} · {r.status}
                    </p>
                    {r.details && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{r.details}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateReportStatus(r.id, 'resolved', 'Résolu');
                        await loadAll();
                        flash('Dossier résolu.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold"
                    >
                      {t.resolve}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateReportStatus(r.id, 'dismissed');
                        await loadAll();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-slate-700 text-xs"
                    >
                      {t.dismiss}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Announcements Tab */}
        {tab === 'announcements' && (
          <div className="space-y-4">
            <form onSubmit={handlePublishAnnouncement} className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl p-5 space-y-3 shadow-sm">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-violet-700" /> {t.newAnnouncement}
              </h2>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Titre de l’annonce"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm"
              />
              <textarea
                rows={3}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Message visible par tous les utilisateurs de SowChat..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm resize-none"
              />
              <div className="flex items-center justify-between gap-3">
                <select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'important')} className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-xs">
                  <option value="normal">{t.normal}</option>
                  <option value="important">{t.important}</option>
                </select>
                <button type="submit" className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> {t.publish}
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {announcements.map((a) => (
                <div key={a.id} className="bg-white/88 dark:bg-[#0f1730]/88 border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl p-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm">{a.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{a.body}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void updateAnnouncement(a.id, { published: !a.published })}
                      className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-slate-700 text-[11px]"
                    >
                      {a.published ? 'Masquer' : t.publish}
                    </button>
                    <button
                      type="button"
                      aria-label={t.delete}
                      onClick={() => void deleteAnnouncement(a.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Platform Tab */}
        {tab === 'platform' && (
          <form onSubmit={handleSaveSettings} className="bg-white/88 dark:bg-[#0f1730]/88 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nom</label>
                <input type="text" value={settings.appName} onChange={(e) => setSettings({ ...settings, appName: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.supportEmail}</label>
                <input type="email" value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Slogan</label>
              <input type="text" value={settings.slogan} onChange={(e) => setSettings({ ...settings, slogan: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm" />
            </div>
            <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
              <span>{t.allowRegistrations}</span>
              <input type="checkbox" checked={settings.allowRegistrations} onChange={(e) => setSettings({ ...settings, allowRegistrations: e.target.checked })} className="w-4 h-4 accent-blue-800" />
            </label>
            <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
              <span>{t.maintenanceMode}</span>
              <input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} className="w-4 h-4 accent-blue-800" />
            </label>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold">
              {t.save}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
