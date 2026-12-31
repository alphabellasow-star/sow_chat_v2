import type { SupportedLang } from '../types/sowchat';

export const LANGUAGE_LABELS: Record<SupportedLang, string> = {
  fr: 'Français',
  en: 'English',
  ar: 'العربية',
  es: 'Español',
  pt: 'Português',
};

export interface Translations {
  appName: string;
  slogan: string;
  altSlogan: string;
  creatorCredit: string;
  aboutDesc: string;
  getStarted: string;
  signIn: string;
  signUp: string;
  continueWithGoogle: string;
  email: string;
  password: string;
  fullName: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  username: string;
  phone: string;
  country: string;
  forgotPassword: string;
  resetPassword: string;
  sendResetLink: string;
  backToLogin: string;
  loginWithEmail: string;
  loginWithPhone: string;
  sendSmsCode: string;
  verifyCode: string;
  smsCode: string;
  createAccount: string;
  alreadyHaveAccount: string;
  noAccountYet: string;
  verifyAccountTitle: string;
  verifyAccountBody: string;
  resendVerification: string;
  iVerifiedRefresh: string;
  logout: string;
  chats: string;
  search: string;
  statuses: string;
  calls: string;
  notifications: string;
  settings: string;
  admin: string;
  profile: string;
  privacy: string;
  blockedUsers: string;
  reports: string;
  newChat: string;
  newGroup: string;
  searchPlaceholder: string;
  searchUsersPlaceholder: string;
  searchInChatPlaceholder: string;
  noConversations: string;
  noConversationsHint: string;
  noMessages: string;
  typeMessage: string;
  send: string;
  cancel: string;
  save: string;
  delete: string;
  edit: string;
  reply: string;
  forward: string;
  copy: string;
  copied: string;
  report: string;
  block: string;
  unblock: string;
  leaveGroup: string;
  groupInfo: string;
  groupName: string;
  groupDesc: string;
  createGroup: string;
  members: string;
  addMember: string;
  removeMember: string;
  promoteAdmin: string;
  adminOnlySend: string;
  adminOnlyBanner: string;
  typing: string;
  edited: string;
  deletedMessage: string;
  voiceMessage: string;
  recording: string;
  attachFile: string;
  download: string;
  audioCall: string;
  videoCall: string;
  callHistory: string;
  incoming: string;
  outgoing: string;
  missed: string;
  accept: string;
  decline: string;
  endCall: string;
  mute: string;
  camera: string;
  speaker: string;
  noCalls: string;
  myStatus: string;
  publishStatus: string;
  statusTextPlaceholder: string;
  noStatuses: string;
  views: string;
  visibilityEveryone: string;
  visibilityContacts: string;
  visibilityNobody: string;
  markAllRead: string;
  noNotifications: string;
  officialAnnouncements: string;
  bio: string;
  phoneVisibleLabel: string;
  emailPrivateNote: string;
  showReadReceipts: string;
  theme: string;
  lightTheme: string;
  darkTheme: string;
  language: string;
  helpSupport: string;
  termsOfUse: string;
  privacyPolicy: string;
  aboutSowChat: string;
  deleteAccount: string;
  deleteAccountConfirm: string;
  notifMessages: string;
  notifGroups: string;
  notifCalls: string;
  notifAnnouncements: string;
  noBlocked: string;
  noReports: string;
  submitReport: string;
  reportReason: string;
  reportDetails: string;
  adminDashboard: string;
  totalUsers: string;
  newUsers: string;
  activeUsers: string;
  totalGroups: string;
  totalReports: string;
  usersTab: string;
  reportsTab: string;
  announcementsTab: string;
  platformTab: string;
  suspend: string;
  reactivate: string;
  suspended: string;
  active: string;
  resolve: string;
  dismiss: string;
  newAnnouncement: string;
  publish: string;
  important: string;
  normal: string;
  maintenanceMode: string;
  allowRegistrations: string;
  supportEmail: string;
  rateLimited: string;
  authProviderHint: string;
  featureHighlights: {
    privateTitle: string;
    privateDesc: string;
    mediaTitle: string;
    mediaDesc: string;
    globalTitle: string;
    globalDesc: string;
  };
  back: string;
  close: string;
  loading: string;
  confirm: string;
  optional: string;
  selectMembers: string;
  registerWithPhone: string;
  registerWithEmail: string;
  sendConfirmationCode: string;
  membersOnSowChat: string;
  createGroupWith: string;
  contactInfo: string;
  closeGroup: string;
  closeGroupConfirm: string;
  groupClosedBanner: string;
  demoteAdmin: string;
  securityTab: string;
  securityAlerts: string;
  noSecurityAlerts: string;
  supportTab: string;
  sendHelpMessage: string;
  helpSubject: string;
  helpMessagePlaceholder: string;
  myTickets: string;
  noTickets: string;
  adminReply: string;
  replyTicket: string;
  markResolved: string;
  markReviewed: string;
  openAdminSpace: string;
  creatorStory: string;
  phoneOrEmailHint: string;
}

