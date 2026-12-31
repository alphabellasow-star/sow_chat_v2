export type ThreatType = 'safe' | 'virus' | 'hacker' | 'scam';
export type ThreatRiskLevel = 'safe' | 'warning' | 'danger';

export interface ThreatScanResult {
  riskLevel: ThreatRiskLevel;
  threatType: ThreatType;
  title: string;
  reasons: string[];
  stopActions: string[];
  matchedUrls: string[];
}

const URL_REGEX = /((?:https?:\/\/|javascript:|data:text\/html|vbscript:)[^\s<>"')]+)/gi;

const MALWARE_FILE_REGEX =
  /\b[\w\-./]+\.(exe|apk|bat|cmd|sh|vbs|scr|msi|ps1|dll|jar|com|hta)(?:$|[?#\s,])/i;

const DANGEROUS_SCHEME_REGEX = /(?:javascript:|data:text\/html|vbscript:|powershell\s+-|cmd\.exe\s+\/c|<script[\s>])/i;

const RAW_IP_URL_REGEX = /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:\/|\b)/i;

const CREDENTIAL_URL_TRICK_REGEX = /https?:\/\/[^/\s]+@[^\s]+|https?:\/\/(?:www\.)?xn--/i;

const SHORTENER_URL_REGEX =
  /https?:\/\/(?:bit\.ly|tinyurl\.com|cutt\.ly|shorturl\.at|is\.gd|rb\.gy|t\.co)\/[^\s]+/i;

const PHISHING_KEYWORDS_REGEX =
  /(?:v[eé]rifi(?:ez|er)\s+(?:votre|ton)\s+(?:compte|mot\s+de\s+passe|identifiant)|compte\s+(?:va\s+[eê]tre\s+|est\s+|sera\s+)?(?:suspendu|bloqu[eé]|ferm[eé])|cliquez?\s+(?:ici|vite|imm[eé]diatement)\s+(?:pour\s+)?(?:d[eé]bloquer|confirmer|r[eé]cup[eé]rer)|(?:mot\s+de\s+passe|identifiant|carte\s+bancaire|cvv|pin)\s*(?:requis|obligatoire|urgent)|pirat(?:er|age)|keylogger|phishing|hame[cç]onnage|stealer|trojan|ransomware)/i;

const OTP_THEFT_REGEX =
  /(?:(?:envoi(?:e|ez)?|donne(?:-?moi)?|partage(?:z)?|transmets?)(?:\s+(?:moi|vite|stp|maintenant|imm[eé]diatement)){0,3}\s+(?:le|ton|votre|ce)?\s*code(?:\s+(?:otp|sms|de\s+v[eé]rification|sowchat|whatsapp|[aà]\s*\d\s+chiffres))?|code\s+(?:otp|de\s+v[eé]rification|[aà]\s*\d\s+chiffres)\s+(?:re[cç]u|par\s+sms))/i;

const LOTTERY_SCAM_REGEX =
  /(?:f[eé]licitations[,!\s]+vous\s+avez\s+gagn[eé]|vous\s+[eê]tes\s+l['’]heureux\s+gagnant|loterie\s+officielle|h[eé]ritage\s+de\s+\d|frais\s+de\s+d[eé]blocage|doubl(?:er|e)\s+(?:ton|votre)\s+argent)/i;

const FINANCIAL_SCAM_URGENCY_REGEX =
  /(?:orange\s+money|wave|mtn\s+momo|western\s+union|transcash|pcs|carte\s+cadeau|usdt|bitcoin|crypto).*(?:urgent|frais|d[eé]bloquer|doubler|garanti\s*100%|envoi(?:e|ez)\s+vite)|(?:urgent|d[eé]bloquer|doubler|gain\s+rapide).*(?:orange\s+money|wave|mtn\s+momo|western\s+union|transcash|pcs|carte\s+cadeau)/i;

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items));
}

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX) || [];
  return dedupe(matches.map((u) => u.trim()));
}

