import { useLang } from '../i18n/LanguageContext';
import { formatAED } from '../lib/money';

interface PriceTagProps {
  /** AED before VAT, or null when the client has not confirmed the price yet. */
  price: number | null;
  /** Show it as a starting price. */
  from?: boolean;
}

/** The one place a menu price becomes text, so every page shows prices the same way. */
export function PriceTag({ price, from = false }: PriceTagProps) {
  const { t } = useLang();
  if (price === null) return <span className="price price-pending">{t.price.onRequest}</span>;
  return (
    <span className="price">
      {from && <span className="price-from">{t.price.from} </span>}
      {/* Amounts stay left-to-right inside Arabic text. */}
      <bdi dir="ltr">{formatAED(price)}</bdi>
    </span>
  );
}
