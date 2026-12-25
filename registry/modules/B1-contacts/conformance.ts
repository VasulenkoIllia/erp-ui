/**
 * Ресурси модуля B1 для перевірки бекенду (`tools/conformance`, ADR-0126): схема відповіді й тіло нового
 * запису. Значення не порожні: порожнє сервер повернув би й тоді, коли поле мовчки відкинув. Проект із розширенням бере опис і доповнює: своя схема, обов'язкові поля — у `create`.
 */
import {
  CONTACTS,
  contactSchemaFor,
  ORGANIZATIONS,
  organizationSchemaFor,
  RESPONSIBLE_ID,
  SEGMENTS,
  segmentSchema,
} from "./contract"

export const organizationProbe = {
  resource: ORGANIZATIONS,
  schema: organizationSchemaFor(),
  textField: "name",
  responsibleField: RESPONSIBLE_ID,
  pins: true,
  create: (name: string) => ({
    name,
    type: "legal",
    code: "",
    phone: "+380441234567",
    email: "conformance@erp-ui.example",
    city: "Київ",
  }),
}

export const contactProbe = {
  resource: CONTACTS,
  schema: contactSchemaFor(),
  textField: "name",
  responsibleField: RESPONSIBLE_ID,
  links: { organizationId: organizationProbe },
  pins: true,
  create: (name: string) => ({
    name,
    position: "Менеджер",
    organizationId: null,
    phone: "+380441234567",
    email: "conformance@erp-ui.example",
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