const fr: Translations = {
  appName: 'SowChat',
  slogan: '',
  altSlogan: "La communication n'a pas de frontières.",
  creatorCredit: 'Messagerie internationale sécurisée · Android, iPhone & Web',
  aboutDesc: 'Messagerie rapide, privée et fiable pour rester proche de vos contacts.',
  getStarted: 'Commencer',
  signIn: 'Se connecter',
  signUp: 'Créer un compte',
  continueWithGoogle: 'Continuer avec Google',
  email: 'Adresse e-mail',
  password: 'Mot de passe',
  fullName: 'Nom complet',
  firstName: 'Prénom',
  lastName: 'Nom',
  birthDate: 'Date de naissance',
  username: 'Pseudo unique',
  phone: 'Numéro de téléphone international',
  country: 'Pays',
  forgotPassword: 'Mot de passe oublié ?',
  resetPassword: 'Réinitialiser le mot de passe',
  sendResetLink: 'Envoyer le lien de réinitialisation',
  backToLogin: 'Retour à la connexion',
  loginWithEmail: 'E-mail & mot de passe',
  loginWithPhone: 'Téléphone & SMS',
  sendSmsCode: 'Recevoir le code SMS',
  verifyCode: 'Vérifier le code',
  smsCode: 'Code de vérification SMS',
  createAccount: 'Créer mon compte',
  alreadyHaveAccount: 'Déjà un compte ?',
  noAccountYet: 'Pas encore de compte ?',
  verifyAccountTitle: 'Vérifiez votre compte',
  verifyAccountBody: 'Un lien de vérification a été envoyé à votre adresse e-mail. Confirmez-le pour accéder pleinement à SowChat.',
  resendVerification: 'Renvoyer le lien',
  iVerifiedRefresh: "J'ai vérifié mon e-mail",
  logout: 'Déconnexion',
  chats: 'Discussions',
  search: 'Rechercher',
  statuses: 'Statuts',
  calls: 'Appels',
  notifications: 'Notifications',
  settings: 'Paramètres',
  admin: 'Administration',
  profile: 'Profil',
  privacy: 'Confidentialité',
  blockedUsers: 'Utilisateurs bloqués',
  reports: 'Signalements',
  newChat: 'Nouvelle discussion',
  newGroup: 'Nouveau groupe',
  searchPlaceholder: 'Rechercher une discussion...',
  searchUsersPlaceholder: 'Rechercher par nom ou numéro (+224...)',
  searchInChatPlaceholder: 'Rechercher dans la conversation...',
  noConversations: 'Aucune conversation',
  noConversationsHint: 'Sélectionnez un membre ci-dessous pour démarrer une discussion.',
  noMessages: 'Aucun message pour le moment. Dites bonjour !',
  typeMessage: 'Écrivez un message...',
  send: 'Envoyer',
  cancel: 'Annuler',
  save: 'Enregistrer',
  delete: 'Supprimer',
  edit: 'Modifier',
  reply: 'Répondre',
  forward: 'Transférer',
  copy: 'Copier',
  copied: 'Copié',
  report: 'Signaler',
  block: 'Bloquer',
  unblock: 'Débloquer',
  leaveGroup: 'Quitter le groupe',
  groupInfo: 'Infos du groupe',
  groupName: 'Nom du groupe',
  groupDesc: 'Description',
  createGroup: 'Créer le groupe',
  members: 'Membres',
  addMember: 'Ajouter un membre',
  removeMember: 'Retirer',
  promoteAdmin: 'Nommer admin',
  adminOnlySend: 'Envoi réservé aux administrateurs',
  adminOnlyBanner: 'Seuls les administrateurs peuvent envoyer des messages dans ce groupe.',
  typing: 'est en train d’écrire...',
  edited: 'modifié',
  deletedMessage: 'Ce message a été supprimé',
  voiceMessage: 'Message vocal',
  recording: 'Enregistrement',
  attachFile: 'Joindre un fichier',
  download: 'Télécharger',
  audioCall: 'Appel audio',
  videoCall: 'Appel vidéo',
  callHistory: 'Historique des appels',
  incoming: 'Entrant',
  outgoing: 'Sortant',
  missed: 'Manqué',
  accept: 'Accepter',
  decline: 'Refuser',
  endCall: 'Raccrocher',
  mute: 'Micro',
  camera: 'Caméra',
  speaker: 'Haut-parleur',
  noCalls: 'Aucun appel récent',
  myStatus: 'Mon statut',
  publishStatus: 'Publier un statut',
  statusTextPlaceholder: 'Partagez une nouvelle visible 24 heures...',
  noStatuses: 'Aucun statut actif pour le moment',
  views: 'vues',
  visibilityEveryone: 'Tout le monde',
  visibilityContacts: 'Mes contacts',
  visibilityNobody: 'Moi uniquement',
  markAllRead: 'Tout marquer comme lu',
  noNotifications: 'Aucune notification',
  officialAnnouncements: 'Annonces officielles',
  bio: 'Description personnelle',
  phoneVisibleLabel: 'Rendre mon numéro visible dans la recherche',
  emailPrivateNote: 'Votre adresse e-mail reste privée par défaut.',
  showReadReceipts: 'Confirmations de lecture',
  theme: 'Thème',
  lightTheme: 'Clair',
  darkTheme: 'Sombre',
  language: 'Langue',
  helpSupport: 'Aide et assistance',
  termsOfUse: "Conditions d'utilisation",
  privacyPolicy: 'Politique de confidentialité',
  aboutSowChat: 'À propos de SowChat',
  deleteAccount: 'Demander la suppression du compte',
  deleteAccountConfirm: 'Votre demande de suppression sera transmise à l’administrateur principal pour traitement définitif.',
  notifMessages: 'Nouveaux messages',
  notifGroups: 'Messages de groupe',
  notifCalls: 'Appels entrants',
  notifAnnouncements: 'Annonces officielles',
  noBlocked: 'Aucun utilisateur bloqué.',
  noReports: 'Aucun signalement enregistré.',
  submitReport: 'Envoyer le signalement',
  reportReason: 'Motif',
  reportDetails: 'Détails complémentaires',
  adminDashboard: 'Administration principale',
  totalUsers: 'Utilisateurs',
  newUsers: 'Inscrits (7j)',
  activeUsers: 'Actifs',
  totalGroups: 'Groupes',
  totalReports: 'Signalements',
  usersTab: 'Utilisateurs',
  reportsTab: 'Signalements',
  announcementsTab: 'Annonces',
  platformTab: 'Plateforme',
  suspend: 'Suspendre',
  reactivate: 'Réactiver',
  suspended: 'Suspendu',
  active: 'Actif',
  resolve: 'Classer résolu',
  dismiss: 'Ignorer',
  newAnnouncement: 'Nouvelle annonce',
  publish: 'Publier',
  important: 'Important',
  normal: 'Normal',
  maintenanceMode: 'Mode maintenance',
  allowRegistrations: 'Autoriser les inscriptions libres',
  supportEmail: 'E-mail d’assistance',
  rateLimited: 'Trop de tentatives. Patientez avant de réessayer.',
  authProviderHint: 'La connexion Google est prête immédiatement. Pour recevoir un code par SMS ou utiliser E-mail/Mot de passe, l’administrateur doit activer ces méthodes dans Firebase Console.',
  featureHighlights: {
    privateTitle: 'Discussions privées et groupes',
    privateDesc: 'Échangez en temps réel avec confirmations de lecture, réponses, transferts et administration de groupe.',
    mediaTitle: 'Messages vocaux et fichiers',
    mediaDesc: 'Enregistrez des notes vocales et partagez photos, PDF, Word, Excel ou texte en toute sécurité.',
    globalTitle: 'Pensée pour le monde entier',
    globalDesc: 'Indicatifs internationaux, 5 langues avec prise en charge arabe RTL, thèmes clair et sombre.',
  },
  back: 'Retour',
  close: 'Fermer',
  loading: 'Chargement...',
  confirm: 'Confirmer',
  optional: 'facultatif',
  selectMembers: 'Sélectionnez les membres',
  registerWithPhone: 'Téléphone (SMS)',
  registerWithEmail: 'Adresse e-mail',
  sendConfirmationCode: 'Envoyer le code de confirmation',
  membersOnSowChat: 'Membres sur SowChat',
  createGroupWith: 'Créer un groupe avec',
  contactInfo: 'Informations du contact',
  closeGroup: 'Fermer le groupe',
  closeGroupConfirm: 'Une fois fermé, plus aucun nouveau message ne pourra être envoyé dans ce groupe. L’historique restera consultable.',
  groupClosedBanner: 'Ce groupe a été fermé par un administrateur. Les nouveaux messages sont désactivés.',
  demoteAdmin: 'Retirer admin',
  securityTab: 'Sécurité',
  securityAlerts: 'Alertes virus & sécurité',
  noSecurityAlerts: 'Aucune alerte de sécurité détectée.',
  supportTab: 'Support',
  sendHelpMessage: 'Envoyer au responsable SowChat',
  helpSubject: 'Objet de la demande',
  helpMessagePlaceholder: 'Décrivez votre problème en détail afin que le support puisse vous aider rapidement...',
  myTickets: 'Mes demandes d’aide',
  noTickets: 'Vous n’avez envoyé aucune demande pour le moment.',
  adminReply: 'Réponse de l’administrateur',
  replyTicket: 'Répondre',
  markResolved: 'Marquer résolu',
  markReviewed: 'Marquer vu',
  openAdminSpace: 'Ouvrir l’espace d’administration',
  creatorStory: 'Messagerie rapide, simple et fiable pour rester proche de ceux qui comptent, partout dans le monde.',
  phoneOrEmailHint: 'Choisissez SMS ou E-mail pour recevoir automatiquement votre code de confirmation.',
};

