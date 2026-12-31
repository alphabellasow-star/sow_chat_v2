import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  Calendar,
  Check,
  Globe,
  Info,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  Moon,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { LANGUAGE_LABELS, type Translations } from '../i18n/translations';
import type { SupportedLang, ThemeMode } from '../types/sowchat';
import { COUNTRIES, detectCountryFromPhone, stripDialCode } from '../utils/countries';
import {
  checkPasswordStrength,
  getRateLimitLockoutMs,
  normalizePhone,
  validateBirthDate,
  validateEmail,
  validateInternationalPhone,
} from '../utils/validation';
import { SowChatLogo } from './SowChatLogo';

export type AuthScreen = 'welcome' | 'login' | 'register' | 'forgot';

interface AuthViewsProps {
  t: Translations;
  lang: SupportedLang;
  theme: ThemeMode;
  onChangeLang: (lang: SupportedLang) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onAuthComplete: (meta?: {
    fullName?: string;
    firstName?: string;
    lastName?: string;
    birthDate?: string;
    phone?: string;
    country?: string;
    countryCode?: string;
  }) => void;
}

const HERO_LIGHT = '/src/assets/images/sowchat_hero_globe_1798578328112.jpg';
const HERO_DARK = '/src/assets/images/sowchat_welcome_dark_1798578327560.jpg';

function classifyAuthError(err: unknown, fallbackHint: string): { isInfo: boolean; message: string } {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return { isInfo: true, message: fallbackHint };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return { isInfo: false, message: 'Identifiants invalides. Vérifiez vos informations.' };
  }
  if (code === 'auth/email-already-in-use') {
    return { isInfo: false, message: 'Cette adresse e-mail est déjà associée à un compte.' };
  }
  if (code === 'auth/weak-password') {
    return { isInfo: false, message: 'Mot de passe trop court (8 caractères minimum).' };
  }
  if (code === 'auth/too-many-requests') {
    return { isInfo: false, message: 'Trop de tentatives. Patientez quelques instants.' };
  }
  if (code === 'auth/popup-closed-by-user') {
    return { isInfo: true, message: 'Connexion Google annulée.' };
  }
  if (code === 'auth/invalid-verification-code') {
    return { isInfo: false, message: 'Le code de confirmation saisi est incorrect.' };
  }
  return {
    isInfo: false,
    message: (err as { message?: string })?.message || 'Erreur lors de la connexion.',
  };
}

