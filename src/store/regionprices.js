// The Store tab's real-money prices by currency (store/currency.js holds them in US cents). The client formats the price
// with its own locale from the catalog service's currencyCode, so a German player read "9,99 $" for a price Epic gave them
// in euros.
// 🟡 Core's table, from Epic's 2020 price points as remembered, not from a recorded catalog: euro prices are the dollar
// ones' numbers; sterling prices are their own.
const currencies = ["USD", "EUR", "GBP"];
export const storeCurrencyValue = (value) => (value === "auto" || currencies.includes(value) ? value : undefined);

const sterlingPence = { 499: 399, 799: 649, 999: 799, 1999: 1599, 3199: 2499, 7999: 6499 };
export const priceIn = (cents, currency) => (currency === "GBP" ? sterlingPence[cents] ?? Math.round(cents * 0.8) : cents);

const euroRegions = new Set(["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"]);
// A bare language is taken for its euro country; "es-419" and "en" say nothing of the euro.
const countryOfLanguage = { de: "DE", fr: "FR", it: "IT", es: "ES", nl: "NL", fi: "FI", el: "GR", pt: "PT" };
const languageTags = (req) => [req.query?.locale, req.get?.("x-epicgames-language"), String(req.get?.("accept-language") ?? "").split(/[,;]/)[0]];

function currencyOfTag(tag) {
  const [language, region] = String(tag ?? "").trim().split(/[-_]/);
  if (!language) return null;
  if (region) {
    const code = region.toUpperCase();
    return code === "GB" ? "GBP" : euroRegions.has(code) ? "EUR" : "USD";
  }
  return Object.hasOwn(countryOfLanguage, language.toLowerCase()) ? "EUR" : language.toLowerCase() === "en" ? "USD" : null;
}

// The country Core gives an account, which it doesn't ask of anyone: that of the language the game asks in when the table
// has a price for it, else the US.
export function requestCountry(req) {
  for (const tag of languageTags(req)) {
    const [language, region] = String(tag ?? "").trim().split(/[-_]/);
    const country = region?.toUpperCase() ?? (Object.hasOwn(countryOfLanguage, language.toLowerCase()) ? countryOfLanguage[language.toLowerCase()] : "");
    if (country === "GB" || euroRegions.has(country)) return country;
  }
  return "US";
}

// The currency for a request: the host's setting, else the first the game says of its player (country, locale or its
// language headers), else dollars. "US" may only be requestCountry's fallback, so the language still decides then.
export function requestCurrency(req, setting = "auto") {
  if (currencies.includes(setting)) return setting;
  const country = String(req.query?.country ?? "").toUpperCase();
  if (country && country !== "US") return country === "GB" ? "GBP" : euroRegions.has(country) ? "EUR" : "USD";
  for (const tag of languageTags(req)) {
    const currency = currencyOfTag(tag);
    if (currency) return currency;
  }
  return "USD";
}