const en: Translations = {
  ...fr,
  slogan: '',
  altSlogan: 'Communication has no borders.',
  creatorCredit: 'Secure international messaging · Android, iPhone & Web',
  aboutDesc: 'Fast, private, and reliable messaging to stay close to your contacts.',
  getStarted: 'Get started',
  signIn: 'Sign in',
  signUp: 'Create account',
  continueWithGoogle: 'Continue with Google',
  email: 'Email address',
  password: 'Password',
  fullName: 'Full name',
  firstName: 'First name',
  lastName: 'Last name',
  birthDate: 'Date of birth',
  username: 'Unique username',
  phone: 'International phone number',
  country: 'Country',
  forgotPassword: 'Forgot password?',
  resetPassword: 'Reset password',
  sendResetLink: 'Send reset link',
  backToLogin: 'Back to sign in',
  loginWithEmail: 'Email & password',
  loginWithPhone: 'Phone & SMS',
  sendSmsCode: 'Send SMS code',
  verifyCode: 'Verify code',
  smsCode: 'SMS verification code',
  createAccount: 'Create my account',
  alreadyHaveAccount: 'Already have an account?',
  noAccountYet: 'No account yet?',
  verifyAccountTitle: 'Verify your account',
  verifyAccountBody: 'A verification link has been sent to your email address. Confirm it to unlock SowChat.',
  resendVerification: 'Resend link',
  iVerifiedRefresh: 'I verified my email',
  logout: 'Sign out',
  chats: 'Chats',
  search: 'Search',
  statuses: 'Statuses',
  calls: 'Calls',
  notifications: 'Notifications',
  settings: 'Settings',
  admin: 'Admin',
  profile: 'Profile',
  privacy: 'Privacy',
  blockedUsers: 'Blocked users',
  reports: 'Reports',
  newChat: 'New chat',
  newGroup: 'New group',
  searchPlaceholder: 'Search conversations...',
  searchUsersPlaceholder: 'Username or phone with code (+224...)',
  searchInChatPlaceholder: 'Search in conversation...',
  noConversations: 'No conversations yet',
  noConversationsHint: 'Search for a contact or create a group to start messaging.',
  noMessages: 'No messages yet. Say hello!',
  typeMessage: 'Write a message...',
  send: 'Send',
  cancel: 'Cancel',
  save: 'Save',
  delete: 'Delete',
  edit: 'Edit',
  reply: 'Reply',
  forward: 'Forward',
  copy: 'Copy',
  copied: 'Copied',
  report: 'Report',
  block: 'Block',
  unblock: 'Unblock',
  leaveGroup: 'Leave group',
  groupInfo: 'Group info',
  groupName: 'Group name',
  groupDesc: 'Description',
  createGroup: 'Create group',
  members: 'Members',
  addMember: 'Add member',
  removeMember: 'Remove',
  promoteAdmin: 'Make admin',
  adminOnlySend: 'Only admins can send messages',
  adminOnlyBanner: 'Only administrators can send messages in this group.',
  typing: 'is typing...',
  edited: 'edited',
  deletedMessage: 'This message was deleted',
  voiceMessage: 'Voice message',
  recording: 'Recording',
  attachFile: 'Attach file',
  download: 'Download',
  audioCall: 'Audio call',
  videoCall: 'Video call',
  callHistory: 'Call history',
  incoming: 'Incoming',
  outgoing: 'Outgoing',
  missed: 'Missed',
  accept: 'Accept',
  decline: 'Decline',
  endCall: 'End call',
  mute: 'Mute',
  camera: 'Camera',
  speaker: 'Speaker',
  noCalls: 'No recent calls',
  myStatus: 'My status',
  publishStatus: 'Post status',
  statusTextPlaceholder: 'Share an update visible for 24 hours...',
  noStatuses: 'No active statuses right now',
  views: 'views',
  visibilityEveryone: 'Everyone',
  visibilityContacts: 'Contacts',
  visibilityNobody: 'Only me',
  markAllRead: 'Mark all read',
  noNotifications: 'No notifications',
  officialAnnouncements: 'Official announcements',
  bio: 'Bio',
  phoneVisibleLabel: 'Show my phone number in search',
  emailPrivateNote: 'Your email address stays private by default.',
  showReadReceipts: 'Read receipts',
  theme: 'Theme',
  lightTheme: 'Light',
  darkTheme: 'Dark',
  language: 'Language',
  helpSupport: 'Help & support',
  termsOfUse: 'Terms of use',
  privacyPolicy: 'Privacy policy',
  aboutSowChat: 'About SowChat',
  deleteAccount: 'Request account deletion',
  deleteAccountConfirm: 'Your deletion request will be sent to the lead administrator.',
  notifMessages: 'New messages',
  notifGroups: 'Group messages',
  notifCalls: 'Incoming calls',
  notifAnnouncements: 'Official announcements',
  noBlocked: 'No blocked users.',
  noReports: 'No reports submitted.',
  submitReport: 'Submit report',
  reportReason: 'Reason',
  reportDetails: 'Additional details',
  adminDashboard: 'Admin console',
  totalUsers: 'Users',
  newUsers: 'New (7d)',
  activeUsers: 'Active',
  totalGroups: 'Groups',
  totalReports: 'Reports',
  usersTab: 'Users',
  reportsTab: 'Reports',
  announcementsTab: 'Announcements',
  platformTab: 'Platform',
  suspend: 'Suspend',
  reactivate: 'Reactivate',
  suspended: 'Suspended',
  active: 'Active',
  resolve: 'Resolve',
  dismiss: 'Dismiss',
  newAnnouncement: 'New announcement',
  publish: 'Publish',
  important: 'Important',
  normal: 'Normal',
  maintenanceMode: 'Maintenance mode',
  allowRegistrations: 'Allow open registration',
  supportEmail: 'Support email',
  rateLimited: 'Too many attempts. Please wait before trying again.',
  authProviderHint: 'Google Sign-In works immediately. To receive SMS codes or use Email/Password, the administrator needs to enable these providers in Firebase Console.',
  featureHighlights: {
    privateTitle: 'Private chats & groups',
    privateDesc: 'Real-time conversations with read receipts, replies, forwarding, and group admin controls.',
    mediaTitle: 'Voice notes & files',
    mediaDesc: 'Record voice messages and safely share photos, PDF, Word, Excel, or text documents.',
    globalTitle: 'Built for the world',
    globalDesc: 'International dial codes, 5 languages including Arabic RTL, and light/dark themes.',
  },
  back: 'Back',
  close: 'Close',
  loading: 'Loading...',
  confirm: 'Confirm',
  optional: 'optional',
  selectMembers: 'Select members',
  registerWithPhone: 'Phone (SMS)',
  registerWithEmail: 'Email address',
  sendConfirmationCode: 'Send confirmation code',
  membersOnSowChat: 'Members on SowChat',
  createGroupWith: 'Create group with',
  contactInfo: 'Contact info',
  closeGroup: 'Close group',
  closeGroupConfirm: 'Once closed, no new messages can be sent in this group. History remains readable.',
  groupClosedBanner: 'This group was closed by an administrator. New messages are disabled.',
  demoteAdmin: 'Remove admin',
  securityTab: 'Security',
  securityAlerts: 'Virus & security alerts',
  noSecurityAlerts: 'No security alerts detected.',
  supportTab: 'Support',
  sendHelpMessage: 'Send to SowChat admin',
  helpSubject: 'Subject',
  helpMessagePlaceholder: 'Describe your issue so our support team can assist you quickly...',
  myTickets: 'My help requests',
  noTickets: 'You have not sent any requests yet.',
  adminReply: 'Administrator reply',
  replyTicket: 'Reply',
  markResolved: 'Mark resolved',
  markReviewed: 'Mark reviewed',
  openAdminSpace: 'Open Admin Console',
  creatorStory: 'Fast, simple, and reliable messaging to stay close to the people who matter, everywhere.',
  phoneOrEmailHint: 'Choose SMS or Email to receive your confirmation code automatically.',
};

