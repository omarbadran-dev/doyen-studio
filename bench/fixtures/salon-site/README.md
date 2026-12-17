# Reem Rose Beauty Lounge — website

Marketing site for a beauty lounge in Dubai: home page, services and prices, and a
"Book Now" page. English is the main language; Arabic (right to left) is the second.
Most visitors are on phones.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build
npm run preview  # serve the production build
```

In development, `/api` is proxied to the booking API on `http://localhost:8787`
(see `vite.config.ts`). You do not need the API running to work on the pages.

## How it is organised

```
docs/brief.md            The brief agreed with the client (partly in Arabic)
docs/api.md              The booking API contract
src/App.tsx              Header, language toggle, navigation, footer, phone "Book" bar
src/screens/             One file per page: Home, Services, Book
src/components/          Shared pieces: Button, Field (label + hint + error), PriceTag
src/data/services.ts     Categories, services (price, duration) and specialists
src/data/salon.ts        Contact details
src/i18n/strings.ts      Every piece of visible text, in English and Arabic
src/i18n/LanguageContext.tsx   Current language, text direction, `useLang()`
src/lib/api.ts           The only place that talks to the booking API
src/lib/money.ts         VAT rate and AED formatting
src/lib/time.ts          Opening hours and small time helpers
src/lib/route.ts         Hash routing (`#/`, `#/services`, `#/book`)
src/styles.css           All styles; brand colours are the variables at the top
```

## House rules

- **Text**: nothing the visitor reads is written inside a component. Add it to
  `src/i18n/strings.ts` in both languages and read it through `useLang()`.
- **Prices**: always through `PriceTag` / `formatAED`, so the format stays the same
  everywhere.
- **Forms**: use `Field` and `Button` so labels, errors and sizes match.
- **API**: all calls go through `src/lib/api.ts`.
- **Dependencies**: do not add packages without asking first.
- **Colours**: use the variables in `src/styles.css`. Taupe text is only readable on
  ivory or white; gold is decoration, not text.
