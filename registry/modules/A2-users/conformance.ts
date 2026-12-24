/**
 * Люди компанії модуля A2 для перевірки бекенду (`tools/conformance`, ADR-0126): поле `people` драйвера.
 * Проект із полями розширення бере свою схему: `{ ...usersConformance, schema: userSchemaFor(extension) }`.
 */
import { userDirectoryEntrySchema, userSchemaFor } from "./contract"

export const usersConformance = {
  schema: userSchemaFor(),
  directorySchema: userDirectoryEntrySchema,
}
