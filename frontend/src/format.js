const currency = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const dateTime = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short' });

/** The API sends amounts as exact decimal strings ("149.90"); they are converted only for display. */
export function formatMoney(amount) {
  return currency.format(Number(amount));
}

export function formatDate(iso) {
  return dateTime.format(new Date(iso));
}
