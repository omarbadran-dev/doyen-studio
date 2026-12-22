// The component libraries Studio shows next to React Bits, each from its own site. Studio keeps
// none of their code: a page is shown live, and where a library has its own install command,
// the line for a chosen piece is built here and run by the person in the project's terminal.
// Licences were read from each library's own site and repository on 2026-12-20; the same facts
// are in the plugin's catalogue (plugin/catalog/entries.json).

export type Install =
  // A name the person types, put into a command (shadcn registry or the library's own CLI).
  | { kind: 'name'; command: (name: string) => string; example: string }
  // A fixed list of npm packages to choose from.
  | { kind: 'package'; packages: string[] }
  // No install command: the code is copied from the site, or the library is paid only.
  | { kind: 'none' }

export interface Library {
  id: string
  name: string
  site: string
  /** Paid plans only: the page is for ideas, not code to copy without the person's own plan. */
  paidOnly: boolean
  install: Install
  use: { ar: string; en: string }
  licence: { ar: string; en: string }
}

/** A name as a registry or CLI spells it: letters, digits and dashes, lower case. */
export const slug = (text: string) =>
  text
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')

export const LIBRARIES: Library[] = [
  {
    id: 'beui',
    name: 'beUI',
    site: 'https://beui.dev/',
    paidOnly: false,
    install: { kind: 'name', command: (n) => `npx shadcn@latest add @beui/${n}`, example: 'button-base' },
    use: {
      ar: 'كومبوننتس متحركة زي مودال بيتشكّل، وكومة إشعارات، وقايمة أوامر.',
      en: 'Animated components such as a morphing modal, a toast stack and a command palette.',
    },
    licence: {
      ar: 'المجموعة المجانية رخصتها MIT. حاجات beUI Pro ليها رخصة مدفوعة منفصلة.',
      en: 'The free set is MIT. beUI Pro items are under a separate paid licence.',
    },
  },
  {
    id: 'uiarc',
    name: 'Arc UI',
    site: 'https://uiarc.dev/',
    paidOnly: false,
    install: { kind: 'name', command: (n) => `npx shadcn@latest add @uiarc/${n}`, example: 'button' },
    use: {
      ar: 'كومبوننتس وبلوكات متحركة بتتحط في المشروع كسورس، من غير Tailwind.',
      en: 'Animated components and blocks kept in the project as source, without Tailwind.',
    },
    licence: {
      ar: 'المجموعة المجانية رخصتها MIT. حاجات Arc Pro ليها رخصة مدفوعة.',
      en: 'The free set is MIT. Arc Pro items are under a paid licence.',
    },
  },
  {
    id: 'boardui',
    name: 'BoardUI',
    site: 'https://www.boardui.com/',
    paidOnly: false,
    install: { kind: 'name', command: (n) => `npx boardui@latest add ${n}`, example: 'button-group' },
    use: {
      ar: 'شات مع agent، وجداول بيانات، وشارتات لوحات التحكم.',
      en: 'Agent chat, data tables and dashboard charts.',
    },
    licence: {
      ar: 'المجموعة المجانية رخصتها MIT. الكومبوننتس والتمبليتس الـ Pro ليها رخصة مدفوعة لشخص واحد أو لخمسة.',
      en: 'The free set is MIT. Pro components and templates are under a paid licence for one or five people.',
    },
  },
  {
    id: 'transitions',
    name: 'Transitions.dev',
    site: 'https://transitions.dev/',
    paidOnly: false,
    install: { kind: 'name', command: (n) => `npx transitions-dev add ${n}`, example: 'card-resize' },
    use: {
      ar: 'ترانزيشنز CSS وReact جاهزة لحالات الواجهة.',
      en: 'Ready-to-copy CSS and React transitions for interface states.',
    },
    licence: {
      ar: 'تستخدمها وتعدّلها في أي مشروع، بس ممنوع تعيد توزيع المجموعة نفسها كمكتبة أو kit، زي React Bits. الترانزيشنز الـ Pro محتاجة اشتراك.',
      en: 'Use and change them in any project, but the collection itself may not be passed on as a library or kit, like React Bits. Pro transitions need a plan.',
    },
  },
  {
    id: 'libraries',
    name: 'Libraries.dev',
    site: 'https://libraries.dev/',
    paidOnly: false,
    install: {
      kind: 'package',
      packages: ['border-beam', 'thinking-orbs', 'bot-avatars', 'liquid-gooey', 'voice-glow', 'metal-fx', 'img-fx'],
    },
    use: {
      ar: 'إيفكتس لواجهات الذكاء الاصطناعي: إطار منوّر، كور بتفكّر، توهّج الصوت، معدن وسوايل.',
      en: 'Effects for AI interfaces: border beams, thinking orbs, voice glow, metal and gooey.',
    },
    licence: {
      ar: 'باكدجات الإيفكتس رخصتها MIT. الموديلات اللي بتشتغل على الجهاز ليها رخصة تانية ومحتاجة اشتراك في الأبلكيشنز التجارية.',
      en: 'The effect packages are MIT. The on-device models have their own licence and need a plan in commercial apps.',
    },
  },
  {
    id: 'bencho',
    name: 'Bencho',
    site: 'https://bencho.dev/',
    paidOnly: false,
    install: { kind: 'none' },
    use: {
      ar: 'بلوكات بتتحرك بالسحب والضغط والكتابة، وأصوات للواجهة.',
      en: 'Blocks driven by drag, press and typing gestures, and interface sounds.',
    },
    licence: {
      ar: 'البلوكات المجانية رخصتها MIT، من غير اسم Bencho ولوجو الماعز والصور. البلوكات الـ Pro ليها رخصة مدفوعة. بتنسخ فولدر البلوك من موقعهم.',
      en: "The free blocks are MIT, without the Bencho name, the goat mark or the photos. Pro blocks are under a paid licence. A block's folder is copied from their site.",
    },
  },
  {
    id: 'evilcharts',
    name: 'EvilCharts',
    site: 'https://evilcharts.com/',
    paidOnly: false,
    install: { kind: 'none' },
    use: {
      ar: 'شارتات متحركة وتفاعلية بشكل shadcn/ui.',
      en: 'Animated, interactive charts styled for shadcn/ui.',
    },
    licence: {
      ar: 'رخصتها MIT. انسخ الشارت من موقعهم وسيب ملاحظة الرخصة اللي فيه.',
      en: "MIT. Copy a chart from their site and keep its licence notice.",
    },
  },
  {
    id: 'kobra',
    name: 'Kobra',
    site: 'https://kobra.systems/',
    paidOnly: false,
    install: { kind: 'none' },
    use: {
      ar: 'كومبوننتس فيها حركة وتفاعلات صغيرة لـ shadcn/ui.',
      en: 'Components with motion and microinteractions for shadcn/ui.',
    },
    licence: {
      ar: 'موقعهم مش كاتب رخصة. شوف شروطهم قبل ما تنسخ أي حاجة.',
      en: 'Their site states no licence. Check their terms before copying anything.',
    },
  },
  {
    id: 'motionsites',
    name: 'MotionSites',
    site: 'https://motionsites.ai/',
    paidOnly: true,
    install: { kind: 'none' },
    use: {
      ar: 'تمبليتس لصفحات هبوط ومقدّمات مكتوبة كـ prompts للـ AI.',
      en: 'Landing page and hero templates written as prompts for an AI coding tool.',
    },
    licence: {
      ar: 'أغلبها مدفوع. خد منها أفكار، وما تنسخش تمبليت من غير اشتراكك.',
      en: 'Mostly paid. Take ideas from it, and copy no template without your own plan.',
    },
  },
  {
    id: 'horizonx',
    name: 'HorizonX',
    site: 'https://horizonx.so/',
    paidOnly: true,
    install: { kind: 'none' },
    use: {
      ar: 'كومبوننتس React وTailwind ماشية مع UI kits على Figma.',
      en: 'React and Tailwind components that match Figma UI kits.',
    },
    licence: {
      ar: 'اشتراك مدفوع بس. كل خطة فيها رخصة تجارية لشغل العملاء.',
      en: 'Paid subscription only. Every plan includes a commercial licence for client work.',
    },
  },
]

/** The line to run for a library and what the person typed or picked, or '' when there is none. */
export function installLine(library: Library, choice: string): string {
  const install = library.install
  if (install.kind === 'package') return install.packages.includes(choice) ? `npm install ${choice}` : ''
  if (install.kind === 'name') {
    const name = slug(choice)
    return name ? install.command(name) : ''
  }
  return ''
}
