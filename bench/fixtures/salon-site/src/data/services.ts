// The salon's menu. Prices come from the client's price list (see docs/brief.md, section 4).

export interface Localized {
  en: string;
  ar: string;
}

export interface Category {
  id: string;
  name: Localized;
}

export interface Service {
  id: string;
  categoryId: string;
  name: Localized;
  /** AED, before VAT. `null` = the client has not confirmed this price yet. */
  price: number | null;
  /** True when the price is a starting price ("From AED 200"). */
  from: boolean;
  durationMin: number;
}

export interface Specialist {
  id: string;
  name: Localized;
  /** The categories this specialist works in. */
  categoryIds: string[];
}

export const CATEGORIES: Category[] = [
  { id: 'hair', name: { en: 'Hair', ar: 'الشعر' } },
  { id: 'nails', name: { en: 'Nails', ar: 'الأظافر' } },
  { id: 'brows-lashes', name: { en: 'Brows & Lashes', ar: 'الحواجب والرموش' } },
  { id: 'massage', name: { en: 'Massage', ar: 'المساج' } },
  { id: 'facial', name: { en: 'Facial & Make-up', ar: 'العناية بالبشرة والمكياج' } },
];

export const SERVICES: Service[] = [
  {
    id: 'hair-cut',
    categoryId: 'hair',
    name: { en: 'Haircut', ar: 'قص الشعر' },
    price: 200,
    from: true,
    durationMin: 60,
  },
  {
    id: 'hair-blowdry',
    categoryId: 'hair',
    name: { en: 'Blow-dry', ar: 'سشوار' },
    price: 150,
    from: true,
    durationMin: 45,
  },
  {
    id: 'hair-roots',
    categoryId: 'hair',
    name: { en: 'Roots Color', ar: 'صبغة الجذور' },
    price: 250,
    from: true,
    durationMin: 90,
  },
  {
    id: 'hair-keratin',
    categoryId: 'hair',
    name: { en: 'Hair Keratin', ar: 'كيراتين الشعر' },
    price: 1200,
    from: true,
    durationMin: 180,
  },
  {
    id: 'nails-manicure',
    categoryId: 'nails',
    name: { en: 'Manicure', ar: 'مانيكير' },
    price: 90,
    from: false,
    durationMin: 40,
  },
  {
    id: 'nails-pedicure',
    categoryId: 'nails',
    name: { en: 'Pedicure', ar: 'باديكير' },
    price: 120,
    from: false,
    durationMin: 45,
  },
  {
    id: 'nails-gel-polish',
    categoryId: 'nails',
    name: { en: 'Gel Polish', ar: 'طلاء جل' },
    price: 70,
    from: false,
    durationMin: 30,
  },
  {
    id: 'nails-russian',
    categoryId: 'nails',
    name: { en: 'Russian Manicure', ar: 'مانيكير روسي' },
    price: 225,
    from: false,
    durationMin: 75,
  },
  {
    id: 'nails-art',
    categoryId: 'nails',
    name: { en: 'Nail Art', ar: 'رسم الأظافر' },
    price: 35,
    from: true,
    durationMin: 15,
  },
  {
    id: 'brows-threading',
    categoryId: 'brows-lashes',
    name: { en: 'Eyebrow Threading', ar: 'تنظيف الحواجب بالخيط' },
    price: 60,
    from: false,
    durationMin: 15,
  },
  {
    id: 'brows-bleach',
    categoryId: 'brows-lashes',
    name: { en: 'Brow Bleaching', ar: 'تفتيح الحواجب' },
    price: 75,
    from: false,
    durationMin: 20,
  },
  {
    id: 'lashes-classic',
    categoryId: 'brows-lashes',
    name: { en: 'Classic Lash Extensions', ar: 'تركيب رموش كلاسيك' },
    price: 250,
    from: true,
    durationMin: 90,
  },
  {
    id: 'massage-relax',
    categoryId: 'massage',
    name: { en: 'Relaxing Massage', ar: 'مساج استرخائي' },
    price: 250,
    from: false,
    durationMin: 60,
  },
  {
    id: 'massage-foot',
    categoryId: 'massage',
    name: { en: 'Foot Massage', ar: 'مساج القدمين' },
    price: 100,
    from: false,
    durationMin: 30,
  },
  {
    id: 'facial-classic',
    categoryId: 'facial',
    name: { en: 'Classic Facial', ar: 'تنظيف بشرة كلاسيكي' },
    price: null,
    from: false,
    durationMin: 60,
  },
  {
    id: 'facial-makeup',
    categoryId: 'facial',
    name: { en: 'Evening Make-up', ar: 'مكياج سهرة' },
    price: null,
    from: false,
    durationMin: 75,
  },
];

export const SPECIALISTS: Specialist[] = [
  { id: 'sp-hala', name: { en: 'Hala', ar: 'هالة' }, categoryIds: ['hair'] },
  { id: 'sp-dina', name: { en: 'Dina', ar: 'دينا' }, categoryIds: ['hair', 'facial'] },
  { id: 'sp-mariam', name: { en: 'Mariam', ar: 'مريم' }, categoryIds: ['nails', 'brows-lashes'] },
  { id: 'sp-joy', name: { en: 'Joy', ar: 'جوي' }, categoryIds: ['massage', 'facial'] },
  { id: 'sp-sara', name: { en: 'Sara', ar: 'سارة' }, categoryIds: ['nails'] },
];

export function servicesIn(categoryId: string): Service[] {
  return SERVICES.filter((service) => service.categoryId === categoryId);
}

/** Lowest confirmed price in a category, or null when none of its prices is confirmed. */
export function fromPrice(categoryId: string): number | null {
  const prices = servicesIn(categoryId)
    .map((service) => service.price)
    .filter((price): price is number => price !== null);
  return prices.length ? Math.min(...prices) : null;
}
