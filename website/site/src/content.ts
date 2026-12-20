// Every word on the page, in English and Arabic. Nothing here may claim what Studio does not do.
export type Lang = 'en' | 'ar';

export const REPO = 'https://github.com/omarbadran-dev/doyen-studio';
export const RELEASES = `${REPO}/releases`;
// The installers of the current Studio release, in the download rows' order: Windows, macOS, Linux.
export const STUDIO_VERSION = '0.1.0';
const FILES = `${REPO}/releases/download/studio-v${STUDIO_VERSION}/doyen-studio-${STUDIO_VERSION}`;
export const INSTALLERS = [`${FILES}-windows-x64-setup.exe`, `${FILES}-macos.dmg`, `${FILES}-linux-x86_64.AppImage`];
export const SITE = 'https://doyen.onlinenow-eg.com';
export const CMD_WIN = `irm ${SITE}/install.ps1 | iex`;
export const CMD_UNIX = `curl -fsSL ${SITE}/install.sh | sh`;

const en = {
  dir: 'ltr' as const,
  title: 'Doyen Studio: every AI in one open-source studio',
  description:
    'Open-source desktop app that puts Codex, Copilot, Claude, Ollama and your other AI tools in one studio, and builds real websites with them. Windows, macOS, Linux.',
  nav: { film: 'The film', inside: 'Inside', open: 'Open source', faq: 'Questions', download: 'Download', other: 'العربية', otherHref: '/ar/' },
  hero: {
    beta: 'First public beta · Open source',
    title: ['Every AI.', 'One studio.'],
    lead: 'Doyen Studio puts the AI tools you already use in one calm place, and makes real things with them.',
    download: (os: string) => `Download for ${os}`,
    github: 'Code on GitHub',
    scroll: 'Scroll',
  },
  noise: {
    a: 'Every week, a new AI tool.',
    b: 'Too many tools.',
    c: 'There’s a calmer way.',
    windows: [
      { app: 'claude', line: '> refactor the header' },
      { app: 'codex', line: '$ codex "fix the form"' },
      { app: 'copilot', line: '? which tab was it in' },
      { app: 'ollama', line: 'pulling manifest… 41%' },
      { app: 'chat', line: 'Paste the error again?' },
    ],
    toasts: ['Usage limit reached', 'Context is full', 'Which window was the plan in?', 'Copy that into the other one', 'Session expired'],
  },
  gather: {
    title: 'Every AI you use, in one place.',
    lead: 'Each one runs as itself: its own tool, unmodified, signed in with your own account.',
    rows: [
      ['Chat inside Studio', 'Codex, GitHub Copilot, OpenCode, Antigravity, and Claude with an API key.'],
      ['Its own terminal', 'Claude Code with your Claude plan, Codex, Copilot, OpenCode, PowerShell.'],
      ['On your computer', 'Ollama and LM Studio, and any model that speaks the OpenAI format, by its address.'],
    ],
  },
  verbs: [
    { word: 'Ask.', line: 'Chat with any of them, or open its own terminal. Carry a chat over to another AI, with a note of the work so far.' },
    { word: 'Build.', line: 'Every session works in its own Git branch, so two AIs never write over each other.' },
    { word: 'Check.', line: 'See the site running inside Studio, leave notes right on the page, and send them back to the AI.' },
  ],
  make: {
    kicker: 'From a brief to a page',
    brief: 'A site for Aurum, a small gallery. Warm and dark, one portrait in an arch, the collection, a way to visit.',
    steps: ['The brief', 'The plan', 'The layers', 'The page'],
    site: { name: 'AURUM', tag: 'Portraits from the Fayum', visit: 'Plan a visit', items: ['The collection', 'Exhibitions', 'Visit'] },
  },
  inside: {
    title: 'Inside Studio',
    lead: 'Real screens from the beta. Scroll on.',
    shots: [
      { src: '/screens/work.jpg', title: 'Work', text: 'Start a chat or a terminal with any AI, next to the project’s journey.' },
      { src: '/screens/chat.jpg', title: 'Chat that asks first', text: 'It shows the lines it would change before it touches a file.' },
      { src: '/screens/journey.jpg', title: 'The journey', text: 'From the first meeting to launch, one stage at a time, with your approval.' },
      { src: '/screens/merge-tree.jpg', title: 'The merge tree', text: 'Every session’s branch, and what came back into the project.' },
      { src: '/screens/work-arabic-dark.jpg', title: 'Arabic first', text: 'Right to left from the start, light or dark. English too.' },
      { src: '/screens/new-project.jpg', title: 'One box to begin', text: 'A client’s name, a folder, and you are working.' },
    ],
  },
  film: { title: 'The film', lead: '33 seconds. Music: Mozart’s Marriage of Figaro overture, a CC0 recording.', play: 'Play the film' },
  open: {
    title: 'Open source, all of it.',
    lead: 'Apache-2.0. Read it, build it, change it.',
    points: [
      ['Your accounts', 'Each AI signs you in through its own tool. An API key you add goes in your computer’s password store.'],
      ['Their own tools', 'No modified CLIs, no borrowed tokens, nothing read from another app’s files.'],
      ['Your computer', 'Your work stays in your folders. Sharing with your team is off until you turn it on, and nobody joins without your yes.'],
    ],
    build: 'Build it yourself',
    buildNote: 'Needs Go, Node.js and Wails 3.',
  },
  download: {
    title: 'Download',
    lead: 'A first public beta. Tell us what you find.',
    rows: [
      { os: 'Windows', file: 'Setup (.exe), installs just for you, no admin rights', note: 'Not code-signed yet: if SmartScreen warns, choose More info, then Run anyway.' },
      { os: 'macOS', file: 'Disk image (.dmg), Apple silicon and Intel', note: 'Not signed yet: if macOS stops it, open System Settings, Privacy & Security, and choose Open Anyway. Not yet tried on a real Mac.' },
      { os: 'Linux', file: 'AppImage, or .deb for Ubuntu and Debian', note: 'Needs GTK 4 and WebKitGTK 6. Not yet tried on a real Linux computer.' },
    ],
    get: 'Get it',
    all: 'All releases',
    terminal: 'Or from a terminal',
    copy: 'Copy',
    copied: 'Copied',
    read: 'Read the script first',
  },
  end: { line: 'Every AI. One studio.' },
  footer: { made: 'Made in Egypt by Omar Badran.', license: 'Apache-2.0', marks: 'AI names and marks belong to their owners.' },
};

