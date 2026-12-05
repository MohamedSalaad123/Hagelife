import type { CurrencyCode } from '../types/index.ts';

export interface CountryItem {
  dialCode: string;
  iso: string;
  name: string;
  defaultTimezone?: string;
  defaultCurrency?: CurrencyCode;
}

export const GLOBAL_COUNTRIES: CountryItem[] = [
  { dialCode: '+93', iso: 'AF', name: 'Afghanistan' },
  { dialCode: '+355', iso: 'AL', name: 'Albania' },
  { dialCode: '+213', iso: 'DZ', name: 'Algeria' },
  { dialCode: '+376', iso: 'AD', name: 'Andorra' },
  { dialCode: '+244', iso: 'AO', name: 'Angola' },
  { dialCode: '+1-268', iso: 'AG', name: 'Antigua and Barbuda' },
  { dialCode: '+54', iso: 'AR', name: 'Argentina' },
  { dialCode: '+374', iso: 'AM', name: 'Armenia' },
  { dialCode: '+61', iso: 'AU', name: 'Australia', defaultTimezone: 'Australia/Melbourne' },
  { dialCode: '+43', iso: 'AT', name: 'Austria', defaultCurrency: 'EUR' },
  { dialCode: '+994', iso: 'AZ', name: 'Azerbaijan' },
  { dialCode: '+1-242', iso: 'BS', name: 'Bahamas' },
  { dialCode: '+973', iso: 'BH', name: 'Bahrain' },
  { dialCode: '+880', iso: 'BD', name: 'Bangladesh' },
  { dialCode: '+1-246', iso: 'BB', name: 'Barbados' },
  { dialCode: '+375', iso: 'BY', name: 'Belarus' },
  { dialCode: '+32', iso: 'BE', name: 'Belgium', defaultCurrency: 'EUR' },
  { dialCode: '+501', iso: 'BZ', name: 'Belize' },
  { dialCode: '+229', iso: 'BJ', name: 'Benin' },
  { dialCode: '+975', iso: 'BT', name: 'Bhutan' },
  { dialCode: '+591', iso: 'BO', name: 'Bolivia' },
  { dialCode: '+387', iso: 'BA', name: 'Bosnia and Herzegovina' },
  { dialCode: '+267', iso: 'BW', name: 'Botswana' },
  { dialCode: '+55', iso: 'BR', name: 'Brazil' },
  { dialCode: '+673', iso: 'BN', name: 'Brunei' },
  { dialCode: '+359', iso: 'BG', name: 'Bulgaria' },
  { dialCode: '+226', iso: 'BF', name: 'Burkina Faso' },
  { dialCode: '+257', iso: 'BI', name: 'Burundi' },
  { dialCode: '+238', iso: 'CV', name: 'Cabo Verde' },
  { dialCode: '+855', iso: 'KH', name: 'Cambodia' },
  { dialCode: '+237', iso: 'CM', name: 'Cameroon' },
  { dialCode: '+1', iso: 'CA', name: 'Canada', defaultTimezone: 'America/Toronto' },
  { dialCode: '+236', iso: 'CF', name: 'Central African Republic' },
  { dialCode: '+235', iso: 'TD', name: 'Chad' },
  { dialCode: '+56', iso: 'CL', name: 'Chile' },
  { dialCode: '+86', iso: 'CN', name: 'China' },
  { dialCode: '+57', iso: 'CO', name: 'Colombia' },
  { dialCode: '+269', iso: 'KM', name: 'Comoros' },
  { dialCode: '+242', iso: 'CG', name: 'Congo' },
  { dialCode: '+243', iso: 'CD', name: 'Congo (DRC)' },
  { dialCode: '+506', iso: 'CR', name: 'Costa Rica' },
  { dialCode: '+225', iso: 'CI', name: "Côte d'Ivoire" },
  { dialCode: '+385', iso: 'HR', name: 'Croatia', defaultCurrency: 'EUR' },
  { dialCode: '+53', iso: 'CU', name: 'Cuba' },
  { dialCode: '+357', iso: 'CY', name: 'Cyprus', defaultCurrency: 'EUR' },
  { dialCode: '+420', iso: 'CZ', name: 'Czechia' },
  { dialCode: '+45', iso: 'DK', name: 'Denmark' },
  { dialCode: '+253', iso: 'DJ', name: 'Djibouti', defaultTimezone: 'Africa/Djibouti' },
  { dialCode: '+1-767', iso: 'DM', name: 'Dominica' },
  { dialCode: '+1-809', iso: 'DO', name: 'Dominican Republic' },
  { dialCode: '+593', iso: 'EC', name: 'Ecuador', defaultCurrency: 'USD' },
  { dialCode: '+20', iso: 'EG', name: 'Egypt', defaultTimezone: 'Africa/Cairo' },
  { dialCode: '+503', iso: 'SV', name: 'El Salvador', defaultCurrency: 'USD' },
  { dialCode: '+240', iso: 'GQ', name: 'Equatorial Guinea' },
  { dialCode: '+291', iso: 'ER', name: 'Eritrea' },
  { dialCode: '+372', iso: 'EE', name: 'Estonia', defaultCurrency: 'EUR' },
  { dialCode: '+268', iso: 'SZ', name: 'Eswatini' },
  { dialCode: '+251', iso: 'ET', name: 'Ethiopia', defaultTimezone: 'Africa/Addis_Ababa' },
  { dialCode: '+679', iso: 'FJ', name: 'Fiji' },
  { dialCode: '+358', iso: 'FI', name: 'Finland', defaultCurrency: 'EUR' },
  { dialCode: '+33', iso: 'FR', name: 'France', defaultCurrency: 'EUR' },
  { dialCode: '+241', iso: 'GA', name: 'Gabon' },
  { dialCode: '+220', iso: 'GM', name: 'Gambia' },
  { dialCode: '+995', iso: 'GE', name: 'Georgia' },
  { dialCode: '+49', iso: 'DE', name: 'Germany', defaultTimezone: 'Europe/Berlin', defaultCurrency: 'EUR' },
  { dialCode: '+233', iso: 'GH', name: 'Ghana' },
  { dialCode: '+30', iso: 'GR', name: 'Greece', defaultCurrency: 'EUR' },
  { dialCode: '+1-473', iso: 'GD', name: 'Grenada' },
  { dialCode: '+502', iso: 'GT', name: 'Guatemala' },
  { dialCode: '+224', iso: 'GN', name: 'Guinea' },
  { dialCode: '+245', iso: 'GW', name: 'Guinea-Bissau' },
  { dialCode: '+592', iso: 'GY', name: 'Guyana' },
  { dialCode: '+509', iso: 'HT', name: 'Haiti' },
  { dialCode: '+504', iso: 'HN', name: 'Honduras' },
  { dialCode: '+36', iso: 'HU', name: 'Hungary' },
  { dialCode: '+354', iso: 'IS', name: 'Iceland' },
  { dialCode: '+91', iso: 'IN', name: 'India' },
  { dialCode: '+62', iso: 'ID', name: 'Indonesia' },
  { dialCode: '+98', iso: 'IR', name: 'Iran' },
  { dialCode: '+964', iso: 'IQ', name: 'Iraq' },
  { dialCode: '+353', iso: 'IE', name: 'Ireland', defaultCurrency: 'EUR' },
  { dialCode: '+39', iso: 'IT', name: 'Italy', defaultCurrency: 'EUR' },
  { dialCode: '+1-876', iso: 'JM', name: 'Jamaica' },
  { dialCode: '+81', iso: 'JP', name: 'Japan' },
  { dialCode: '+962', iso: 'JO', name: 'Jordan' },
  { dialCode: '+7', iso: 'KZ', name: 'Kazakhstan' },
  { dialCode: '+254', iso: 'KE', name: 'Kenya', defaultTimezone: 'Africa/Nairobi', defaultCurrency: 'KES' },
  { dialCode: '+686', iso: 'KI', name: 'Kiribati' },
  { dialCode: '+965', iso: 'KW', name: 'Kuwait' },
  { dialCode: '+996', iso: 'KG', name: 'Kyrgyzstan' },
  { dialCode: '+856', iso: 'LA', name: 'Laos' },
  { dialCode: '+371', iso: 'LV', name: 'Latvia', defaultCurrency: 'EUR' },
  { dialCode: '+961', iso: 'LB', name: 'Lebanon' },
  { dialCode: '+266', iso: 'LS', name: 'Lesotho' },
  { dialCode: '+231', iso: 'LR', name: 'Liberia' },
  { dialCode: '+218', iso: 'LY', name: 'Libya' },
  { dialCode: '+423', iso: 'LI', name: 'Liechtenstein' },
  { dialCode: '+370', iso: 'LT', name: 'Lithuania', defaultCurrency: 'EUR' },
  { dialCode: '+352', iso: 'LU', name: 'Luxembourg', defaultCurrency: 'EUR' },
  { dialCode: '+261', iso: 'MG', name: 'Madagascar' },
  { dialCode: '+265', iso: 'MW', name: 'Malawi' },
  { dialCode: '+60', iso: 'MY', name: 'Malaysia' },
  { dialCode: '+960', iso: 'MV', name: 'Maldives' },
  { dialCode: '+223', iso: 'ML', name: 'Mali' },
  { dialCode: '+356', iso: 'MT', name: 'Malta', defaultCurrency: 'EUR' },
  { dialCode: '+692', iso: 'MH', name: 'Marshall Islands' },
  { dialCode: '+222', iso: 'MR', name: 'Mauritania' },
  { dialCode: '+230', iso: 'MU', name: 'Mauritius' },
  { dialCode: '+52', iso: 'MX', name: 'Mexico' },
  { dialCode: '+691', iso: 'FM', name: 'Micronesia' },
  { dialCode: '+373', iso: 'MD', name: 'Moldova' },
  { dialCode: '+377', iso: 'MC', name: 'Monaco' },
  { dialCode: '+976', iso: 'MN', name: 'Mongolia' },
  { dialCode: '+382', iso: 'ME', name: 'Montenegro' },
  { dialCode: '+212', iso: 'MA', name: 'Morocco' },
  { dialCode: '+258', iso: 'MZ', name: 'Mozambique' },
  { dialCode: '+95', iso: 'MM', name: 'Myanmar' },
  { dialCode: '+264', iso: 'NA', name: 'Namibia' },
  { dialCode: '+674', iso: 'NR', name: 'Nauru' },
  { dialCode: '+977', iso: 'NP', name: 'Nepal' },
  { dialCode: '+31', iso: 'NL', name: 'Netherlands', defaultCurrency: 'EUR' },
  { dialCode: '+64', iso: 'NZ', name: 'New Zealand' },
  { dialCode: '+505', iso: 'NI', name: 'Nicaragua' },
  { dialCode: '+227', iso: 'NE', name: 'Niger' },
  { dialCode: '+234', iso: 'NG', name: 'Nigeria' },
  { dialCode: '+850', iso: 'KP', name: 'North Korea' },
  { dialCode: '+389', iso: 'MK', name: 'North Macedonia' },
  { dialCode: '+47', iso: 'NO', name: 'Norway' },
  { dialCode: '+968', iso: 'OM', name: 'Oman' },
  { dialCode: '+92', iso: 'PK', name: 'Pakistan' },
  { dialCode: '+680', iso: 'PW', name: 'Palau' },
  { dialCode: '+970', iso: 'PS', name: 'Palestine' },
  { dialCode: '+507', iso: 'PA', name: 'Panama' },
  { dialCode: '+675', iso: 'PG', name: 'Papua New Guinea' },
  { dialCode: '+595', iso: 'PY', name: 'Paraguay' },
  { dialCode: '+51', iso: 'PE', name: 'Peru' },
  { dialCode: '+63', iso: 'PH', name: 'Philippines' },
  { dialCode: '+48', iso: 'PL', name: 'Poland' },
  { dialCode: '+351', iso: 'PT', name: 'Portugal', defaultCurrency: 'EUR' },
  { dialCode: '+974', iso: 'QA', name: 'Qatar' },
  { dialCode: '+40', iso: 'RO', name: 'Romania' },
  { dialCode: '+7', iso: 'RU', name: 'Russia' },
  { dialCode: '+250', iso: 'RW', name: 'Rwanda' },
  { dialCode: '+1-869', iso: 'KN', name: 'Saint Kitts and Nevis' },
  { dialCode: '+1-758', iso: 'LC', name: 'Saint Lucia' },
  { dialCode: '+1-784', iso: 'VC', name: 'Saint Vincent and the Grenadines' },
  { dialCode: '+685', iso: 'WS', name: 'Samoa' },
  { dialCode: '+378', iso: 'SM', name: 'San Marino' },
  { dialCode: '+239', iso: 'ST', name: 'São Tomé and Príncipe' },
  { dialCode: '+966', iso: 'SA', name: 'Saudi Arabia', defaultTimezone: 'Asia/Riyadh', defaultCurrency: 'SAR' },
  { dialCode: '+221', iso: 'SN', name: 'Senegal' },
  { dialCode: '+381', iso: 'RS', name: 'Serbia' },
  { dialCode: '+248', iso: 'SC', name: 'Seychelles' },
  { dialCode: '+232', iso: 'SL', name: 'Sierra Leone' },
  { dialCode: '+65', iso: 'SG', name: 'Singapore' },
  { dialCode: '+421', iso: 'SK', name: 'Slovakia', defaultCurrency: 'EUR' },
  { dialCode: '+386', iso: 'SI', name: 'Slovenia', defaultCurrency: 'EUR' },
  { dialCode: '+677', iso: 'SB', name: 'Solomon Islands' },
  { dialCode: '+252', iso: 'SO', name: 'Somalia', defaultTimezone: 'Africa/Mogadishu', defaultCurrency: 'SOS' },
  { dialCode: '+27', iso: 'ZA', name: 'South Africa' },
  { dialCode: '+82', iso: 'KR', name: 'South Korea' },
  { dialCode: '+211', iso: 'SS', name: 'South Sudan' },
  { dialCode: '+34', iso: 'ES', name: 'Spain', defaultCurrency: 'EUR' },
  { dialCode: '+94', iso: 'LK', name: 'Sri Lanka' },
  { dialCode: '+249', iso: 'SD', name: 'Sudan' },
  { dialCode: '+597', iso: 'SR', name: 'Suriname' },
  { dialCode: '+46', iso: 'SE', name: 'Sweden', defaultTimezone: 'Europe/Stockholm' },
  { dialCode: '+41', iso: 'CH', name: 'Switzerland' },
  { dialCode: '+963', iso: 'SY', name: 'Syria' },
  { dialCode: '+886', iso: 'TW', name: 'Taiwan' },
  { dialCode: '+992', iso: 'TJ', name: 'Tajikistan' },
  { dialCode: '+255', iso: 'TZ', name: 'Tanzania' },
  { dialCode: '+66', iso: 'TH', name: 'Thailand' },
  { dialCode: '+670', iso: 'TL', name: 'Timor-Leste' },
  { dialCode: '+228', iso: 'TG', name: 'Togo' },
  { dialCode: '+676', iso: 'TO', name: 'Tonga' },
  { dialCode: '+1-868', iso: 'TT', name: 'Trinidad and Tobago' },
  { dialCode: '+216', iso: 'TN', name: 'Tunisia' },
  { dialCode: '+90', iso: 'TR', name: 'Turkey' },
  { dialCode: '+993', iso: 'TM', name: 'Turkmenistan' },
  { dialCode: '+688', iso: 'TV', name: 'Tuvalu' },
  { dialCode: '+256', iso: 'UG', name: 'Uganda' },
  { dialCode: '+380', iso: 'UA', name: 'Ukraine' },
  { dialCode: '+971', iso: 'AE', name: 'United Arab Emirates', defaultTimezone: 'Asia/Dubai', defaultCurrency: 'AED' },
  { dialCode: '+44', iso: 'GB', name: 'United Kingdom', defaultTimezone: 'Europe/London', defaultCurrency: 'GBP' },
  { dialCode: '+1', iso: 'US', name: 'United States', defaultTimezone: 'America/New_York', defaultCurrency: 'USD' },
  { dialCode: '+598', iso: 'UY', name: 'Uruguay' },
  { dialCode: '+998', iso: 'UZ', name: 'Uzbekistan' },
  { dialCode: '+678', iso: 'VU', name: 'Vanuatu' },
  { dialCode: '+379', iso: 'VA', name: 'Vatican City' },
  { dialCode: '+58', iso: 'VE', name: 'Venezuela' },
  { dialCode: '+84', iso: 'VN', name: 'Vietnam' },
  { dialCode: '+967', iso: 'YE', name: 'Yemen' },
  { dialCode: '+260', iso: 'ZM', name: 'Zambia' },
  { dialCode: '+263', iso: 'ZW', name: 'Zimbabwe' },
];

