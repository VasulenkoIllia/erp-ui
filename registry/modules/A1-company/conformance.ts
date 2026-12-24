/**
 * Валюти й курси модуля A1 для перевірки бекенду (`tools/conformance`, ADR-0126): поле `rates` драйвера, а не
 * `resources` — валюта й курс не мають довільного тексту, за яким ходять правила списку.
 */
import {
  CURRENCIES,
  currencySchema,
  EXCHANGE_RATES,
  rateSchemaFor,
} from "./contract"

export const ratesConformance = {
  currencies: { resource: CURRENCIES, schema: currencySchema },
  rates: { resource: EXCHANGE_RATES, schema: rateSchemaFor() },
}
