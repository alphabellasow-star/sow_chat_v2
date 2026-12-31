export interface CountryInfo {
  code: string;
  name: string;
  dial: string;
  flag: string;
}

const RAW_COUNTRIES: CountryInfo[] = [
  { code: 'AF', name: 'Afghanistan', dial: '+93', flag: 'AF' },
  { code: 'ZA', name: 'Afrique du Sud', dial: '+27', flag: 'ZA' },
  { code: 'AL', name: 'Albanie', dial: '+355', flag: 'AL' },
  { code: 'DZ', name: 'Algérie', dial: '+213', flag: 'DZ' },
  { code: 'DE', name: 'Allemagne', dial: '+49', flag: 'DE' },
  { code: 'AD', name: 'Andorre', dial: '+376', flag: 'AD' },
  { code: 'AO', name: 'Angola', dial: '+244', flag: 'AO' },
  { code: 'AI', name: 'Anguilla', dial: '+1264', flag: 'AI' },
  { code: 'AG', name: 'Antigua-et-Barbuda', dial: '+1268', flag: 'AG' },
  { code: 'SA', name: 'Arabie saoudite', dial: '+966', flag: 'SA' },
  { code: 'AR', name: 'Argentine', dial: '+54', flag: 'AR' },
  { code: 'AM', name: 'Arménie', dial: '+374', flag: 'AM' },
  { code: 'AW', name: 'Aruba', dial: '+297', flag: 'AW' },
  { code: 'AU', name: 'Australie', dial: '+61', flag: 'AU' },
  { code: 'AT', name: 'Autriche', dial: '+43', flag: 'AT' },
  { code: 'AZ', name: 'Azerbaïdjan', dial: '+994', flag: 'AZ' },
  { code: 'BS', name: 'Bahamas', dial: '+1242', flag: 'BS' },
  { code: 'BH', name: 'Bahreïn', dial: '+973', flag: 'BH' },
  { code: 'BD', name: 'Bangladesh', dial: '+880', flag: 'BD' },
  { code: 'BB', name: 'Barbade', dial: '+1246', flag: 'BB' },
  { code: 'BE', name: 'Belgique', dial: '+32', flag: 'BE' },
  { code: 'BZ', name: 'Belize', dial: '+501', flag: 'BZ' },
  { code: 'BJ', name: 'Bénin', dial: '+229', flag: 'BJ' },
  { code: 'BM', name: 'Bermudes', dial: '+1441', flag: 'BM' },
  { code: 'BT', name: 'Bhoutan', dial: '+975', flag: 'BT' },
  { code: 'BY', name: 'Biélorussie', dial: '+375', flag: 'BY' },
  { code: 'BO', name: 'Bolivie', dial: '+591', flag: 'BO' },
  { code: 'BA', name: 'Bosnie-Herzégovine', dial: '+387', flag: 'BA' },
  { code: 'BW', name: 'Botswana', dial: '+267', flag: 'BW' },
  { code: 'BR', name: 'Brésil', dial: '+55', flag: 'BR' },
  { code: 'BN', name: 'Brunei', dial: '+673', flag: 'BN' },
  { code: 'BG', name: 'Bulgarie', dial: '+359', flag: 'BG' },
  { code: 'BF', name: 'Burkina Faso', dial: '+226', flag: 'BF' },
  { code: 'BI', name: 'Burundi', dial: '+257', flag: 'BI' },
  { code: 'KH', name: 'Cambodge', dial: '+855', flag: 'KH' },
  { code: 'CM', name: 'Cameroun', dial: '+237', flag: 'CM' },
  { code: 'CA', name: 'Canada', dial: '+1', flag: 'CA' },
  { code: 'CV', name: 'Cap-Vert', dial: '+238', flag: 'CV' },
  { code: 'CL', name: 'Chili', dial: '+56', flag: 'CL' },
  { code: 'CN', name: 'Chine', dial: '+86', flag: 'CN' },
  { code: 'CY', name: 'Chypre', dial: '+357', flag: 'CY' },
  { code: 'CO', name: 'Colombie', dial: '+57', flag: 'CO' },
  { code: 'KM', name: 'Comores', dial: '+269', flag: 'KM' },
  { code: 'CG', name: 'Congo-Brazzaville', dial: '+242', flag: 'CG' },
  { code: 'CD', name: 'RD Congo', dial: '+243', flag: 'CD' },
  { code: 'KP', name: 'Corée du Nord', dial: '+850', flag: 'KP' },
  { code: 'KR', name: 'Corée du Sud', dial: '+82', flag: 'KR' },
  { code: 'CR', name: 'Costa Rica', dial: '+506', flag: 'CR' },
  { code: 'CI', name: "Côte d'Ivoire", dial: '+225', flag: 'CI' },
  { code: 'HR', name: 'Croatie', dial: '+385', flag: 'HR' },
  { code: 'CU', name: 'Cuba', dial: '+53', flag: 'CU' },
  { code: 'CW', name: 'Curaçao', dial: '+599', flag: 'CW' },
  { code: 'DK', name: 'Danemark', dial: '+45', flag: 'DK' },
  { code: 'DJ', name: 'Djibouti', dial: '+253', flag: 'DJ' },
  { code: 'DM', name: 'Dominique', dial: '+1767', flag: 'DM' },
  { code: 'EG', name: 'Égypte', dial: '+20', flag: 'EG' },
  { code: 'SV', name: 'El Salvador', dial: '+503', flag: 'SV' },
  { code: 'AE', name: 'Émirats arabes unis', dial: '+971', flag: 'AE' },
  { code: 'EC', name: 'Équateur', dial: '+593', flag: 'EC' },
  { code: 'ER', name: 'Érythrée', dial: '+291', flag: 'ER' },
  { code: 'ES', name: 'Espagne', dial: '+34', flag: 'ES' },
  { code: 'EE', name: 'Estonie', dial: '+372', flag: 'EE' },
  { code: 'SZ', name: 'Eswatini', dial: '+268', flag: 'SZ' },
  { code: 'US', name: 'États-Unis', dial: '+1', flag: 'US' },
  { code: 'ET', name: 'Éthiopie', dial: '+251', flag: 'ET' },
  { code: 'FJ', name: 'Fidji', dial: '+679', flag: 'FJ' },
  { code: 'FI', name: 'Finlande', dial: '+358', flag: 'FI' },
  { code: 'FR', name: 'France', dial: '+33', flag: 'FR' },
  { code: 'GA', name: 'Gabon', dial: '+241', flag: 'GA' },
  { code: 'GM', name: 'Gambie', dial: '+220', flag: 'GM' },
  { code: 'GE', name: 'Géorgie', dial: '+995', flag: 'GE' },
  { code: 'GH', name: 'Ghana', dial: '+233', flag: 'GH' },
  { code: 'GI', name: 'Gibraltar', dial: '+350', flag: 'GI' },
  { code: 'GR', name: 'Grèce', dial: '+30', flag: 'GR' },
  { code: 'GD', name: 'Grenade', dial: '+1473', flag: 'GD' },
  { code: 'GL', name: 'Groenland', dial: '+299', flag: 'GL' },
  { code: 'GP', name: 'Guadeloupe', dial: '+590', flag: 'GP' },
  { code: 'GU', name: 'Guam', dial: '+1671', flag: 'GU' },
  { code: 'GT', name: 'Guatemala', dial: '+502', flag: 'GT' },
  { code: 'GN', name: 'Guinée', dial: '+224', flag: 'GN' },
  { code: 'GQ', name: 'Guinée équatoriale', dial: '+240', flag: 'GQ' },
  { code: 'GW', name: 'Guinée-Bissau', dial: '+245', flag: 'GW' },
  { code: 'GY', name: 'Guyana', dial: '+592', flag: 'GY' },
  { code: 'GF', name: 'Guyane française', dial: '+594', flag: 'GF' },
  { code: 'HT', name: 'Haïti', dial: '+509', flag: 'HT' },
  { code: 'HN', name: 'Honduras', dial: '+504', flag: 'HN' },
  { code: 'HK', name: 'Hong Kong', dial: '+852', flag: 'HK' },
  { code: 'HU', name: 'Hongrie', dial: '+36', flag: 'HU' },
  { code: 'KY', name: 'Îles Caïmans', dial: '+1345', flag: 'KY' },
  { code: 'CK', name: 'Îles Cook', dial: '+682', flag: 'CK' },
  { code: 'FO', name: 'Îles Féroé', dial: '+298', flag: 'FO' },
  { code: 'FK', name: 'Îles Malouines', dial: '+500', flag: 'FK' },
  { code: 'MH', name: 'Îles Marshall', dial: '+692', flag: 'MH' },
  { code: 'SB', name: 'Îles Salomon', dial: '+677', flag: 'SB' },
  { code: 'TC', name: 'Îles Turques-et-Caïques', dial: '+1649', flag: 'TC' },
  { code: 'VG', name: 'Îles Vierges britanniques', dial: '+1284', flag: 'VG' },
  { code: 'VI', name: 'Îles Vierges des États-Unis', dial: '+1340', flag: 'VI' },
  { code: 'IN', name: 'Inde', dial: '+91', flag: 'IN' },
  { code: 'ID', name: 'Indonésie', dial: '+62', flag: 'ID' },
  { code: 'IQ', name: 'Irak', dial: '+964', flag: 'IQ' },
  { code: 'IR', name: 'Iran', dial: '+98', flag: 'IR' },
  { code: 'IE', name: 'Irlande', dial: '+353', flag: 'IE' },
  { code: 'IS', name: 'Islande', dial: '+354', flag: 'IS' },
  { code: 'IL', name: 'Israël', dial: '+972', flag: 'IL' },
  { code: 'IT', name: 'Italie', dial: '+39', flag: 'IT' },
  { code: 'JM', name: 'Jamaïque', dial: '+1876', flag: 'JM' },
  { code: 'JP', name: 'Japon', dial: '+81', flag: 'JP' },
  { code: 'JO', name: 'Jordanie', dial: '+962', flag: 'JO' },
  { code: 'KZ', name: 'Kazakhstan', dial: '+7', flag: 'KZ' },
  { code: 'KE', name: 'Kenya', dial: '+254', flag: 'KE' },
  { code: 'KG', name: 'Kirghizistan', dial: '+996', flag: 'KG' },
  { code: 'KI', name: 'Kiribati', dial: '+686', flag: 'KI' },
  { code: 'XK', name: 'Kosovo', dial: '+383', flag: 'XK' },
  { code: 'KW', name: 'Koweït', dial: '+965', flag: 'KW' },
  { code: 'LA', name: 'Laos', dial: '+856', flag: 'LA' },
  { code: 'LS', name: 'Lesotho', dial: '+266', flag: 'LS' },
  { code: 'LV', name: 'Lettonie', dial: '+371', flag: 'LV' },
  { code: 'LB', name: 'Liban', dial: '+961', flag: 'LB' },
  { code: 'LR', name: 'Libéria', dial: '+231', flag: 'LR' },
  { code: 'LY', name: 'Libye', dial: '+218', flag: 'LY' },
  { code: 'LI', name: 'Liechtenstein', dial: '+423', flag: 'LI' },
  { code: 'LT', name: 'Lituanie', dial: '+370', flag: 'LT' },
  { code: 'LU', name: 'Luxembourg', dial: '+352', flag: 'LU' },
  { code: 'MO', name: 'Macao', dial: '+853', flag: 'MO' },
  { code: 'MK', name: 'Macédoine du Nord', dial: '+389', flag: 'MK' },
  { code: 'MG', name: 'Madagascar', dial: '+261', flag: 'MG' },
  { code: 'MY', name: 'Malaisie', dial: '+60', flag: 'MY' },
  { code: 'MW', name: 'Malawi', dial: '+265', flag: 'MW' },
  { code: 'MV', name: 'Maldives', dial: '+960', flag: 'MV' },
  { code: 'ML', name: 'Mali', dial: '+223', flag: 'ML' },
  { code: 'MT', name: 'Malte', dial: '+356', flag: 'MT' },
  { code: 'MA', name: 'Maroc', dial: '+212', flag: 'MA' },
  { code: 'MQ', name: 'Martinique', dial: '+596', flag: 'MQ' },
  { code: 'MU', name: 'Maurice', dial: '+230', flag: 'MU' },
  { code: 'MR', name: 'Mauritanie', dial: '+222', flag: 'MR' },
  { code: 'YT', name: 'Mayotte', dial: '+262', flag: 'YT' },
  { code: 'MX', name: 'Mexique', dial: '+52', flag: 'MX' },
  { code: 'FM', name: 'Micronésie', dial: '+691', flag: 'FM' },
  { code: 'MD', name: 'Moldavie', dial: '+373', flag: 'MD' },
  { code: 'MC', name: 'Monaco', dial: '+377', flag: 'MC' },
  { code: 'MN', name: 'Mongolie', dial: '+976', flag: 'MN' },
  { code: 'ME', name: 'Monténégro', dial: '+382', flag: 'ME' },
  { code: 'MS', name: 'Montserrat', dial: '+1664', flag: 'MS' },
  { code: 'MZ', name: 'Mozambique', dial: '+258', flag: 'MZ' },
  { code: 'MM', name: 'Myanmar', dial: '+95', flag: 'MM' },
  { code: 'NA', name: 'Namibie', dial: '+264', flag: 'NA' },
  { code: 'NR', name: 'Nauru', dial: '+674', flag: 'NR' },
  { code: 'NP', name: 'Népal', dial: '+977', flag: 'NP' },
  { code: 'NI', name: 'Nicaragua', dial: '+505', flag: 'NI' },
  { code: 'NE', name: 'Niger', dial: '+227', flag: 'NE' },
  { code: 'NG', name: 'Nigeria', dial: '+234', flag: 'NG' },
  { code: 'NU', name: 'Niue', dial: '+683', flag: 'NU' },
  { code: 'NO', name: 'Norvège', dial: '+47', flag: 'NO' },
  { code: 'NC', name: 'Nouvelle-Calédonie', dial: '+687', flag: 'NC' },
  { code: 'NZ', name: 'Nouvelle-Zélande', dial: '+64', flag: 'NZ' },
  { code: 'OM', name: 'Oman', dial: '+968', flag: 'OM' },
  { code: 'UG', name: 'Ouganda', dial: '+256', flag: 'UG' },
  { code: 'UZ', name: 'Ouzbékistan', dial: '+998', flag: 'UZ' },
  { code: 'PK', name: 'Pakistan', dial: '+92', flag: 'PK' },
  { code: 'PW', name: 'Palaos', dial: '+680', flag: 'PW' },
  { code: 'PS', name: 'Palestine', dial: '+970', flag: 'PS' },
  { code: 'PA', name: 'Panama', dial: '+507', flag: 'PA' },
  { code: 'PG', name: 'Papouasie-Nouvelle-Guinée', dial: '+675', flag: 'PG' },
  { code: 'PY', name: 'Paraguay', dial: '+595', flag: 'PY' },
  { code: 'NL', name: 'Pays-Bas', dial: '+31', flag: 'NL' },
  { code: 'PE', name: 'Pérou', dial: '+51', flag: 'PE' },
  { code: 'PH', name: 'Philippines', dial: '+63', flag: 'PH' },
  { code: 'PL', name: 'Pologne', dial: '+48', flag: 'PL' },
  { code: 'PF', name: 'Polynésie française', dial: '+689', flag: 'PF' },
  { code: 'PR', name: 'Porto Rico', dial: '+1787', flag: 'PR' },
  { code: 'PT', name: 'Portugal', dial: '+351', flag: 'PT' },
  { code: 'QA', name: 'Qatar', dial: '+974', flag: 'QA' },
  { code: 'CF', name: 'République centrafricaine', dial: '+236', flag: 'CF' },
  { code: 'DO', name: 'République dominicaine', dial: '+1809', flag: 'DO' },
  { code: 'CZ', name: 'République tchèque', dial: '+420', flag: 'CZ' },
  { code: 'RE', name: 'La Réunion', dial: '+262', flag: 'RE' },
  { code: 'RO', name: 'Roumanie', dial: '+40', flag: 'RO' },
  { code: 'GB', name: 'Royaume-Uni', dial: '+44', flag: 'GB' },
  { code: 'RU', name: 'Russie', dial: '+7', flag: 'RU' },
  { code: 'RW', name: 'Rwanda', dial: '+250', flag: 'RW' },
  { code: 'KN', name: 'Saint-Christophe-et-Niévès', dial: '+1869', flag: 'KN' },
  { code: 'SM', name: 'Saint-Marin', dial: '+378', flag: 'SM' },
  { code: 'PM', name: 'Saint-Pierre-et-Miquelon', dial: '+508', flag: 'PM' },
  { code: 'VC', name: 'Saint-Vincent-et-les-Grenadines', dial: '+1784', flag: 'VC' },
  { code: 'LC', name: 'Sainte-Lucie', dial: '+1758', flag: 'LC' },
  { code: 'WS', name: 'Samoa', dial: '+685', flag: 'WS' },
  { code: 'AS', name: 'Samoa américaines', dial: '+1684', flag: 'AS' },
  { code: 'ST', name: 'Sao Tomé-et-Principe', dial: '+239', flag: 'ST' },
  { code: 'SN', name: 'Sénégal', dial: '+221', flag: 'SN' },
  { code: 'RS', name: 'Serbie', dial: '+381', flag: 'RS' },
  { code: 'SC', name: 'Seychelles', dial: '+248', flag: 'SC' },
  { code: 'SL', name: 'Sierra Leone', dial: '+232', flag: 'SL' },
  { code: 'SG', name: 'Singapour', dial: '+65', flag: 'SG' },
  { code: 'SK', name: 'Slovaquie', dial: '+421', flag: 'SK' },
  { code: 'SI', name: 'Slovénie', dial: '+386', flag: 'SI' },
  { code: 'SO', name: 'Somalie', dial: '+252', flag: 'SO' },
  { code: 'SD', name: 'Soudan', dial: '+249', flag: 'SD' },
  { code: 'SS', name: 'Soudan du Sud', dial: '+211', flag: 'SS' },
  { code: 'LK', name: 'Sri Lanka', dial: '+94', flag: 'LK' },
  { code: 'SE', name: 'Suède', dial: '+46', flag: 'SE' },
  { code: 'CH', name: 'Suisse', dial: '+41', flag: 'CH' },
  { code: 'SR', name: 'Suriname', dial: '+597', flag: 'SR' },
  { code: 'SY', name: 'Syrie', dial: '+963', flag: 'SY' },
  { code: 'TJ', name: 'Tadjikistan', dial: '+992', flag: 'TJ' },
  { code: 'TW', name: 'Taïwan', dial: '+886', flag: 'TW' },
  { code: 'TZ', name: 'Tanzanie', dial: '+255', flag: 'TZ' },
  { code: 'TD', name: 'Tchad', dial: '+235', flag: 'TD' },
  { code: 'TH', name: 'Thaïlande', dial: '+66', flag: 'TH' },
  { code: 'TL', name: 'Timor oriental', dial: '+670', flag: 'TL' },
  { code: 'TG', name: 'Togo', dial: '+228', flag: 'TG' },
  { code: 'TO', name: 'Tonga', dial: '+676', flag: 'TO' },
  { code: 'TT', name: 'Trinité-et-Tobago', dial: '+1868', flag: 'TT' },
  { code: 'TN', name: 'Tunisie', dial: '+216', flag: 'TN' },
  { code: 'TM', name: 'Turkménistan', dial: '+993', flag: 'TM' },
  { code: 'TR', name: 'Turquie', dial: '+90', flag: 'TR' },
  { code: 'TV', name: 'Tuvalu', dial: '+688', flag: 'TV' },
  { code: 'UA', name: 'Ukraine', dial: '+380', flag: 'UA' },
  { code: 'UY', name: 'Uruguay', dial: '+598', flag: 'UY' },
  { code: 'VU', name: 'Vanuatu', dial: '+678', flag: 'VU' },
  { code: 'VA', name: 'Vatican', dial: '+379', flag: 'VA' },
  { code: 'VE', name: 'Venezuela', dial: '+58', flag: 'VE' },
  { code: 'VN', name: 'Viêt Nam', dial: '+84', flag: 'VN' },
  { code: 'WF', name: 'Wallis-et-Futuna', dial: '+681', flag: 'WF' },
  { code: 'YE', name: 'Yémen', dial: '+967', flag: 'YE' },
  { code: 'ZM', name: 'Zambie', dial: '+260', flag: 'ZM' },
  { code: 'ZW', name: 'Zimbabwe', dial: '+263', flag: 'ZW' },
];