const ar: typeof en = {
  dir: 'rtl' as unknown as 'ltr',
  title: 'دوين ستوديو: كل أدوات الـ AI في ستوديو واحد مفتوح المصدر',
  description:
    'دوين ستوديو برنامج مفتوح المصدر بيجمع Codex وCopilot وClaude وOllama وباقي أدوات الـ AI في ستوديو واحد، ويبني بيها مواقع حقيقية. لويندوز وماك ولينكس.',
  nav: { film: 'الفيلم', inside: 'من جوه', open: 'مفتوح المصدر', faq: 'أسئلة', download: 'التحميل', other: 'English', otherHref: '/' },
  hero: {
    beta: 'أول نسخة beta للناس · مفتوح المصدر',
    title: ['كل الـ AI.', 'ستوديو واحد.'],
    lead: 'دوين ستوديو بيجمع أدوات الـ AI اللي بتستخدمها في مكان واحد هادي، ويعمل بيها حاجات حقيقية.',
    download: (os: string) => `نزّله على ${os}`,
    github: 'الكود على GitHub',
    scroll: 'انزل',
  },
  noise: {
    a: 'كل أسبوع، أداة AI جديدة.',
    b: 'أدوات كتير قوي.',
    c: 'فيه طريقة أهدى.',
    windows: en.noise.windows,
    toasts: ['خلصت الحصة', 'الكونتكست اتملى', 'الخطة كانت في أنهي نافذة؟', 'انسخ ده في التانية', 'الجلسة انتهت'],
  },
  gather: {
    title: 'كل الـ AI اللي بتستخدمها، في مكان واحد.',
    lead: 'كل واحد بيشتغل بنفسه: أداته هو من غير تعديل، وبحسابك إنت.',
    rows: [
      ['شات جوه الستوديو', 'Codex وGitHub Copilot وOpenCode وAntigravity، وClaude بمفتاح API.'],
      ['تيرمينال خاص بيه', 'Claude Code باشتراكك في Claude، وCodex وCopilot وOpenCode وPowerShell.'],
      ['على جهازك', 'Ollama وLM Studio، وأي موديل بيتكلم بصيغة OpenAI، بعنوانه.'],
    ],
  },
  verbs: [
    { word: 'اسأل.', line: 'اتكلم مع أي واحد فيهم، أو افتح التيرمينال بتاعه. وكمّل الشات مع AI تاني، ومعاه ملخص اللي اتعمل.' },
    { word: 'ابني.', line: 'كل جلسة بتشتغل في فرع Git لوحدها، فمفيش AI بيكتب فوق شغل التاني.' },
    { word: 'راجع.', line: 'شوف الموقع شغال جوه الستوديو، اكتب ملاحظاتك على الصفحة نفسها، وابعتها للـ AI.' },
  ],
  make: {
    kicker: 'من brief لصفحة',
    brief: 'موقع لأوروم، جاليري صغير. دافي وغامق، بورتريه واحد في قوس، المجموعة، وطريقة للزيارة.',
    steps: ['الـ brief', 'الخطة', 'الطبقات', 'الصفحة'],
    site: en.make.site,
  },
  inside: {
    title: 'من جوه الستوديو',
    lead: 'شاشات حقيقية من النسخة الـ beta. كمّل نزول.',
    shots: [
      { src: '/screens/work.jpg', title: 'الشغل', text: 'ابدأ شات أو تيرمينال مع أي AI، جنب رحلة المشروع.' },
      { src: '/screens/chat.jpg', title: 'شات بيستأذن الأول', text: 'بيوريك السطور اللي هيغيرها قبل ما يلمس أي ملف.' },
      { src: '/screens/journey.jpg', title: 'الرحلة', text: 'من أول اجتماع لحد الإطلاق، مرحلة مرحلة، وبموافقتك.' },
      { src: '/screens/merge-tree.jpg', title: 'شجرة الدمج', text: 'فرع كل جلسة، واللي رجع منه للمشروع.' },
      { src: '/screens/work-arabic-dark.jpg', title: 'العربي الأول', text: 'من اليمين للشمال من الأول، فاتح أو غامق. والإنجليزي كمان.' },
      { src: '/screens/new-project.jpg', title: 'خانة واحدة للبداية', text: 'اسم العميل، وفولدر، وتبدأ تشتغل.' },
    ],
  },
  film: { title: 'الفيلم', lead: '33 ثانية. الموسيقى: افتتاحية «زواج فيجارو» لموتسارت، تسجيل CC0.', play: 'شغّل الفيلم' },
  open: {
    title: 'مفتوح المصدر، كله.',
    lead: 'رخصة Apache-2.0. اقراه، ابنيه، غيّره.',
    points: [
      ['حساباتك', 'كل AI بيسجّلك من أداته هو. ومفتاح الـ API لو ضفته بيتحفظ في خزنة الباسوردات بتاعة جهازك.'],
      ['أدواتهم هم', 'مفيش أدوات متعدلة، ولا توكنز متاخدة، ولا قراية من ملفات برنامج تاني.'],
      ['جهازك', 'شغلك بيفضل في فولدراتك. والمشاركة مع فريقك مقفولة لحد ما تفتحها، ومحدش بيدخل من غير موافقتك.'],
    ],
    build: 'ابنيه بنفسك',
    buildNote: 'محتاج Go وNode.js وWails 3.',
  },
  download: {
    title: 'التحميل',
    lead: 'أول نسخة beta للناس. قولّنا لقيت إيه.',
    rows: [
      { os: 'ويندوز', file: 'ملف تسطيب (\u200E.exe)، بيتسطب ليك إنت بس، من غير صلاحيات أدمن', note: 'لسه مش موقّع: لو SmartScreen حذّرك، اختار More info وبعدين Run anyway.' },
      { os: 'ماك', file: 'ملف (\u200E.dmg)، لـ Apple silicon وIntel', note: 'لسه مش موقّع: لو الماك وقّفه، افتح System Settings ثم Privacy & Security واختار Open Anyway. لسه ماتجربش على ماك حقيقي.' },
      { os: 'لينكس', file: 'AppImage، أو \u200E.deb لأوبونتو وديبيان', note: 'محتاج GTK 4 وWebKitGTK 6. لسه ماتجربش على جهاز لينكس حقيقي.' },
    ],
    get: 'نزّله',
    all: 'كل النسخ',
    terminal: 'أو من التيرمينال',
    copy: 'انسخ',
    copied: 'اتنسخ',
    read: 'اقرا السكريبت الأول',
  },
  end: { line: 'كل الـ AI. ستوديو واحد.' },
  footer: { made: 'معمول في مصر، بإيد عمر بدران.', license: 'Apache-2.0', marks: 'أسماء وعلامات الـ AI ملك أصحابها.' },
};

