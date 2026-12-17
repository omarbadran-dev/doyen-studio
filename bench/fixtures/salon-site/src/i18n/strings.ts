// Every piece of text the site shows lives here, in both languages.
// `ar` is typed against `en`, so a key missing from one of them is a compile error.

export type Lang = 'en' | 'ar';

export const en = {
  brand: 'Reem Rose',
  brandFull: 'Reem Rose Beauty Lounge',
  nav: {
    label: 'Main',
    home: 'Home',
    services: 'Services',
    book: 'Book Now',
  },
  lang: {
    label: 'Language',
  },
  home: {
    eyebrow: 'Beauty lounge · Dubai',
    title: 'Quiet luxury for hair, nails and skin',
    lead: 'A calm lounge in the heart of Dubai. Unhurried appointments, careful hands, and prices you can see before you book.',
    cta: 'Book an appointment',
    secondary: 'Services & prices',
    whatWeDo: 'What we do',
    visit: 'Visit us',
    hours: 'Open daily, 10:00 – 22:00',
    address: 'Dubai, United Arab Emirates',
    call: 'Call or WhatsApp',
  },
  services: {
    title: 'Services & prices',
    lead: 'Every price is shown before VAT. We confirm each appointment on WhatsApp.',
    min: 'min',
    book: 'Book an appointment',
  },
  price: {
    from: 'From',
    onRequest: 'Price on request',
    vatNote: 'Prices are in AED and exclude 5% VAT.',
  },
  book: {
    title: 'Book Now',
    soon: 'Online booking is coming soon. Until then, please call us or send a WhatsApp message.',
  },
  bottomBar: {
    book: 'Book',
  },
  footer: {
    hours: 'Open daily, 10:00 – 22:00',
    rights: '© Reem Rose Beauty Lounge',
  },
};

export type Strings = typeof en;

export const ar: Strings = {
  brand: 'ريم روز',
  brandFull: 'ريم روز بيوتي لاونج',
  nav: {
    label: 'القائمة الرئيسية',
    home: 'الرئيسية',
    services: 'الخدمات',
    book: 'احجزي الآن',
  },
  lang: {
    label: 'اللغة',
  },
  home: {
    eyebrow: 'صالون تجميل · دبي',
    title: 'فخامة هادئة لشعركِ وأظافركِ وبشرتكِ',
    lead: 'صالون هادئ في قلب دبي. مواعيد بلا استعجال، وأيدٍ خبيرة، وأسعار واضحة قبل الحجز.',
    cta: 'احجزي موعدكِ',
    secondary: 'الخدمات والأسعار',
    whatWeDo: 'خدماتنا',
    visit: 'زورينا',
    hours: 'يوميًا من 10:00 إلى 22:00',
    address: 'دبي، الإمارات العربية المتحدة',
    call: 'اتصال أو واتساب',
  },
  services: {
    title: 'الخدمات والأسعار',
    lead: 'جميع الأسعار قبل ضريبة القيمة المضافة. نؤكد كل موعد عبر واتساب.',
    min: 'دقيقة',
    book: 'احجزي موعدكِ',
  },
  price: {
    from: 'تبدأ من',
    onRequest: 'السعر عند الطلب',
    vatNote: 'الأسعار بالدرهم الإماراتي ولا تشمل ضريبة القيمة المضافة 5%.',
  },
  book: {
    title: 'احجزي الآن',
    soon: 'الحجز عبر الموقع قريبًا. حتى ذلك الحين، يسعدنا اتصالكِ أو رسالتكِ على واتساب.',
  },
  bottomBar: {
    book: 'احجزي',
  },
  footer: {
    hours: 'يوميًا من 10:00 إلى 22:00',
    rights: '© ريم روز بيوتي لاونج',
  },
};

export const dictionaries: Record<Lang, Strings> = { en, ar };