export const AuthViews: React.FC<AuthViewsProps> = ({
  t,
  lang,
  theme,
  onChangeLang,
  onChangeTheme,
  onAuthComplete,
}) => {
  const [screen, setScreen] = useState<AuthScreen>('welcome');
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('phone');
  const [regMethod, setRegMethod] = useState<'phone' | 'email'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  // Rate limiting state
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Phone SMS login
  const [phoneCountry, setPhoneCountry] = useState(COUNTRIES[0]);
  const [phoneLocal, setPhoneLocal] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);

  // Register form (NO pseudo, NO photo upload, NO personal placeholders)
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [regCountry, setRegCountry] = useState(COUNTRIES[0]);
  const [regPhoneLocal, setRegPhoneLocal] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regSmsCode, setRegSmsCode] = useState('');
  const [regConfirmation, setRegConfirmation] = useState<ConfirmationResult | null>(null);

  // Forgot password
  const [forgotEmail, setForgotEmail] = useState('');

  useEffect(() => {
    if (lockUntil <= Date.now()) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [lockUntil]);

  const remainingLockSec = Math.max(0, Math.ceil((lockUntil - nowMs) / 1000));

  const recordFailure = () => {
    const next = failedAttempts + 1;
    setFailedAttempts(next);
    const ms = getRateLimitLockoutMs(next);
    if (ms > 0) {
      setLockUntil(Date.now() + ms);
      setNowMs(Date.now());
    }
  };

  const resetFailures = () => {
    setFailedAttempts(0);
    setLockUntil(0);
  };

  const applyAuthError = (err: unknown) => {
    const res = classifyAuthError(err, t.authProviderHint);
    if (res.isInfo) {
      setError('');
      setInfoNotice(res.message);
    } else {
      setInfoNotice('');
      setError(res.message);
    }
  };

  const handleGoogleSignIn = async () => {
    if (remainingLockSec > 0) {
      setError(`${t.rateLimited} (${remainingLockSec}s)`);
      return;
    }
    setBusy(true);
    setError('');
    setInfoNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
      resetFailures();
      onAuthComplete();
    } catch (err) {
      recordFailure();
      applyAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remainingLockSec > 0) {
      setError(`${t.rateLimited} (${remainingLockSec}s)`);
      return;
    }
    if (!validateEmail(loginEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (loginPassword.length < 6) {
      setError('Veuillez saisir votre mot de passe.');
      return;
    }
    setBusy(true);
    setError('');
    setInfoNotice('');
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      resetFailures();
      onAuthComplete();
    } catch (err) {
      recordFailure();
      applyAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSendLoginSms = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullPhone = normalizePhone(phoneCountry.dial, phoneLocal);
    if (!validateInternationalPhone(fullPhone)) {
      setError('Veuillez saisir un numéro international valide.');
      return;
    }
    setBusy(true);
    setError('');
    setInfoNotice('');
    try {
      const container = document.getElementById('sowchat-recaptcha-login');
      if (!container) throw new Error('Vérification indisponible.');
      container.innerHTML = '';
      const verifier = new RecaptchaVerifier(auth, 'sowchat-recaptcha-login', { size: 'invisible' });
      const res = await signInWithPhoneNumber(auth, fullPhone, verifier);
      setConfirmation(res);
      setInfoNotice(`Code de confirmation envoyé par SMS au ${fullPhone}.`);
    } catch (err) {
      recordFailure();
      applyAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLoginSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation || smsCode.trim().length < 4) {
      setError('Veuillez saisir le code reçu par SMS.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await confirmation.confirm(smsCode.trim());
      resetFailures();
      onAuthComplete({
        phone: normalizePhone(phoneCountry.dial, phoneLocal),
        country: phoneCountry.name,
        countryCode: phoneCountry.code,
      });
    } catch (err) {
      recordFailure();
      applyAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remainingLockSec > 0) {
      setError(`${t.rateLimited} (${remainingLockSec}s)`);
      return;
    }
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    if (cleanFirst.length < 2 || cleanLast.length < 2) {
      setError('Veuillez saisir votre prénom et votre nom.');
      return;
    }
    if (!validateBirthDate(birthDate)) {
      setError('Veuillez saisir une date de naissance valide (13 ans minimum).');
      return;
    }

    const combinedName = `${cleanFirst} ${cleanLast}`;

    if (regMethod === 'phone') {
      const fullPhone = normalizePhone(regCountry.dial, regPhoneLocal);
      if (!validateInternationalPhone(fullPhone)) {
        setError('Veuillez saisir un numéro de téléphone international valide.');
        return;
      }

      if (regConfirmation) {
        if (regSmsCode.trim().length < 4) {
          setError('Veuillez saisir le code reçu par SMS.');
          return;
        }
        setBusy(true);
        setError('');
        setInfoNotice('');
        try {
          const cred = await regConfirmation.confirm(regSmsCode.trim());
          await updateProfile(cred.user, { displayName: combinedName }).catch(() => undefined);
          resetFailures();
          onAuthComplete({
            fullName: combinedName,
            firstName: cleanFirst,
            lastName: cleanLast,
            birthDate,
            phone: fullPhone,
            country: regCountry.name,
            countryCode: regCountry.code,
          });
        } catch (err) {
          recordFailure();
          applyAuthError(err);
        } finally {
          setBusy(false);
        }
        return;
      }

      setBusy(true);
      setError('');
      setInfoNotice('');
      try {
        const container = document.getElementById('sowchat-recaptcha-reg');
        if (!container) throw new Error('Vérification indisponible.');
        container.innerHTML = '';
        const verifier = new RecaptchaVerifier(auth, 'sowchat-recaptcha-reg', { size: 'invisible' });
        const res = await signInWithPhoneNumber(auth, fullPhone, verifier);
        setRegConfirmation(res);
        setInfoNotice(`Code de confirmation envoyé par SMS au ${fullPhone}.`);
      } catch (err) {
        recordFailure();
        applyAuthError(err);
      } finally {
        setBusy(false);
      }
      return;
    }

    // Email registration mode
    if (!validateEmail(regEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    const pwCheck = checkPasswordStrength(regPassword);
    if (!pwCheck.valid) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    setBusy(true);
    setError('');
    setInfoNotice('');
    try {
      const cred = await createUserWithEmailAndPassword(auth, regEmail.trim(), regPassword);
      await updateProfile(cred.user, { displayName: combinedName });
      await sendEmailVerification(cred.user).catch(() => undefined);
      resetFailures();
      onAuthComplete({
        fullName: combinedName,
        firstName: cleanFirst,
        lastName: cleanLast,
        birthDate,
        country: regCountry.name,
        countryCode: regCountry.code,
      });
    } catch (err) {
      recordFailure();
      applyAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEmail(forgotEmail)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    setBusy(true);
    setError('');
    setInfoNotice('');
    try {
      await sendPasswordResetEmail(auth, forgotEmail.trim());
      setInfoNotice('Un lien de réinitialisation a été envoyé si ce compte existe.');
    } catch (err) {
      applyAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const pwStrength = checkPasswordStrength(regPassword);

  if (screen === 'welcome') {
    return (
      <div className="min-h-screen flex flex-col sow-app-bg text-slate-900 dark:text-slate-100">
        <header className="w-full border-b border-indigo-200/70 dark:border-indigo-900/50 bg-white/75 dark:bg-[#0b1124]/80 backdrop-blur-md sticky top-0 z-20">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <a href="#top" className="shrink-0 whitespace-nowrap" aria-label="NEXILYA">
              <SowChatLogo size={32} showWordmark />
            </a>
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-700 dark:text-slate-300">
              <a href="#features" className="hover:text-blue-800 dark:hover:text-violet-300 transition-colors whitespace-nowrap shrink-0">
                {t.chats}
              </a>
              <a href="#features" className="hover:text-blue-800 dark:hover:text-violet-300 transition-colors whitespace-nowrap shrink-0">
                {t.calls}
              </a>
              <a href="#features" className="hover:text-blue-800 dark:hover:text-violet-300 transition-colors whitespace-nowrap shrink-0">
                {t.statuses}
              </a>
              <a href="#about" className="hover:text-blue-800 dark:hover:text-violet-300 transition-colors whitespace-nowrap shrink-0">
                {t.aboutSowChat}
              </a>
            </nav>
            <button
              type="button"
              onClick={() => {
                setScreen('login');
                setError('');
                setInfoNotice('');
              }}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-sm font-semibold transition-all shadow-sm whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {t.signIn}
            </button>
          </div>
        </header>

        <main id="top" className="flex-1">
          <section className="max-w-6xl mx-auto px-6 pt-10 pb-14 lg:pt-16 lg:pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[3.75rem] leading-[1.06] tracking-tight text-slate-950 dark:text-white mb-5">
                  Sow<span className="text-violet-700 dark:text-violet-400">Chat</span>
                </h1>
                <p className="text-base sm:text-lg text-slate-700 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                  {t.altSlogan}
                </p>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 mb-6">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={busy}
                    className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-sm font-semibold transition-all shadow-md inline-flex items-center justify-center gap-2.5 whitespace-nowrap min-h-[48px]"
                  >
                    <Globe className="w-4 h-4" />
                    {busy ? t.loading : t.continueWithGoogle}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('register');
                      setError('');
                      setInfoNotice('');
                    }}
                    className="px-6 py-3.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-700 hover:border-blue-700 dark:hover:border-violet-400 text-slate-900 dark:text-white text-sm font-semibold transition-colors whitespace-nowrap min-h-[48px] text-center shadow-sm"
                  >
                    {t.createAccount}
                  </button>
                </div>

                {error && (
                  <p role="alert" className="text-sm text-red-700 dark:text-red-300 mb-4">
                    {error}
                  </p>
                )}
                {infoNotice && (
                  <div className="mb-4 p-3 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoNotice}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-6 border-t border-indigo-200/70 dark:border-indigo-800/60">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <span>{t.language}</span>
                    <select
                      aria-label={t.language}
                      value={lang}
                      onChange={(e) => onChangeLang(e.target.value as SupportedLang)}
                      className="bg-white/90 dark:bg-slate-900/90 border border-indigo-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100"
                    >
                      {(Object.keys(LANGUAGE_LABELS) as SupportedLang[]).map((code) => (
                        <option key={code} value={code}>
                          {LANGUAGE_LABELS[code]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => onChangeTheme(theme === 'light' ? 'dark' : 'light')}
                    className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 transition-colors"
                  >
                    {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    {theme === 'light' ? t.darkTheme : t.lightTheme}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-3xl overflow-hidden bg-indigo-950 border border-indigo-200/80 dark:border-indigo-800/70 shadow-xl aspect-[4/3] lg:h-full">
                  <img
                    src={theme === 'dark' ? HERO_DARK : HERO_LIGHT}
                    alt="NEXILYA — messagerie internationale"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </section>

          <section id="features" className="border-t border-indigo-200/70 dark:border-indigo-900/60 bg-white/75 dark:bg-[#0d142c]/70 backdrop-blur-sm">
            <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <MessageSquare className="w-5 h-5 text-blue-800 dark:text-violet-400 mb-3" />
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white mb-2">
                  {t.featureHighlights.privateTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.featureHighlights.privateDesc}
                </p>
              </div>
              <div>
                <Mic className="w-5 h-5 text-violet-700 dark:text-violet-400 mb-3" />
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white mb-2">
                  {t.featureHighlights.mediaTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.featureHighlights.mediaDesc}
                </p>
              </div>
              <div>
                <ShieldCheck className="w-5 h-5 text-blue-800 dark:text-cyan-400 mb-3" />
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white mb-2">
                  {t.featureHighlights.globalTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.featureHighlights.globalDesc}
                </p>
              </div>
            </div>
          </section>

          <section id="about" className="max-w-6xl mx-auto px-6 py-14 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-t border-indigo-200/70 dark:border-indigo-900/60">
            <div>
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300 mb-1">
                {t.appName.toUpperCase()}
              </p>
              <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mb-1">
                {t.appName}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 max-w-2xl">
                {t.aboutDesc}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span>Android</span>
              <span aria-hidden="true">·</span>
              <span>iPhone</span>
              <span aria-hidden="true">·</span>
              <span>Web</span>
              <span aria-hidden="true">·</span>
              <span>© {new Date().getFullYear()} NEXILYA · Messagerie internationale</span>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row sow-app-bg text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase on Desktop */}
      <div className="hidden lg:flex lg:w-[44%] relative overflow-hidden bg-slate-900 items-end">
        <img
          src={theme === 'dark' ? HERO_DARK : HERO_LIGHT}
          alt="NEXILYA"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090d22]/95 via-blue-950/55 to-violet-950/25" />
        <div className="relative z-10 p-12 text-white">
          <div className="mb-6">
            <SowChatLogo size={46} />
          </div>
          <h1 className="font-display font-bold text-3xl leading-tight mb-3">NEXILYA</h1>
          <p className="text-sm text-indigo-100 max-w-sm leading-relaxed mb-4">{t.altSlogan}</p>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-16">
        <div className="w-full max-w-md mx-auto bg-white/85 dark:bg-[#0f1730]/85 backdrop-blur-md border border-indigo-200/70 dark:border-indigo-800/60 rounded-3xl p-6 sm:p-8 shadow-xl shadow-indigo-950/10">
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => {
                setScreen('welcome');
                setError('');
                setInfoNotice('');
              }}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" />
              {t.back}
            </button>
            <div className="lg:hidden">
              <SowChatLogo size={30} showWordmark />
            </div>
            <button
              type="button"
              aria-label={theme === 'light' ? t.darkTheme : t.lightTheme}
              onClick={() => onChangeTheme(theme === 'light' ? 'dark' : 'light')}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>

          {screen === 'login' && (
            <div className="animate-sow-in">
              <h2 className="font-display font-bold text-2xl text-slate-950 dark:text-white mb-5">
                {t.signIn}
              </h2>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-all shadow-sm mb-5 min-h-[46px]"
              >
                <Globe className="w-4 h-4" />
                {busy ? t.loading : t.continueWithGoogle}
              </button>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-indigo-100/70 dark:bg-slate-800 mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('phone');
                    setError('');
                    setInfoNotice('');
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                    loginMethod === 'phone'
                      ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.loginWithPhone}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('email');
                    setError('');
                    setInfoNotice('');
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                    loginMethod === 'email'
                      ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.loginWithEmail}
                </button>
              </div>

              {error && (
                <p role="alert" className="mb-4 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl p-3">
                  {error}
                </p>
              )}
              {infoNotice && (
                <div className="mb-4 text-xs text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-violet-300" />
                  <span>{infoNotice}</span>
                </div>
              )}

              {loginMethod === 'email' ? (
                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.email}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="votre@email.com"
                        className="w-full ps-10 pe-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30 dark:focus:ring-violet-500/40"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.password}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-password"
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full ps-10 pe-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30 dark:focus:ring-violet-500/40"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setScreen('forgot');
                        setError('');
                        setInfoNotice('');
                      }}
                      className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
                    >
                      {t.forgotPassword}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || remainingLockSec > 0}
                    className="w-full py-3 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[46px]"
                  >
                    {remainingLockSec > 0 ? `${t.rateLimited} (${remainingLockSec}s)` : busy ? t.loading : t.signIn}
                  </button>
                </form>
              ) : (
                <form onSubmit={confirmation ? handleVerifyLoginSms : handleSendLoginSms} className="space-y-4">
                  <div id="sowchat-recaptcha-login" />
                  <div>
                    <label htmlFor="sms-country" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.country}
                    </label>
                    <select
                      id="sms-country"
                      aria-label={t.country}
                      value={phoneCountry.code}
                      onChange={(e) => {
                        const found = COUNTRIES.find((c) => c.code === e.target.value);
                        if (found) setPhoneCountry(found);
                      }}
                      className="w-full px-3 py-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.dial})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sms-phone-local" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.phone}
                    </label>
                    <div className="flex gap-2">
                      <span
                        aria-label={`Indicatif ${phoneCountry.dial}`}
                        className="px-3.5 py-3 rounded-xl bg-indigo-50 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-sm font-mono font-semibold flex items-center text-blue-900 dark:text-violet-200 shrink-0 tabular-nums"
                      >
                        {phoneCountry.dial}
                      </span>
                      <div className="relative flex-1 min-w-0">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="sms-phone-local"
                          type="tel"
                          required
                          value={phoneLocal}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw.trim().startsWith('+')) {
                              const detected = detectCountryFromPhone(raw);
                              if (detected) {
                                setPhoneCountry(detected);
                                setPhoneLocal(stripDialCode(raw, detected.dial));
                                return;
                              }
                            }
                            setPhoneLocal(raw);
                          }}
                          placeholder={phoneCountry.code === 'GN' ? '620 00 00 00' : '6 00 00 00 00'}
                          className="w-full pl-9 pr-3 py-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                        />
                      </div>
                    </div>
                  </div>
                  {confirmation && (
                    <div>
                      <label htmlFor="sms-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        {t.smsCode}
                      </label>
                      <input
                        id="sms-code"
                        type="text"
                        required
                        value={smsCode}
                        onChange={(e) => setSmsCode(e.target.value)}
                        placeholder="123456"
                        className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm font-mono tracking-widest"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[46px]"
                  >
                    {busy ? t.loading : confirmation ? t.verifyCode : t.sendConfirmationCode}
                  </button>
                </form>
              )}

              <p className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
                {t.noAccountYet}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setScreen('register');
                    setError('');
                    setInfoNotice('');
                  }}
                  className="font-semibold text-blue-800 dark:text-violet-400 hover:underline"
                >
                  {t.signUp}
                </button>
              </p>
            </div>
          )}

          {screen === 'register' && (
            <div className="animate-sow-in">
              <h2 className="font-display font-bold text-2xl text-slate-950 dark:text-white mb-1">
                {t.signUp}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                {t.phoneOrEmailHint}
              </p>

              {/* Direct Google Account Picker button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-all shadow-sm mb-4 min-h-[46px]"
              >
                <Globe className="w-4 h-4" />
                {busy ? t.loading : t.continueWithGoogle}
              </button>

              <div className="relative flex items-center justify-center mb-4">
                <div className="border-t border-indigo-200/80 dark:border-slate-700 w-full" />
                <span className="bg-white/90 dark:bg-[#0f1730] px-3 text-[11px] font-medium text-slate-500 uppercase tracking-wide shrink-0">
                  ou
                </span>
                <div className="border-t border-indigo-200/80 dark:border-slate-700 w-full" />
              </div>

              {error && (
                <p role="alert" className="mb-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl p-3">
                  {error}
                </p>
              )}
              {infoNotice && (
                <div className="mb-3 text-xs text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-violet-300" />
                  <span>{infoNotice}</span>
                </div>
              )}

              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div id="sowchat-recaptcha-reg" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-first" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t.firstName}
                    </label>
                    <input
                      id="reg-first"
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Votre prénom"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-last" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t.lastName}
                    </label>
                    <input
                      id="reg-last"
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Votre nom"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-birth" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t.birthDate}
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-birth"
                        type="date"
                        required
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-country" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t.country}
                    </label>
                    <select
                      id="reg-country"
                      value={regCountry.code}
                      onChange={(e) => {
                        const found = COUNTRIES.find((c) => c.code === e.target.value);
                        if (found) setRegCountry(found);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.dial})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Verification method switch: Phone (SMS) vs Email */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-indigo-100/70 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setRegMethod('phone');
                      setRegConfirmation(null);
                      setError('');
                      setInfoNotice('');
                    }}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[36px] ${
                      regMethod === 'phone'
                        ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.registerWithPhone}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegMethod('email');
                      setRegConfirmation(null);
                      setError('');
                      setInfoNotice('');
                    }}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[36px] ${
                      regMethod === 'email'
                        ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.registerWithEmail}
                  </button>
                </div>

                {regMethod === 'phone' ? (
                  <>
                    <div>
                      <label htmlFor="reg-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.phone}
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Indicatif pays"
                          value={regCountry.code}
                          onChange={(e) => {
                            const found = COUNTRIES.find((c) => c.code === e.target.value);
                            if (found) setRegCountry(found);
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
                          id="reg-phone"
                          type="tel"
                          required
                          value={regPhoneLocal}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw.trim().startsWith('+')) {
                              const detected = detectCountryFromPhone(raw);
                              if (detected) {
                                setRegCountry(detected);
                                setRegPhoneLocal(stripDialCode(raw, detected.dial));
                                return;
                              }
                            }
                            setRegPhoneLocal(raw);
                          }}
                          placeholder={regCountry.code === 'GN' ? '620 00 00 00' : '6 00 00 00 00'}
                          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                        />
                      </div>
                    </div>
                    {regConfirmation && (
                      <div>
                        <label htmlFor="reg-sms-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {t.smsCode}
                        </label>
                        <input
                          id="reg-sms-code"
                          type="text"
                          required
                          value={regSmsCode}
                          onChange={(e) => setRegSmsCode(e.target.value)}
                          placeholder="123456"
                          className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm font-mono tracking-widest"
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.email}
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="votre@email.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {t.password}
                      </label>
                      <input
                        id="reg-password"
                        type="password"
                        required
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="8 caractères minimum"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30"
                      />
                      {regPassword.length > 0 && (
                        <div className="flex gap-1.5 mt-2">
                          {[1, 2, 3, 4].map((lvl) => (
                            <span
                              key={lvl}
                              className={`h-1 flex-1 rounded-full ${
                                pwStrength.score >= lvl
                                  ? pwStrength.score >= 3
                                    ? 'bg-blue-700 dark:bg-violet-500'
                                    : 'bg-amber-500'
                                  : 'bg-slate-200 dark:bg-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={busy || remainingLockSec > 0}
                  className="w-full py-3 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[46px]"
                >
                  {busy
                    ? t.loading
                    : regMethod === 'phone' && regConfirmation
                      ? t.verifyCode
                      : t.sendConfirmationCode}
                </button>
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Vous pourrez ajouter une photo de profil juste après la création de votre compte.
                </p>
              </form>

              <p className="mt-4 text-center text-xs text-slate-600 dark:text-slate-400">
                {t.alreadyHaveAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setScreen('login');
                    setError('');
                    setInfoNotice('');
                  }}
                  className="font-semibold text-blue-800 dark:text-violet-400 hover:underline"
                >
                  {t.signIn}
                </button>
              </p>
            </div>
          )}

          {screen === 'forgot' && (
            <div className="animate-sow-in">
              <h2 className="font-display font-bold text-2xl text-slate-950 dark:text-white mb-1.5">
                {t.resetPassword}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">
                {t.email}
              </p>
              {error && (
                <p role="alert" className="mb-4 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl p-3">
                  {error}
                </p>
              )}
              {infoNotice && (
                <div className="mb-4 text-xs text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-violet-300" />
                  <span>{infoNotice}</span>
                </div>
              )}
              <form onSubmit={handleForgot} className="space-y-4">
                <input
                  type="email"
                  required
                  aria-label={t.email}
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="votre@email.com"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold min-h-[46px]"
                >
                  {busy ? t.loading : t.sendResetLink}
                </button>
              </form>
              <button
                type="button"
                onClick={() => setScreen('login')}
                className="mt-5 w-full text-center text-xs font-semibold text-blue-800 dark:text-violet-400 hover:underline"
              >
                {t.backToLogin}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface VerifyEmailViewProps {
  user: User;
  t: Translations;
  onVerified: () => void;
  onLogout: () => void;
}

export const VerifyEmailView: React.FC<VerifyEmailViewProps> = ({ user, t, onVerified, onLogout }) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const handleResend = async () => {
    setBusy(true);
    try {
      await sendEmailVerification(user);
      setMessage('Nouveau lien de confirmation envoyé.');
    } catch {
      setMessage('Veuillez patienter avant de renvoyer un e-mail.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = async () => {
    setBusy(true);
    await user.reload();
    if (user.emailVerified) {
      onVerified();
    } else {
      setMessage("Votre adresse n'est pas encore confirmée. Ouvrez le lien reçu par e-mail.");
    }
    setBusy(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center sow-app-bg p-6">
      <div className="max-w-md w-full bg-white/90 dark:bg-[#0f1730]/90 backdrop-blur-md border border-indigo-200 dark:border-indigo-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="flex justify-center mb-5">
          <SowChatLogo size={48} />
        </div>
        <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white mb-2">
          {t.verifyAccountTitle}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-2">{t.verifyAccountBody}</p>
        <p className="text-xs font-mono text-blue-800 dark:text-violet-300 mb-6">{user.email}</p>
        {message && <p className="text-xs text-slate-700 dark:text-slate-300 mb-4">{message}</p>}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleCheck}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 min-h-[46px]"
          >
            <Check className="w-4 h-4" />
            {t.iVerifiedRefresh}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="w-full py-2.5 rounded-xl border border-indigo-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            {t.resendVerification}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            {t.logout}
          </button>
        </div>
      </div>
    </div>
  );
};