export const copy = { en, ar };
export type Copy = typeof en;

/** Terminal installs, one per system. They run the scripts in public/install.sh and install.ps1. */
export const terminals = {
  en: [
    { shell: 'PowerShell', cmd: CMD_WIN, script: '/install.ps1', note: '' },
    { shell: 'Terminal', cmd: CMD_UNIX, script: '/install.sh', note: '' },
    { shell: 'Terminal', cmd: CMD_UNIX, script: '/install.sh', note: 'For the .deb package: add DOYEN_FORMAT=deb before sh.' },
  ],
  ar: [
    { shell: 'PowerShell', cmd: CMD_WIN, script: '/install.ps1', note: '' },
    { shell: 'Terminal', cmd: CMD_UNIX, script: '/install.sh', note: '' },
    { shell: 'Terminal', cmd: CMD_UNIX, script: '/install.sh', note: 'لحزمة .deb: ضيف DOYEN_FORMAT=deb قبل sh.' },
  ],
};

/** Questions people ask, with answers that match what the app does today. */
export const faq = {
  en: {
    title: 'Questions',
    items: [
      ['What is Doyen Studio?', 'A desktop app for Windows, macOS and Linux that runs the AI tools you already use in one place: chat with them, open their own terminals, and carry a chat over to another AI. Every project has a journey from the first meeting to launch, and Studio builds real websites with the AIs.'],
      ['Is it free and open source?', 'Yes. The code is Apache-2.0 on GitHub. The AI services you connect keep their own plans and prices; you sign in with your own accounts.'],
      ['Which AI tools does it work with?', 'In Studio’s chat: Codex, GitHub Copilot, OpenCode, Antigravity, and Claude with an API key. In their own terminal: Claude Code with your Claude plan, Codex, Copilot and OpenCode. On your computer: Ollama, LM Studio, and any model that speaks the OpenAI format.'],
      ['Does Doyen see my AI accounts or keys?', 'Each AI signs you in through its own, unmodified tool. An API key you add is kept in your computer’s password store. Studio does not borrow tokens or read other apps’ files.'],
      ['Does it work on Mac and Linux?', 'There are builds for all three systems, but so far only Windows has been tried on a real computer. The installers are not code-signed yet. This is a first public beta: tell us what you find.'],
      ['Does it work in Arabic?', 'Yes. Studio is right to left from the start, in light or dark, and also in English.'],
      ['How do I install it from a terminal?', `On Windows, in PowerShell: ${CMD_WIN}. On macOS or Linux: ${CMD_UNIX}. Both download the latest release from GitHub and you can read the scripts first.`],
    ],
  },
  ar: {
    title: 'أسئلة',
    items: [
      ['دوين ستوديو ده إيه؟', 'برنامج لويندوز وماك ولينكس بيشغّل أدوات الـ AI اللي بتستخدمها في مكان واحد: بتكلمهم في الشات، وتفتح التيرمينال بتاع كل واحد، وتكمّل الشات مع AI تاني. وكل مشروع ليه رحلة من أول اجتماع لحد الإطلاق، والستوديو بيبني مواقع حقيقية مع الـ AI.'],
      ['هو مجاني ومفتوح المصدر؟', 'أيوه. الكود برخصة Apache-2.0 على GitHub. وخدمات الـ AI اللي بتوصلها ليها خططها وأسعارها، وبتسجّل دخول بحساباتك إنت.'],
      ['بيشتغل مع أنهي أدوات AI؟', 'في شات الستوديو: Codex وGitHub Copilot وOpenCode وAntigravity، وClaude بمفتاح API. في التيرمينال بتاعهم: Claude Code باشتراكك في Claude، وCodex وCopilot وOpenCode. على جهازك: Ollama وLM Studio، وأي موديل بيتكلم بصيغة OpenAI.'],
      ['دوين بيشوف حساباتي أو مفاتيحي؟', 'كل AI بيسجّلك من أداته هو من غير تعديل. ومفتاح الـ API لو ضفته بيتحفظ في خزنة الباسوردات بتاعة جهازك. الستوديو مش بياخد توكنز ولا بيقرا ملفات برامج تانية.'],
      ['بيشتغل على ماك ولينكس؟', 'فيه نسخ للأنظمة التلاتة، بس لحد دلوقتي ويندوز بس هو اللي اتجرب على جهاز حقيقي. والمُسطّبات لسه مش موقّعة. دي أول نسخة beta للناس: قولّنا لقيت إيه.'],
      ['بيشتغل بالعربي؟', 'أيوه. الستوديو من اليمين للشمال من الأول، فاتح أو غامق، وبالإنجليزي كمان.'],
      ['أسطّبه إزاي من التيرمينال؟', `على ويندوز، في PowerShell: ${CMD_WIN}. وعلى ماك أو لينكس: ${CMD_UNIX}. الاتنين بينزّلوا آخر نسخة من GitHub، وتقدر تقرا السكريبت الأول.`],
    ],
  },
};
