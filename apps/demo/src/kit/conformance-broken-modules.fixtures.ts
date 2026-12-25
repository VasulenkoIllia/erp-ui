import { DOCUMENT_FLAWS } from "./conformance-broken-documents.fixtures"
import { MESSAGE_FLAWS } from "./conformance-broken-messages.fixtures"
import { MONEY_FLAWS } from "./conformance-broken-money.fixtures"
import { SHARED_FLAWS } from "./conformance-broken-shared.fixtures"
import { SUM_FLAWS } from "./conformance-broken-sums.fixtures"

/** Вади сервера з документами, номерами, сумами, періодами, оплатами, масовими діями й журналом. */
export const MODULE_FLAWS = {
  ...DOCUMENT_FLAWS,
  ...SUM_FLAWS,
  ...MONEY_FLAWS,
  ...SHARED_FLAWS,
  ...MESSAGE_FLAWS,
}