export function formatCountryLabel(item: CountryItem): string {
  return `${item.dialCode} — ${item.name}`;
}

export function findCountryMatch(raw?: string): CountryItem | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const exact = GLOBAL_COUNTRIES.find((c) => formatCountryLabel(c).toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;

  const aliases: Record<string, string> = {
    uk: 'GB',
    usa: 'US',
    'u.s.a.': 'US',
    uae: 'AE',
    soomaaliya: 'SO',
    mogadishu: 'SO',
  };
  const aliasIso = aliases[trimmed.toLowerCase()];
  if (aliasIso) {
    return GLOBAL_COUNTRIES.find((c) => c.iso === aliasIso);
  }

  const byName = GLOBAL_COUNTRIES.find(
    (c) => c.name.toLowerCase() === trimmed.toLowerCase() || trimmed.toLowerCase().includes(c.name.toLowerCase())
  );
  if (byName) return byName;

  const normalizedDial = trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
  const byDial = GLOBAL_COUNTRIES.find((c) => c.dialCode === normalizedDial);
  if (byDial) return byDial;

  return undefined;
}

export function formatCountryDisplay(raw?: string): string {
  if (!raw) return '';
  const match = findCountryMatch(raw);
  return match ? formatCountryLabel(match) : raw.trim();
}

