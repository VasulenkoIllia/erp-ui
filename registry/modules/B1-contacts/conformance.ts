/**
 * Ресурси модуля B1 для перевірки бекенду (`tools/conformance`, ADR-0126): схема відповіді й тіло нового
 * запису. Проект із розширенням бере опис і доповнює: своя схема, обов'язкові поля — у `create`.
 */
import {
  CONTACTS,
  contactSchemaFor,
  ORGANIZATIONS,
  organizationSchemaFor,
  SEGMENTS,
  segmentSchema,
} from "./contract"

export const contactProbe = {
  resource: CONTACTS,
  schema: contactSchemaFor(),
  textField: "name",
  create: (name: string) => ({
    name,
    position: "Менеджер",
    organizationId: null,
    phone: "",
    email: "",
  }),
}

export const organizationProbe = {
  resource: ORGANIZATIONS,
  schema: organizationSchemaFor(),
  textField: "name",
  create: (name: string) => ({
    name,
    type: "legal",
    code: "",
    phone: "",
    email: "",
    city: "Київ",
  }),
}

export const segmentProbe = {
  resource: SEGMENTS,
  schema: segmentSchema,
  textField: "name",
  create: (name: string) => ({ name }),
}

export const contactsConformance = [
  contactProbe,
  organizationProbe,
  segmentProbe,
]
