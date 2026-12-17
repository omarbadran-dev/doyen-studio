# Arabic and right to left

Arabic is a first-class version of the site, not a mirrored afterthought.

- `<html lang="ar" dir="rtl">` on Arabic pages; the language switch leads to the same page in the
  other language.
- **Latin words inside Arabic stay whole and in order.** Wrap brand names, emails, URLs, phone
  numbers and prices in `<bdi>` or an element with `dir="ltr"`. Never split a Latin name into
  separately animated inline boxes: in right-to-left text they are laid out right to left and
  "Luci Luna" reads "Luna Luci".
- **No letter-spacing and no uppercase styling on Arabic.** Spaced capitals are a Latin device;
  spacing pulls joined letters apart.
- **A real Arabic font** in the stack for `:lang(ar)`. A Latin display font has no Arabic letters,
  so the browser falls back to whatever is installed.
- **More line height** for Arabic headings than for Latin ones, or diacritics and tall letters are
  cut off.
- Digits follow the brand decision (Latin digits are common for prices). Mixed text such as
  "+971 50 …" stays left to right.
- Mirror direction-dependent icons (arrows, progress, carousels). Do not mirror icons whose meaning
  does not depend on direction (play, check, logos).
- Natural Arabic, not a literal translation. If the approved Arabic for a key claim is missing,
  mark it for review rather than writing one.
- Check both languages at 320, 390, 768 and 1440 px: `doyen audit --pages=/en/,/ar/`.

`doyen audit` and `doyen check` catch reversed Latin names, letter-spacing on Arabic and Arabic
drawn in a fallback font.