export function guessDefaultCountryFromTimezone(timezone: string): string {
  const byTz = GLOBAL_COUNTRIES.find((c) => c.defaultTimezone === timezone);
  if (byTz) return formatCountryLabel(byTz);
  if (timezone.startsWith('America/')) return '+1 — United States';
  if (timezone.startsWith('Europe/')) return '+44 — United Kingdom';
  return '+252 — Somalia';
}

export function getDialCodeFromCountry(raw?: string): string {
  const match = findCountryMatch(raw);
  if (match) return match.dialCode;
  const codeMatch = raw?.trim().match(/^\+\d[\d-]*/);
  return codeMatch ? codeMatch[0] : '+252';
}

export function splitPhoneWithDialCode(fullPhone?: string, country?: string): { dialCode: string; localNumber: string } {
  const fallbackDial = getDialCodeFromCountry(country);
  if (!fullPhone || !fullPhone.trim()) {
    return { dialCode: fallbackDial, localNumber: '' };
  }
  const trimmed = fullPhone.trim();
  if (trimmed.startsWith(fallbackDial)) {
    return {
      dialCode: fallbackDial,
      localNumber: trimmed.slice(fallbackDial.length).trim(),
    };
  }
  const anyCode = trimmed.match(/^(\+\d[\d-]*)\s*(.*)$/);
  if (anyCode) {
    return { dialCode: anyCode[1], localNumber: anyCode[2].trim() };
  }
  return { dialCode: fallbackDial, localNumber: trimmed };
}

export function combinePhoneWithDialCode(dialCode: string, localNumber: string): string {
  const cleanedLocal = localNumber.trim().replace(/^0+/, '');
  if (!cleanedLocal) return '';
  if (cleanedLocal.startsWith('+')) return cleanedLocal;
  return `${dialCode} ${cleanedLocal}`.trim();
}
