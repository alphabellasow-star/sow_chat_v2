import React, { useEffect, useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Bell,
  Camera,
  Check,
  ChevronRight,
  FileText,
  Flag,
  HelpCircle,
  ImagePlus,
  Info,
  KeyRound,
  LogOut,
  Moon,
  Palette,
  Send,
  Shield,
  Sun,
  Trash2,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { LANGUAGE_LABELS, type Translations } from '../i18n/translations';
import type {
  ReportDoc,
  StatusVisibility,
  SupportedLang,
  SupportTicketDoc,
  ThemeMode,
  UserPrivate,
  UserPublic,
} from '../types/sowchat';
import {
  createSupportTicket,
  getMyReports,
  getMySupportTickets,
  updateUserPrivateSettings,
  updateUserPublicProfile,
} from '../services/firestoreService';
import {
  COUNTRIES,
  detectCountryFromPhone,
  findCountryByCode,
  findCountryByName,
  stripDialCode,
} from '../utils/countries';
import { compressImageToDataUrl } from '../utils/media';
import { formatMessageTime, normalizePhone } from '../utils/validation';
import {
  applyWallpaperToDocument,
  loadWallpaperPreference,
  saveWallpaperPreference,
  WALLPAPERS,
  type WallpaperId,
} from '../utils/wallpapers';
import {
  aggregateDataUsage,
  detectNetworkProfile,
  formatDataBytes,
  loadDataUsageStore,
  loadTurboSettings,
  resetDataUsage,
  saveTurboSettings,
  type DataUsagePeriod,
  type SowChatTurboSettings,
  type VideoQualityMode,
} from '../utils/turboAndData';
import { requestNotificationPermissionSafely, showAppNotification } from '../utils/notificationsHelper';
import { previewRingtoneOnce } from '../utils/ringtone';
import { Avatar } from './Avatar';
import { SowChatLogo } from './SowChatLogo';

type SettingsSection =
  | 'profile'
  | 'data'
  | 'privacy'
  | 'notifications'
  | 'wallpaper'
  | 'blocked'
  | 'reports'
  | 'help'
  | 'terms'
  | 'about';

interface SettingsViewProps {
  t: Translations;
  lang: SupportedLang;
  theme: ThemeMode;
  currentUser: UserPublic;
  privateInfo: UserPrivate | null;
  usersById: Record<string, UserPublic>;
  isAdmin: boolean;
  adminBadgeCount: number;
  initialSection?: SettingsSection;
  onChangeLang: (lang: SupportedLang) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onProfileUpdated: () => void;
  onUnblock: (uid: string) => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  t,
  lang,
  theme,
  currentUser,
  privateInfo,
  usersById,
  isAdmin,
  adminBadgeCount,
  initialSection = 'profile',
  onChangeLang,
  onChangeTheme,
  onProfileUpdated,
  onUnblock,
  onOpenAdmin,
  onLogout,
}) => {
  const nameParts = currentUser.fullName.trim().split(/\s+/);
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [firstName, setFirstName] = useState(currentUser.firstName || nameParts[0] || '');
  const [lastName, setLastName] = useState(currentUser.lastName || nameParts.slice(1).join(' ') || '');
  const [birthDate, setBirthDate] = useState(privateInfo?.birthDate || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const initialPhone = privateInfo?.phone || currentUser.publicPhone || '';
  const initialCountry =
    findCountryByCode(currentUser.countryCode) ||
    findCountryByName(currentUser.country) ||
    detectCountryFromPhone(initialPhone) ||
    COUNTRIES[0];
  const [country, setCountry] = useState(initialCountry.name);
  const [phoneLocal, setPhoneLocal] = useState(() => stripDialCode(initialPhone, initialCountry.dial));
  const selectedCountry = findCountryByName(country) || initialCountry;
  const fullInternationalPhone = phoneLocal.trim() ? normalizePhone(selectedCountry.dial, phoneLocal) : '';
  const [phoneVisible, setPhoneVisible] = useState(currentUser.phoneVisible);
  const [photoUrl, setPhotoUrl] = useState(currentUser.photoUrl || '');

  const [showReadReceipts, setShowReadReceipts] = useState(privateInfo?.showReadReceipts ?? true);
  const [showOnlineStatus, setShowOnlineStatus] = useState(privateInfo?.showOnlineStatus ?? true);
  const [statusVisibility, setStatusVisibility] = useState<StatusVisibility>(privateInfo?.statusVisibility || 'everyone');
  const [notifMsg, setNotifMsg] = useState(privateInfo?.notificationsMessages ?? true);
  const [notifGrp, setNotifGrp] = useState(privateInfo?.notificationsGroups ?? true);
  const [notifCalls, setNotifCalls] = useState(privateInfo?.notificationsCalls ?? true);
  const [notifAnn, setNotifAnn] = useState(privateInfo?.notificationsAnnouncements ?? true);
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [myReports, setMyReports] = useState<ReportDoc[]>([]);
  const [myTickets, setMyTickets] = useState<SupportTicketDoc[]>([]);
  const [helpSubject, setHelpSubject] = useState('');
  const [helpMessage, setHelpMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [wallpaperId, setWallpaperId] = useState<WallpaperId>(() => loadWallpaperPreference(currentUser.uid).id);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string>(() => loadWallpaperPreference(currentUser.uid).customUrl);

  const [turboSettings, setTurboSettings] = useState<SowChatTurboSettings>(() =>
    loadTurboSettings(currentUser.uid)
  );
  const [usagePeriod, setUsagePeriod] = useState<DataUsagePeriod>('month');
  const [usageTick, setUsageTick] = useState(0);
  const [networkProfile, setNetworkProfile] = useState(() => detectNetworkProfile());

  const updateTurbo = (patch: Partial<SowChatTurboSettings>) => {
    setTurboSettings((prev) => {
      const next = { ...prev, ...patch };
      saveTurboSettings(currentUser.uid, next);
      return next;
    });
    setSavedNotice('Enregistré');
  };

  useEffect(() => {
    const syncNet = () => setNetworkProfile(detectNetworkProfile());
    window.addEventListener('online', syncNet);
    window.addEventListener('offline', syncNet);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener?.('change', syncNet);
    return () => {
      window.removeEventListener('online', syncNet);
      window.removeEventListener('offline', syncNet);
      conn?.removeEventListener?.('change', syncNet);
    };
  }, []);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (section === 'reports') {
      void getMyReports(currentUser.uid).then(setMyReports).catch(() => setMyReports([]));
    }
    if (section === 'help') {
      void getMySupportTickets(currentUser.uid).then(setMyTickets).catch(() => setMyTickets([]));
    }
    if (section === 'data') {
      setUsageTick((v) => v + 1);
    }
  }, [section, currentUser.uid]);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setError('');
    window.setTimeout(() => setSavedNotice(''), 2800);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 320, 0.72);
      setPhotoUrl(url);
    } catch {
      setError('Image invalide.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const combined = `${cleanFirst} ${cleanLast}`.trim();
    if (combined.length < 2) {
      setError('Veuillez saisir votre prénom et votre nom.');
      return;
    }
    try {
      const countryObj = findCountryByName(country) || selectedCountry;
      const savedPhone = phoneLocal.trim() ? normalizePhone(countryObj.dial, phoneLocal).slice(0, 24) : '';
      await updateUserPublicProfile(currentUser.uid, {
        fullName: combined.slice(0, 80),
        firstName: cleanFirst.slice(0, 50),
        lastName: cleanLast.slice(0, 50),
        bio: bio.trim().slice(0, 240),
        country: countryObj.name,
        countryCode: countryObj.code,
        photoUrl,
        phoneVisible,
        publicPhone: phoneVisible ? savedPhone : '',
        language: lang,
        theme,
      });
      await updateUserPrivateSettings(currentUser.uid, {
        phone: savedPhone,
        birthDate: birthDate.trim().slice(0, 20),
      });
      onProfileUpdated();
      flashSaved('Profil mis à jour.');
    } catch {
      setError('Impossible d’enregistrer les modifications.');
    }
  };

  const handleSavePrivacy = async () => {
    const savedPhone = fullInternationalPhone || privateInfo?.phone || '';
    await updateUserPublicProfile(currentUser.uid, {
      phoneVisible,
      publicPhone: phoneVisible ? savedPhone.slice(0, 24) : '',
      presenceHidden: !showOnlineStatus,
      isOnline: showOnlineStatus,
    });
    await updateUserPrivateSettings(currentUser.uid, {
      showReadReceipts,
      showOnlineStatus,
      statusVisibility,
    });
    onProfileUpdated();
    flashSaved('Paramètres de confidentialité enregistrés.');
  };

  const handleSaveNotifications = async () => {
    await updateUserPrivateSettings(currentUser.uid, {
      notificationsMessages: notifMsg,
      notificationsGroups: notifGrp,
      notificationsCalls: notifCalls,
      notificationsAnnouncements: notifAnn,
    });
    flashSaved('Préférences de notifications enregistrées.');
  };

  const handlePasswordReset = async () => {
    if (!auth.currentUser?.email) {
      setError('Aucun e-mail associé à ce compte.');
      return;
    }
    await sendPasswordResetEmail(auth, auth.currentUser.email);
    flashSaved('E-mail de réinitialisation envoyé.');
  };

  const handleRequestDeletion = async () => {
    await updateUserPublicProfile(currentUser.uid, { deletionRequested: true });
    setConfirmDelete(false);
    onProfileUpdated();
    flashSaved('Demande de suppression transmise à l’administrateur.');
  };

  const handleSendHelp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!helpSubject.trim() || !helpMessage.trim()) return;
    setSendingTicket(true);
    setError('');
    try {
      await createSupportTicket({
        user: currentUser,
        subject: helpSubject,
        message: helpMessage,
      });
      setHelpSubject('');
      setHelpMessage('');
      const refreshed = await getMySupportTickets(currentUser.uid);
      setMyTickets(refreshed);
      flashSaved('Message envoyé au responsable NEXILYA.');
    } catch {
      setError('Impossible d’envoyer votre message pour le moment.');
    } finally {
      setSendingTicket(false);
    }
  };

  const handleSelectWallpaper = (id: WallpaperId) => {
    const nextUrl = id === 'custom' ? customWallpaperUrl : undefined;
    setWallpaperId(id);
    applyWallpaperToDocument(id, nextUrl);
    saveWallpaperPreference(currentUser.uid, id, id === 'custom' ? customWallpaperUrl : undefined);
    flashSaved('Fond d’écran appliqué.');
  };

  const handleUploadWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.72);
      setCustomWallpaperUrl(dataUrl);
      setWallpaperId('custom');
      applyWallpaperToDocument('custom', dataUrl);
      saveWallpaperPreference(currentUser.uid, 'custom', dataUrl);
      flashSaved('Votre photo a été définie comme fond d’écran.');
    } catch {
      setError('Impossible de charger cette image.');
    }
  };

  const handleRemoveCustomWallpaper = () => {
    setCustomWallpaperUrl('');
    setWallpaperId('default');
    applyWallpaperToDocument('default');
    saveWallpaperPreference(currentUser.uid, 'default', '');
    flashSaved('Fond d’écran réinitialisé.');
  };

  const navItems: { id: SettingsSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'profile', label: t.profile, icon: UserIcon },
    { id: 'data', label: 'Données et appels', icon: BarChart3 },
    { id: 'privacy', label: t.privacy, icon: Shield },
    { id: 'notifications', label: t.notifications, icon: Bell },
    { id: 'wallpaper', label: lang === 'en' ? 'Wallpapers' : lang === 'es' ? 'Fondos' : lang === 'pt' ? 'Fundos' : lang === 'ar' ? 'الخلفيات' : 'Fonds d’écran', icon: Palette },
    { id: 'blocked', label: t.blockedUsers, icon: Ban },
    { id: 'reports', label: t.reports, icon: Flag },
    { id: 'help', label: t.helpSupport, icon: HelpCircle },
    { id: 'terms', label: t.termsOfUse, icon: FileText },
    { id: 'about', label: t.aboutSowChat, icon: Info },
  ];

  const blockedList = privateInfo?.blockedUserIds || [];
  const activeNavItem = navItems.find((item) => item.id === section);

  return (
    <div
      ref={scrollRef}
      className={`h-full overflow-y-auto sow-app-bg lg:pb-8 ${
        mobileShowDetail ? 'p-0 pb-0 md:p-6 md:pb-8' : 'p-4 sm:p-6 pb-24'
      }`}
    >
      <div className={`max-w-4xl mx-auto ${mobileShowDetail ? 'space-y-0 md:space-y-5 h-full md:h-auto' : 'space-y-5'}`}>
        <div className={`flex-wrap items-center justify-between gap-3 ${mobileShowDetail ? 'hidden md:flex' : 'flex'}`}>
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {t.settings}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label={t.language}
              value={lang}
              onChange={(e) => {
                const next = e.target.value as SupportedLang;
                onChangeLang(next);
                void updateUserPublicProfile(currentUser.uid, { language: next });
              }}
              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-800 text-xs font-medium"
            >
              {(Object.keys(LANGUAGE_LABELS) as SupportedLang[]).map((c) => (
                <option key={c} value={c}>
                  {LANGUAGE_LABELS[c]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
                onChangeTheme(next);
                void updateUserPublicProfile(currentUser.uid, { theme: next });
              }}
              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-800 text-xs font-medium inline-flex items-center gap-1.5"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {theme === 'light' ? t.darkTheme : t.lightTheme}
            </button>
          </div>
        </div>

        {/* Guaranteed visible Admin Access Banner (mobile + desktop) */}
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className={`w-full p-4 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-800 to-violet-700 text-white shadow-lg items-center justify-between gap-4 text-start hover:opacity-95 transition-opacity ${
              mobileShowDetail ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm sm:text-base truncate">
                  {t.openAdminSpace}
                </p>
                <p className="text-xs text-indigo-100 truncate">
                  Utilisateurs, support direct & alertes sécurité
                </p>
              </div>
            </div>
            {adminBadgeCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white text-xs font-bold tabular-nums shrink-0">
                {adminBadgeCount}
              </span>
            )}
          </button>
        )}

        <div className={`grid grid-cols-1 md:grid-cols-12 gap-0 md:gap-6 ${mobileShowDetail ? 'min-h-full md:min-h-0' : ''}`}>
          <nav className={`md:col-span-4 space-y-1.5 md:space-y-1 ${mobileShowDetail ? 'hidden md:block' : 'block'}`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileShowDetail(true);
                    setError('');
                    setSavedNotice('');
                    scrollRef.current?.scrollTo({ top: 0 });
                  }}
                  className={`w-full px-3.5 py-3 md:py-2.5 rounded-xl flex items-center justify-between gap-3 text-sm font-medium transition-colors text-start ${
                    active
                      ? 'bg-white/85 dark:bg-slate-900/75 text-slate-800 dark:text-slate-100 md:bg-gradient-to-r md:from-blue-800 md:to-violet-700 md:text-white md:shadow-sm'
                      : 'bg-white/55 dark:bg-slate-900/45 md:bg-transparent md:dark:bg-transparent text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 md:hidden" />
                </button>
              );
            })}
            <button
              type="button"
              onClick={onLogout}
              className="w-full px-3.5 py-3 md:py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50/80 dark:hover:bg-red-950/30 text-start mt-4"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {t.logout}
            </button>
          </nav>

          <div
            className={`md:col-span-8 bg-white/90 dark:bg-[#0f1730]/92 backdrop-blur-md border-0 md:border md:border-indigo-200/70 md:dark:border-indigo-800/60 md:rounded-3xl min-h-full md:min-h-0 p-4 sm:p-6 pb-24 md:pb-6 md:shadow-sm ${
              mobileShowDetail ? 'block animate-sow-in' : 'hidden md:block'
            }`}
          >
            {/* Mobile full-screen back header */}
            <div className="md:hidden sticky top-0 z-10 -mx-4 -mt-4 sm:-mx-6 sm:-mt-6 mb-4 px-3 py-3 bg-white/95 dark:bg-[#0f1730]/95 backdrop-blur-md border-b border-indigo-100 dark:border-indigo-900/60 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileShowDetail(false);
                  setError('');
                  setSavedNotice('');
                  scrollRef.current?.scrollTo({ top: 0 });
                }}
                aria-label="Retour"
                className="p-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                {activeNavItem?.label || t.settings}
              </h2>
            </div>
            {savedNotice && (
              <p className="mb-4 text-xs text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-xl px-3.5 py-2.5 inline-flex items-center gap-2 w-full">
                <Check className="w-4 h-4 shrink-0" /> {savedNotice}
              </p>
            )}
            {error && (
              <p className="mb-4 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            {section === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex items-center gap-4 pb-3 border-b border-indigo-100 dark:border-slate-800">
                  <label className="relative cursor-pointer shrink-0">
                    <Avatar name={`${firstName} ${lastName}`.trim() || currentUser.fullName} src={photoUrl} size="xl" />
                    <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-gradient-to-r from-blue-800 to-violet-700 text-white flex items-center justify-center border-2 border-white dark:border-slate-900">
                      <Camera className="w-3.5 h-3.5" />
                    </span>
                    <input type="file" accept="image/*" onChange={handleAvatarChange} className="sr-only" />
                  </label>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-lg truncate text-slate-900 dark:text-white">
                      {currentUser.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {currentUser.country || 'Membre NEXILYA'} · Cliquez sur la photo pour la modifier
                    </p>
                    {privateInfo?.email && (
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">{privateInfo.email} · Privé</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.firstName}</label>
                    <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.lastName}</label>
                    <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.birthDate}</label>
                    <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.country}</label>
                    <select
                      value={selectedCountry.code}
                      onChange={(e) => {
                        const found = findCountryByCode(e.target.value);
                        if (found) setCountry(found.name);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.dial})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.phone}</label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Indicatif pays"
                      value={selectedCountry.code}
                      onChange={(e) => {
                        const found = findCountryByCode(e.target.value);
                        if (found) setCountry(found.name);
                      }}
                      className="w-28 px-2.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-xs font-mono font-semibold text-blue-900 dark:text-violet-200 shrink-0 tabular-nums"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.dial} ({c.code})
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={phoneLocal}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw.trim().startsWith('+')) {
                          const detected = detectCountryFromPhone(raw);
                          if (detected) {
                            setCountry(detected.name);
                            setPhoneLocal(stripDialCode(raw, detected.dial));
                            return;
                          }
                        }
                        setPhoneLocal(raw);
                      }}
                      placeholder={selectedCountry.code === 'GN' ? '620 00 00 00' : '6 00 00 00 00'}
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm font-mono"
                    />
                  </div>
                  {fullInternationalPhone && (
                    <p className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 mt-1">
                      {fullInternationalPhone}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{t.bio}</label>
                  <textarea rows={2} maxLength={240} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm resize-none" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void handlePasswordReset()}
                    className="px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> {t.resetPassword}
                  </button>
                  <button type="submit" className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold">
                    {t.save}
                  </button>
                </div>
              </form>
            )}

            {section === 'data' && (() => {
              void usageTick;
              const stats = aggregateDataUsage(loadDataUsageStore(), usagePeriod);
              const rows = [
                { label: 'Messages', bytes: stats.messages },
                { label: 'Images', bytes: stats.images },
                { label: 'Vidéos', bytes: stats.videos },
                { label: 'Appels audio', bytes: stats.audioCalls },
                { label: 'Appels vidéo', bytes: stats.videoCalls },
                { label: 'Documents', bytes: stats.documents },
              ];
              return (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="hidden md:flex font-display font-bold text-lg items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-blue-800 dark:text-violet-400" /> Données et appels
                    </h2>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                        !networkProfile.online
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                          : 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200'
                      }`}
                    >
                      {networkProfile.label}
                    </span>
                  </div>

                  <div className="space-y-3 rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4">
                    <label className="flex items-start justify-between gap-4 py-1 cursor-pointer">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">Économiseur de données</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Allège les photos envoyées et économise votre forfait pendant les appels.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={turboSettings.dataSaverMode}
                        onChange={(e) =>
                          updateTurbo({
                            dataSaverMode: e.target.checked,
                            audioEconomyMode: true,
                            videoQualityMode: e.target.checked ? 'economy' : 'balanced',
                          })
                        }
                        className="mt-1 w-4 h-4 accent-blue-800 shrink-0"
                      />
                    </label>

                    <label className="flex items-start justify-between gap-4 py-1 cursor-pointer">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">Télécharger les médias en 4G</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Charge automatiquement les photos et vidéos sur données mobiles.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={turboSettings.autoDownloadOnMobile}
                        onChange={(e) => updateTurbo({ autoDownloadOnMobile: e.target.checked })}
                        className="mt-1 w-4 h-4 accent-blue-800 shrink-0"
                      />
                    </label>

                    <div className="pt-2 border-t border-indigo-100/80 dark:border-slate-800 space-y-2">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Qualité vidéo des appels
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'economy' as VideoQualityMode, label: 'Éco' },
                            { id: 'balanced' as VideoQualityMode, label: 'Normale' },
                            { id: 'high' as VideoQualityMode, label: 'HD' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateTurbo({ videoQualityMode: opt.id })}
                            className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                              turboSettings.videoQualityMode === opt.id
                                ? 'bg-gradient-to-r from-blue-800 to-violet-700 text-white border-transparent shadow-sm'
                                : 'border-indigo-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'today' as DataUsagePeriod, label: 'Aujourd’hui' },
                          { id: 'week' as DataUsagePeriod, label: 'Semaine' },
                          { id: 'month' as DataUsagePeriod, label: 'Ce mois' },
                          { id: 'total' as DataUsagePeriod, label: 'Total' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setUsagePeriod(p.id)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                            usagePeriod === p.id
                              ? 'bg-gradient-to-r from-blue-800 to-violet-700 text-white border-transparent'
                              : 'border-indigo-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <div className="rounded-2xl bg-gradient-to-r from-blue-900 to-violet-800 text-white p-5 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-indigo-100">Données utilisées</p>
                        <p className="font-display font-extrabold text-2xl tabular-nums mt-0.5">
                          {formatDataBytes(stats.total)}
                        </p>
                      </div>
                      <Zap className="w-7 h-7 text-indigo-200 opacity-80" />
                    </div>

                    <div className="space-y-2 rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4">
                      {rows.map((r) => {
                        const pct = stats.total > 0 ? Math.min(100, Math.round((r.bytes / stats.total) * 100)) : 0;
                        return (
                          <div key={r.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs sm:text-sm">
                              <span className="font-medium text-slate-800 dark:text-slate-100">{r.label}</span>
                              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {formatDataBytes(r.bytes)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-indigo-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-blue-800 to-violet-700 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        resetDataUsage();
                        setUsageTick((v) => v + 1);
                        setSavedNotice('Statistiques réinitialisées');
                      }}
                      className="px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Réinitialiser
                    </button>
                  </div>
                </div>
              );
            })()}

            {section === 'privacy' && (
              <div className="space-y-5">
                <h2 className="hidden md:block font-display font-bold text-lg">{t.privacy}</h2>
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">{t.phoneVisibleLabel}</p>
                    <p className="text-xs text-slate-500">{t.emailPrivateNote}</p>
                  </div>
                  <input type="checkbox" checked={phoneVisible} onChange={(e) => setPhoneVisible(e.target.checked)} className="w-4 h-4 accent-blue-800" />
                </label>
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Présence en ligne</p>
                    <p className="text-xs text-slate-500">Afficher quand vous êtes en ligne ou votre dernière heure de connexion</p>
                  </div>
                  <input type="checkbox" checked={showOnlineStatus} onChange={(e) => setShowOnlineStatus(e.target.checked)} className="w-4 h-4 accent-blue-800" />
                </label>
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <span className="text-sm font-medium">{t.showReadReceipts}</span>
                  <input type="checkbox" checked={showReadReceipts} onChange={(e) => setShowReadReceipts(e.target.checked)} className="w-4 h-4 accent-blue-800" />
                </label>
                <div>
                  <label className="block text-sm font-medium mb-1.5">{t.statuses}</label>
                  <select value={statusVisibility} onChange={(e) => setStatusVisibility(e.target.value as StatusVisibility)} className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm">
                    <option value="everyone">{t.visibilityEveryone}</option>
                    <option value="contacts">{t.visibilityContacts}</option>
                    <option value="nobody">{t.visibilityNobody}</option>
                  </select>
                </div>
                <button type="button" onClick={() => void handleSavePrivacy()} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold">
                  {t.save}
                </button>

                <div className="pt-5 border-t border-indigo-100 dark:border-slate-800">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="text-xs font-semibold text-red-700 dark:text-red-400 inline-flex items-center gap-1.5 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t.deleteAccount}
                    </button>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 space-y-3">
                      <p className="text-xs text-red-800 dark:text-red-300">{t.deleteAccountConfirm}</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void handleRequestDeletion()} className="px-3.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold">{t.confirm}</button>
                        <button type="button" onClick={() => setConfirmDelete(false)} className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs">{t.cancel}</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === 'notifications' && (
              <div className="space-y-4">
                <h2 className="hidden md:block font-display font-bold text-lg">{t.notifications}</h2>

                <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-slate-800/60 border border-indigo-200/70 dark:border-slate-700/70 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Notifications du téléphone :{' '}
                      <span className={notifPermission === 'granted' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {notifPermission === 'granted'
                          ? 'Activées'
                          : notifPermission === 'denied'
                            ? 'Bloquées dans le navigateur'
                            : notifPermission === 'unsupported'
                              ? 'Non disponibles'
                              : 'Désactivées'}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                      <button
                        type="button"
                        onClick={() => {
                          void requestNotificationPermissionSafely().then((res) => {
                            setNotifPermission(res);
                            if (res === 'granted') {
                              flashSaved('Notifications activées sur ce téléphone.');
                            }
                          });
                        }}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold"
                      >
                        Activer les notifications
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void requestNotificationPermissionSafely().then(async (res) => {
                          setNotifPermission(res);
                          if (res === 'granted') {
                            await showAppNotification({
                              type: 'message',
                              title: currentUser.fullName || 'NEXILYA',
                              body: 'Test notification réussi avec votre photo !',
                              iconUrl: currentUser.photoUrl,
                              conversationId: '',
                              tag: 'nexilya-test-notif',
                            });
                            flashSaved('Notification de test envoyée.');
                          }
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      Tester une notification
                    </button>
                    <button
                      type="button"
                      onClick={() => previewRingtoneOnce()}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      Tester la sonnerie d’appel
                    </button>
                  </div>
                </div>

                {[
                  { label: t.notifMessages, val: notifMsg, set: setNotifMsg },
                  { label: t.notifGroups, val: notifGrp, set: setNotifGrp },
                  { label: t.notifCalls, val: notifCalls, set: setNotifCalls },
                  { label: t.notifAnnouncements, val: notifAnn, set: setNotifAnn },
                ].map((row) => (
                  <label key={row.label} className="flex items-center justify-between gap-4 py-1 cursor-pointer">
                    <span className="text-sm font-medium">{row.label}</span>
                    <input type="checkbox" checked={row.val} onChange={(e) => row.set(e.target.checked)} className="w-4 h-4 accent-blue-800" />
                  </label>
                ))}
                <button type="button" onClick={() => void handleSaveNotifications()} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold">
                  {t.save}
                </button>
              </div>
            )}

            {section === 'wallpaper' && (
              <div className="space-y-5">
                <div className="hidden md:block">
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {lang === 'en' ? 'Wallpapers' : lang === 'es' ? 'Fondos' : lang === 'pt' ? 'Fundos' : lang === 'ar' ? 'الخلفيات' : 'Fonds d’écran'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Choisissez l’ambiance qui vous plaît pour toute l’application et vos discussions.
                  </p>
                </div>

                {/* Live mini chat preview */}
                <div className="sow-chat-canvas rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 p-4 space-y-2.5 shadow-inner">
                  <div className="max-w-[78%] rounded-2xl rounded-tl-md bg-white/95 dark:bg-slate-800/95 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 shadow-sm">
                    Salut ! J’adore ce nouveau fond d’écran.
                  </div>
                  <div className="ml-auto max-w-[78%] rounded-2xl rounded-tr-md bg-gradient-to-r from-blue-800 to-violet-700 px-3.5 py-2 text-xs text-white shadow-sm">
                    Merci ! Il s’applique partout instantanément.
                  </div>
                </div>

                {/* Light / Dark mode toggle */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeTheme('light');
                      void updateUserPublicProfile(currentUser.uid, { theme: 'light' });
                    }}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                      theme === 'light'
                        ? 'border-blue-700 bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200'
                        : 'border-indigo-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    {t.lightTheme}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeTheme('dark');
                      void updateUserPublicProfile(currentUser.uid, { theme: 'dark' });
                    }}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                      theme === 'dark'
                        ? 'border-violet-500 bg-violet-950/50 text-violet-100'
                        : 'border-indigo-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    {t.darkTheme}
                  </button>
                </div>

                {/* Preset wallpaper gallery */}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-800 dark:text-indigo-300 mb-2.5">
                    Thèmes intégrés
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {WALLPAPERS.map((wp) => {
                      const active = wallpaperId === wp.id;
                      const swatchBg = theme === 'dark' ? wp.previewDark : wp.previewLight;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() => handleSelectWallpaper(wp.id)}
                          className={`group rounded-2xl overflow-hidden border text-left transition-all ${
                            active
                              ? 'border-violet-600 ring-2 ring-violet-500/40 shadow-md'
                              : 'border-indigo-200/80 dark:border-slate-700/80 hover:border-violet-400'
                          }`}
                        >
                          <div
                            className="h-20 relative w-full"
                            style={{ background: swatchBg }}
                          >
                            {active && (
                              <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-violet-600 text-white flex items-center justify-center shadow">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <div className="px-2.5 py-2 bg-white/90 dark:bg-slate-900/90 text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                            {wp.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom image from device gallery */}
                <div className="pt-4 border-t border-indigo-100 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                    Image personnelle
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer hover:opacity-95 transition-opacity">
                      <ImagePlus className="w-4 h-4" />
                      Choisir depuis ma galerie
                      <input type="file" accept="image/*" onChange={handleUploadWallpaper} className="sr-only" />
                    </label>
                    {customWallpaperUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectWallpaper('custom')}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                            wallpaperId === 'custom'
                              ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-200'
                              : 'border-indigo-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {wallpaperId === 'custom' && <Check className="w-3.5 h-3.5" />}
                          Utiliser ma photo
                        </button>
                        <button
                          type="button"
                          onClick={handleRemoveCustomWallpaper}
                          className="px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Retirer
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {section === 'blocked' && (
              <div className="space-y-4">
                <h2 className="hidden md:block font-display font-bold text-lg">{t.blockedUsers}</h2>
                {blockedList.length === 0 ? (
                  <p className="text-sm text-slate-500">{t.noBlocked}</p>
                ) : (
                  <ul className="divide-y divide-indigo-100 dark:divide-slate-800">
                    {blockedList.map((uid) => {
                      const u = usersById[uid];
                      return (
                        <li key={uid} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={u?.fullName || uid} src={u?.photoUrl} size="sm" />
                            <span className="text-sm font-medium truncate">{u?.fullName || uid}</span>
                          </div>
                          <button type="button" onClick={() => onUnblock(uid)} className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-slate-700 text-xs font-semibold">
                            {t.unblock}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {section === 'reports' && (
              <div className="space-y-4">
                <h2 className="hidden md:block font-display font-bold text-lg">{t.reports}</h2>
                {myReports.length === 0 ? (
                  <p className="text-sm text-slate-500">{t.noReports}</p>
                ) : (
                  <ul className="divide-y divide-indigo-100 dark:divide-slate-800">
                    {myReports.map((r) => (
                      <li key={r.id} className="py-3">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold">{r.reason} · {r.targetLabel || r.targetType}</span>
                          <span className="font-mono text-slate-500">{r.status} · {formatMessageTime(r.createdAt, lang)}</span>
                        </div>
                        {r.adminNote && <p className="text-xs text-blue-900 dark:text-blue-300">{r.adminNote}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Direct Help & Support messaging */}
            {section === 'help' && (
              <div className="space-y-6">
                <div>
                  <h2 className="hidden md:block font-display font-bold text-lg text-slate-900 dark:text-white mb-1">
                    {t.helpSupport}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Un souci avec votre compte, un groupe ou un message ? Écrivez directement au support NEXILYA.
                  </p>
                </div>

                <form onSubmit={handleSendHelp} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {t.helpSubject}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={helpSubject}
                      onChange={(e) => setHelpSubject(e.target.value)}
                      placeholder="Ex : Problème de notification, question de compte..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={4}
                      required
                      maxLength={2000}
                      value={helpMessage}
                      onChange={(e) => setHelpMessage(e.target.value)}
                      placeholder={t.helpMessagePlaceholder}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingTicket}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    {sendingTicket ? t.loading : t.sendHelpMessage}
                  </button>
                </form>

                <div className="pt-4 border-t border-indigo-100 dark:border-slate-800">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-800 dark:text-indigo-300 mb-3">
                    {t.myTickets}
                  </h3>
                  {myTickets.length === 0 ? (
                    <p className="text-xs text-slate-500">{t.noTickets}</p>
                  ) : (
                    <ul className="space-y-3">
                      {myTickets.map((tk) => (
                        <li key={tk.id} className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-slate-800/70 border border-indigo-200/60 dark:border-slate-700/60">
                          <div className="flex items-center justify-between gap-2 text-xs mb-1">
                            <span className="font-semibold text-slate-900 dark:text-white">{tk.subject}</span>
                            <span className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                              {tk.status} · {formatMessageTime(tk.createdAt, lang)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{tk.message}</p>
                          {tk.adminReply && (
                            <div className="mt-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-700/60">
                              <p className="text-[11px] font-semibold text-blue-800 dark:text-violet-300 mb-0.5">
                                {t.adminReply}
                              </p>
                              <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                                {tk.adminReply}
                              </p>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* Complete Terms of Use & Privacy Policy */}
            {section === 'terms' && (
              <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <h2 className="hidden md:block font-display font-bold text-xl text-slate-900 dark:text-white">
                  {t.termsOfUse}
                </h2>
                <div className="space-y-3 text-xs sm:text-sm">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-0.5">1. Respect et bonne conduite</h3>
                    <p>NEXILYA est un espace de communication international fondé sur le respect mutuel. Les insultes, menaces, harcèlement, discours de haine ou contenus illégaux sont strictement interdits.</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-0.5">2. Lutte contre les virus, arnaques et spam</h3>
                    <p>Tout envoi de fichier exécutable, script malveillant, virus, lien d’hameçonnage ou spam est automatiquement bloqué et signalé à l’administrateur de NEXILYA afin de protéger la communauté.</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-0.5">3. Confidentialité des conversations</h3>
                    <p>Vos adresses e-mail et dates de naissance restent strictement privées. Les conversations privées sont réservées exclusivement aux participants concernés et ne sont pas librement lisibles par les administrateurs.</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-0.5">4. Récupération de compte</h3>
                    <p>Votre compte, vos groupes et votre historique sont synchronisés sur le cloud sécurisé. En cas de perte ou changement de téléphone, reconnectez-vous avec vos identifiants habituels (Google, téléphone ou e-mail) pour tout retrouver.</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-0.5">5. Modération et suspension</h3>
                    <p>Tout non-respect des présentes conditions peut entraîner un avertissement, la suppression du contenu signalé ou la suspension temporaire/définitive du compte après examen par l’administration.</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-0.5">6. Évolution du service</h3>
                    <p>NEXILYA évolue continuellement pour améliorer la sécurité et l’expérience de ses utilisateurs dans tous les pays.</p>
                  </div>
                </div>
              </div>
            )}

            {/* About NEXILYA */}
            {section === 'about' && (
              <div className="text-center py-8 space-y-4">
                <div className="flex justify-center mb-2">
                  <SowChatLogo size={58} />
                </div>
                <h2 className="font-display font-extrabold text-2xl tracking-tight text-slate-950 dark:text-white">
                  NEXILYA
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-200 max-w-md mx-auto leading-relaxed">
                  {t.aboutDesc}
                </p>
                {t.creatorCredit && (
                  <p className="text-xs font-semibold text-blue-900 dark:text-violet-300 pt-1">
                    {t.creatorCredit}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