const ar: Translations = {
  ...en,
  slogan: '',
  altSlogan: 'التواصل بلا حدود.',
  creatorCredit: 'مراسلة دولية آمنة · أندرويد وآيفون والويب',
  aboutDesc: 'تطبيق مراسلة سريع وخاص وموثوق للتواصل مع جهات اتصالك.',
  getStarted: 'ابدأ الآن',
  signIn: 'تسجيل الدخول',
  signUp: 'إنشاء حساب',
  continueWithGoogle: 'المتابعة باستخدام Google',
  email: 'البريد الإلكتروني',
  password: 'كلمة المرور',
  fullName: 'الاسم الكامل',
  username: 'اسم مستخدم فريد',
  phone: 'رقم الهاتف الدولي',
  country: 'الدولة',
  forgotPassword: 'هل نسيت كلمة المرور؟',
  resetPassword: 'إعادة تعيين كلمة المرور',
  sendResetLink: 'إرسال رابط إعادة التعيين',
  backToLogin: 'العودة إلى تسجيل الدخول',
  loginWithEmail: 'البريد الإلكتروني وكلمة المرور',
  loginWithPhone: 'الهاتف ورسالة SMS',
  chats: 'المحادثات',
  search: 'بحث',
  statuses: 'الحالات',
  calls: 'المكالمات',
  notifications: 'الإشعارات',
  settings: 'الإعدادات',
  admin: 'الإدارة',
  profile: 'الملف الشخصي',
  privacy: 'الخصوصية',
  blockedUsers: 'المحظورون',
  reports: 'البلاغات',
  newChat: 'محادثة جديدة',
  newGroup: 'مجموعة جديدة',
  searchPlaceholder: 'ابحث في المحادثات...',
  searchUsersPlaceholder: 'اسم المستخدم أو رقم الهاتف (+224...)',
  noConversations: 'لا توجد محادثات بعد',
  typeMessage: 'اكتب رسالة...',
  send: 'إرسال',
  cancel: 'إلغاء',
  save: 'حفظ',
  delete: 'حذف',
  edit: 'تعديل',
  reply: 'رد',
  forward: 'إعادة توجيه',
  copy: 'نسخ',
  copied: 'تم النسخ',
  report: 'إبلاغ',
  block: 'حظر',
  unblock: 'إلغاء الحظر',
  logout: 'تسجيل الخروج',
  theme: 'المظهر',
  lightTheme: 'فاتح',
  darkTheme: 'داكن',
  language: 'اللغة',
  audioCall: 'مكالمة صوتية',
  videoCall: 'مكالمة فيديو',
  voiceMessage: 'رسالة صوتية',
  officialAnnouncements: 'الإعلانات الرسمية',
  adminDashboard: 'لوحة الإدارة الرئيسية',
  back: 'رجوع',
  close: 'إغلاق',
};

