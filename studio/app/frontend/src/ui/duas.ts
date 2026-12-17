// The duas for the people of Palestine, from the design. The Arabic is shown in
// both languages; English adds the meaning.
export const DUAS = [
  { ar: 'اللهم احفظ أهل فلسطين', en: 'O Allah, protect the people of Palestine.' },
  { ar: 'اللهم أطعم جائعهم وآمن خائفهم', en: 'O Allah, feed their hungry and make their fearful safe.' },
  { ar: 'اللهم اشفِ جرحاهم وارحم شهداءهم', en: 'O Allah, heal their wounded and have mercy on their martyrs.' },
  { ar: 'اللهم كن لهم عونًا ونصيرًا', en: 'O Allah, be their helper and their support.' },
]

export type Dua = (typeof DUAS)[number]

// One dua for the whole session, so the screens and the notes all show the same words in the
// same place and nothing changes size while the person works. A new one is chosen at each launch.
const today: Dua = DUAS[Math.floor(Math.random() * DUAS.length)]
export const randomDua = (): Dua => today
