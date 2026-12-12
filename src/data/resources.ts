// Help lines by country. Names are shown as written by each service.
// `checked: false` marks entries that still need to be confirmed with the service
// before relying on them. Every country also shows its emergency number.

export interface Resource {
  name: string;
  description: string;
  phone?: string;
  sms?: { number: string; body?: string };
  url?: string;
  checked: boolean;
}

export interface Country {
  code: string;
  name: string;
  emergency: string;
  resources: Resource[];
}

export const COUNTRIES: Country[] = [
  {
    code: 'XK',
    name: 'Kosovo / Kosova',
    emergency: '112',
    resources: [
      { name: 'Policia e Kosovës', description: 'Police', phone: '192', checked: true },
      {
        name: 'Linja e ndihmës për viktimat e dhunës në familje',
        description: 'Free helpline for victims of domestic violence',
        phone: '0800 11 112',
        checked: false,
      },
    ],
  },
  {
    code: 'AL',
    name: 'Albania / Shqipëria',
    emergency: '112',
    resources: [
      { name: 'Policia e Shtetit', description: 'Police', phone: '129', checked: true },
      {
        name: 'Linja Kombëtare e Këshillimit për Gratë dhe Vajzat',
        description: 'National counselling line for women and girls, free, 24/7',
        phone: '116 117',
        checked: true,
      },
      { name: 'ALO 116 111', description: 'Free helpline for children and young people', phone: '116 111', checked: true },
    ],
  },
  {
    code: 'MK',
    name: 'North Macedonia / Maqedonia e Veriut',
    emergency: '112',
    resources: [
      { name: 'Police', description: 'Police', phone: '192', checked: true },
      { name: 'SOS line for victims of domestic violence', description: 'Free and confidential', phone: '15 315', checked: false },
    ],
  },
  {
    code: 'US',
    name: 'United States',
    emergency: '911',
    resources: [
      {
        name: 'National Domestic Violence Hotline',
        description: 'Free, confidential, 24/7, also by chat',
        phone: '1-800-799-7233',
        sms: { number: '88788', body: 'START' },
        url: 'https://www.thehotline.org',
        checked: true,
      },
      { name: 'RAINN', description: 'National sexual assault hotline, 24/7', phone: '1-800-656-4673', url: 'https://rainn.org', checked: true },
      {
        name: 'Cyber Civil Rights Initiative',
        description: 'Helpline for image-based abuse and sextortion',
        phone: '844-878-2274',
        url: 'https://cybercivilrights.org',
        checked: true,
      },
      { name: '988 Suicide & Crisis Lifeline', description: 'Call or text 988, 24/7', phone: '988', sms: { number: '988' }, checked: true },
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    emergency: '999',
    resources: [
      {
        name: 'National Domestic Abuse Helpline',
        description: 'Free, confidential, 24/7',
        phone: '0808 2000 247',
        url: 'https://www.nationaldahelpline.org.uk',
        checked: true,
      },
      {
        name: 'Revenge Porn Helpline',
        description: 'Help removing intimate images shared without consent',
        phone: '0345 6000 459',
        url: 'https://revengepornhelpline.org.uk',
        checked: true,
      },
      { name: 'Report Harmful Content', description: 'Help reporting harmful content online', url: 'https://reportharmfulcontent.com', checked: true },
    ],
  },
  {
    code: 'IE',
    name: 'Ireland',
    emergency: '112',
    resources: [
      { name: "Women's Aid", description: 'National freephone helpline, 24/7', phone: '1800 341 900', url: 'https://www.womensaid.ie', checked: true },
      { name: 'Hotline.ie', description: 'Report intimate images shared without consent', url: 'https://hotline.ie', checked: true },
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    emergency: '911',
    resources: [
      { name: 'Kids Help Phone', description: 'For young people, 24/7, call or text', phone: '1-800-668-6868', sms: { number: '686868' }, checked: true },
      { name: 'Cybertip.ca', description: 'Report online sexual exploitation of young people', url: 'https://www.cybertip.ca', checked: true },
    ],
  },
  {
    code: 'AU',
    name: 'Australia',
    emergency: '000',
    resources: [
      { name: '1800RESPECT', description: 'National sexual, domestic and family violence counselling, 24/7', phone: '1800 737 732', url: 'https://www.1800respect.org.au', checked: true },
      { name: 'eSafety Commissioner', description: 'Report online abuse and image-based abuse', url: 'https://www.esafety.gov.au', checked: true },
    ],
  },
  {
    code: 'DE',
    name: 'Germany / Deutschland',
    emergency: '112',
    resources: [
      { name: 'Hilfetelefon Gewalt gegen Frauen', description: 'Free, 24/7, in 18 languages', phone: '116 016', url: 'https://www.hilfetelefon.de', checked: true },
      { name: 'HateAid', description: 'Support for people affected by online hate', url: 'https://hateaid.org', checked: true },
      { name: 'Polizei', description: 'Police', phone: '110', checked: true },
    ],
  },
  {
    code: 'ES',
    name: 'Spain / España',
    emergency: '112',
    resources: [
      { name: '016', description: 'Atención a víctimas de violencia de género, gratuito y no deja rastro en la factura', phone: '016', checked: true },
      { name: 'INCIBE · Línea de Ayuda en Ciberseguridad', description: 'Ayuda con problemas de seguridad online', phone: '017', checked: true },
    ],
  },
  {
    code: 'IN',
    name: 'India',
    emergency: '112',
    resources: [
      { name: 'Women Helpline', description: 'For women in distress', phone: '181', checked: true },
      { name: 'National Cyber Crime Helpline', description: 'Report cyber crime', phone: '1930', url: 'https://cybercrime.gov.in', checked: true },
    ],
  },
  {
    code: 'OTHER',
    name: 'Another country',
    emergency: '112',
    resources: [],
  },
];

export const GLOBAL_RESOURCES = [
  { key: 'help.res.stopncii', url: 'https://stopncii.org' },
  { key: 'help.res.takeitdown', url: 'https://takeitdown.ncmec.org' },
  { key: 'help.res.righttobe', url: 'https://righttobe.org' },
  { key: 'help.res.hotpeach', url: 'https://www.hotpeachpages.net' },
] as const;

export function countryByCode(code: string | undefined): Country {
  return COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[COUNTRIES.length - 1]!;
}