const es: Translations = {
  ...en,
  slogan: '',
  altSlogan: 'La comunicación no tiene fronteras.',
  creatorCredit: 'Mensajería internacional segura · Android, iPhone y Web',
  aboutDesc: 'Mensajería rápida, privada y confiable para mantenerte cerca de tus contactos.',
  getStarted: 'Comenzar',
  signIn: 'Iniciar sesión',
  signUp: 'Crear cuenta',
  continueWithGoogle: 'Continuar con Google',
  email: 'Correo electrónico',
  password: 'Contraseña',
  fullName: 'Nombre completo',
  username: 'Nombre de usuario único',
  phone: 'Número internacional',
  country: 'País',
  forgotPassword: '¿Olvidaste tu contraseña?',
  chats: 'Chats',
  search: 'Buscar',
  statuses: 'Estados',
  calls: 'Llamadas',
  notifications: 'Notificaciones',
  settings: 'Ajustes',
  admin: 'Administración',
  profile: 'Perfil',
  privacy: 'Privacidad',
  blockedUsers: 'Bloqueados',
  reports: 'Denuncias',
  newChat: 'Nuevo chat',
  newGroup: 'Nuevo grupo',
  searchPlaceholder: 'Buscar conversaciones...',
  typeMessage: 'Escribe un mensaje...',
  send: 'Enviar',
  cancel: 'Cancelar',
  save: 'Guardar',
  delete: 'Eliminar',
  edit: 'Editar',
  reply: 'Responder',
  forward: 'Reenviar',
  copy: 'Copiar',
  copied: 'Copiado',
  report: 'Denunciar',
  block: 'Bloquear',
  unblock: 'Desbloquear',
  logout: 'Cerrar sesión',
  theme: 'Tema',
  lightTheme: 'Claro',
  darkTheme: 'Oscuro',
  language: 'Idioma',
  officialAnnouncements: 'Anuncios oficiales',
  back: 'Atrás',
  close: 'Cerrar',
};