// Keep Guinée (+224) first as default, then all remaining countries sorted alphabetically in French.
const guineaEntry = RAW_COUNTRIES.find((c) => c.code === 'GN')!;
const otherEntries = RAW_COUNTRIES.filter((c) => c.code !== 'GN').sort((a, b) =>
  a.name.localeCompare(b.name, 'fr')
);

export const COUNTRIES: CountryInfo[] = [guineaEntry, ...otherEntries];

// Longest dial codes first so e.g. +1242 / +224 match before +1 / +2.
const COUNTRIES_BY_DIAL_DESC = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);

export function findCountryByName(name?: string): CountryInfo | undefined {
  if (!name) return undefined;
  const target = name.trim().toLowerCase();
  return COUNTRIES.find((c) => c.name.toLowerCase() === target);
}

export function findCountryByCode(code?: string): CountryInfo | undefined {
  if (!code) return undefined;
  const target = code.trim().toUpperCase();
  return COUNTRIES.find((c) => c.code === target);
}

export function detectCountryFromPhone(phone?: string): CountryInfo | undefined {
  if (!phone) return undefined;
  const compact = phone.replace(/[\s\-()]/g, '');
  if (!compact.startsWith('+')) return undefined;
  return COUNTRIES_BY_DIAL_DESC.find((c) => compact.startsWith(c.dial));
}

export function stripDialCode(phone: string, dialCode?: string): string {
  const compact = phone.replace(/[\s\-()]/g, '');
  if (dialCode) {
    const cleanDial = '+' + dialCode.replace(/\D/g, '');
    if (compact.startsWith(cleanDial)) {
      return compact.slice(cleanDial.length).replace(/\D/g, '');
    }
    const bareDial = cleanDial.slice(1);
    if (compact.startsWith(`00${bareDial}`)) {
      return compact.slice(2 + bareDial.length).replace(/\D/g, '');
    }
  }
  if (compact.startsWith('+')) {
    const matched = COUNTRIES_BY_DIAL_DESC.find((c) => compact.startsWith(c.dial));
    if (matched) {
      return compact.slice(matched.dial.length).replace(/\D/g, '');
    }
  }
  return compact.replace(/\D/g, '');
}

export function swapPhoneDialCode(
  currentPhone: string,
  nextDial: string,
  previousDial?: string
): string {
  const cleanNext = '+' + nextDial.replace(/\D/g, '');
  const localDigits = stripDialCode(currentPhone, previousDial);
  return localDigits ? `${cleanNext}${localDigits}` : cleanNext;
}