export function scanTextForThreats(rawText: string): ThreatScanResult {
  const text = (rawText || '').trim();
  if (!text) {
    return {
      riskLevel: 'safe',
      threatType: 'safe',
      title: 'Aucun danger détecté',
      reasons: [],
      stopActions: [],
      matchedUrls: [],
    };
  }

  const matchedUrls = extractUrls(text);
  const reasons: string[] = [];
  let virusScore = 0;
  let hackerScore = 0;
  let scamScore = 0;

  if (DANGEROUS_SCHEME_REGEX.test(text)) {
    virusScore += 3;
    reasons.push('Code ou lien exécutable dangereux détecté (script / javascript).');
  }

  if (MALWARE_FILE_REGEX.test(text)) {
    virusScore += 3;
    reasons.push('Référence à un fichier exécutable ou installable à risque (.exe, .apk, .bat, .sh…).');
  }

  if (RAW_IP_URL_REGEX.test(text)) {
    hackerScore += 2;
    reasons.push('Lien pointant directement vers une adresse IP brute suspecte.');
  }

  if (CREDENTIAL_URL_TRICK_REGEX.test(text)) {
    hackerScore += 3;
    reasons.push('Lien trompeur détecté (masquage de domaine @ ou caractères punycode).');
  }

  if (PHISHING_KEYWORDS_REGEX.test(text)) {
    hackerScore += matchedUrls.length > 0 ? 3 : 2;
    reasons.push('Formulation typique de piratage ou vol d’identifiants (hameçonnage / faux avertissement).');
  }

  if (SHORTENER_URL_REGEX.test(text)) {
    hackerScore += 1;
    reasons.push('Lien raccourci masquant la destination réelle.');
  }

  if (OTP_THEFT_REGEX.test(text)) {
    scamScore += 3;
    reasons.push('Demande suspecte de code de vérification / OTP par SMS.');
  }

  if (LOTTERY_SCAM_REGEX.test(text)) {
    scamScore += 3;
    reasons.push('Promesse de gain, loterie ou déblocage financier suspect.');
  }

  if (FINANCIAL_SCAM_URGENCY_REGEX.test(text)) {
    scamScore += 3;
    reasons.push('Sollicitation financière urgente suspecte (arnaque au transfert ou faux investissement).');
  }

  const maxScore = Math.max(virusScore, hackerScore, scamScore);
  if (maxScore === 0) {
    return {
      riskLevel: 'safe',
      threatType: 'safe',
      title: 'Aucun danger détecté',
      reasons: [],
      stopActions: [],
      matchedUrls,
    };
  }

  let threatType: ThreatType = 'scam';
  if (virusScore >= hackerScore && virusScore >= scamScore) {
    threatType = 'virus';
  } else if (hackerScore >= scamScore) {
    threatType = 'hacker';
  }

  const riskLevel: ThreatRiskLevel = maxScore >= 2 ? 'danger' : 'warning';

  const titleByType: Record<Exclude<ThreatType, 'safe'>, string> = {
    virus: 'Risque de virus / fichier malveillant',
    hacker: 'Tentative probable de piratage / hameçonnage',
    scam: 'Risque élevé d’arnaque détecté',
  };

  const stopActionsByType: Record<Exclude<ThreatType, 'safe'>, string[]> = {
    virus: [
      'Ne téléchargez et n’ouvrez jamais ce fichier ou ce lien exécutable.',
      'Signalez immédiatement le message et bloquez l’expéditeur.',
      'Admin : suspendez le compte source et publiez une alerte préventive.',
    ],
    hacker: [
      'Ne cliquez sur aucun lien et ne saisissez jamais votre mot de passe.',
      'Signalez le message pour alerter l’équipe NEXILYA immédiatement.',
      'Si vous avez déjà cliqué, changez votre mot de passe tout de suite.',
    ],
    scam: [
      'Ne partagez jamais un code reçu par SMS/e-mail (OTP) et n’envoyez aucun argent.',
      'Bloquez le contact et signalez le message en un clic.',
      'Admin : suspendez l’auteur et diffusez un avertissement officiel NEXILYA.',
    ],
  };

  return {
    riskLevel,
    threatType,
    title: titleByType[threatType],
    reasons: dedupe(reasons),
    stopActions: stopActionsByType[threatType],
    matchedUrls,
  };
}

export function buildThreatAnalysisPrompt(rawContent: string, scan: ThreatScanResult, senderLabel?: string): string {
  const sourceLine = senderLabel ? `Expéditeur : ${senderLabel}\n` : '';
  const localSummary =
    scan.riskLevel === 'safe'
      ? 'Analyse locale rapide : aucun motif connu immédiat, vérifie quand même en profondeur.'
      : `Analyse locale rapide : ${scan.title} (${scan.reasons.join(' ')})`;

  return [
    `Analyse de sécurité urgente (virus, piratage ou arnaque) :`,
    sourceLine + `Contenu suspect :\n"""\n${rawContent.trim().slice(0, 1800)}\n"""`,
    localSummary,
    `Dis clairement s'il s'agit d'un virus, d'une tentative de piratage ou d'une arnaque, explique pourquoi, et donne les solutions rapides étape par étape pour stopper la menace immédiatement.`,
  ].join('\n\n');
}