const pt: Translations = {
  ...en,
  slogan: '',
  altSlogan: 'A comunicação não tem fronteiras.',
  creatorCredit: 'Mensagens internacionais seguras · Android, iPhone e Web',
  aboutDesc: 'Mensagens rápidas, privadas e confiáveis para ficar perto dos seus contatos.',
  getStarted: 'Começar',
  signIn: 'Entrar',
  signUp: 'Criar conta',
  continueWithGoogle: 'Continuar com o Google',
  email: 'E-mail',
  password: 'Senha',
  fullName: 'Nome completo',
  username: 'Nome de usuário único',
  phone: 'Telefone internacional',
  country: 'País',
  forgotPassword: 'Esqueceu a senha?',
  chats: 'Conversas',
  search: 'Pesquisar',
  statuses: 'Status',
  calls: 'Chamadas',
  notifications: 'Notificações',
  settings: 'Configurações',
  admin: 'Administração',
  profile: 'Perfil',
  privacy: 'Privacidade',
  blockedUsers: 'Bloqueados',
  reports: 'Denúncias',
  newChat: 'Nova conversa',
  newGroup: 'Novo grupo',
  searchPlaceholder: 'Pesquisar conversas...',
  typeMessage: 'Digite uma mensagem...',
  send: 'Enviar',
  cancel: 'Cancelar',
  save: 'Salvar',
  delete: 'Excluir',
  edit: 'Editar',
  reply: 'Responder',
  forward: 'Encaminhar',
  copy: 'Copiar',
  copied: 'Copiado',
  report: 'Denunciar',
  block: 'Bloquear',
  unblock: 'Desbloquear',
  logout: 'Sair',
  theme: 'Tema',
  lightTheme: 'Claro',
  darkTheme: 'Escuro',
  language: 'Idioma',
  officialAnnouncements: 'Anúncios oficiais',
  back: 'Voltar',
  close: 'Fechar',
};

export const TRANSLATIONS: Record<SupportedLang, Translations> = { fr, en, ar, es, pt };
