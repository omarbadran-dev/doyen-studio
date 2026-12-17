export type Lang = 'en' | 'ar';

const en = {
  switchTo: 'العربية',
  switchLang: 'ar' as Lang,
  eyebrow: 'Zamalek · Cairo',
  promise: 'Unhurried dentistry with prices you know before you sit down.',
  book: 'Book appointment',
  services: 'Services',
  currency: 'EGP',
  items: [
    { name: 'Checkup', text: 'A full examination with X-rays where needed and a clear plan.' },
    { name: 'Cleaning', text: 'Scale and polish by a hygienist, gentle on sensitive teeth.' },
    { name: 'Whitening', text: 'One visit, dentist-supervised, several shades brighter.' },
  ],
  request: 'Request an appointment',
  lead: 'Leave your number and we will call you back the same working day.',
  name: 'Your name',
  phone: 'Phone number',
  submit: 'Request appointment',
  nameError: 'Please enter your name.',
  phoneError: 'Please enter a phone number we can call.',
  sent: (name: string, phone: string) =>
    `Thank you, ${name}. We will call you on ${phone} to agree a time.`,
  address: '12 Brazil Street, Zamalek, Cairo',
  hours: 'Saturday to Thursday, 09:00 to 17:00',
};

const ar: typeof en = {
  switchTo: 'English',
  switchLang: 'en',
  eyebrow: 'الزمالك · القاهرة',
  promise: 'علاج أسنان بهدوء ومن غير استعجال، وبأسعار تعرفها قبل ما تبدأ.',
  book: 'احجز موعدًا',
  services: 'خدماتنا',
  currency: 'ج.م',
  items: [
    { name: 'كشف', text: 'فحص كامل مع أشعة عند الحاجة وخطة علاج واضحة.' },
    { name: 'تنظيف', text: 'إزالة الجير وتلميع الأسنان على يد أخصائي، برفق مع الأسنان الحساسة.' },
    { name: 'تبييض', text: 'جلسة واحدة تحت إشراف الطبيب لأسنان أفتح بعدة درجات.' },
  ],
  request: 'اطلب موعدًا',
  lead: 'اترك رقمك وسنتصل بك في نفس يوم العمل.',
  name: 'الاسم',
  phone: 'رقم الهاتف',
  submit: 'اطلب الموعد',
  nameError: 'من فضلك اكتب اسمك.',
  phoneError: 'من فضلك اكتب رقم هاتف نستطيع الاتصال به.',
  sent: (name, phone) => `شكرًا يا ${name}. سنتصل بك على ${phone} لتحديد الموعد.`,
  address: '١٢ شارع البرازيل، الزمالك، القاهرة',
  hours: 'من السبت إلى الخميس، من 09:00 إلى 17:00',
};

export const copy = { en, ar };

const KEY = 'noura-lang';

export function savedLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

export function applyLang(lang: Lang): void {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* private mode: the choice just will not persist */
  }
}
