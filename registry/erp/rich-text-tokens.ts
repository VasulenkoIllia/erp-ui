/**
 * Підсвічені мітки `{customer.name}` у полі тексту (ADR-0128), частина `erp/rich-text-editor`. Мітка — звичайний
 * текст документа: її видно декорацією ProseMirror, а в значення поля нічого не додається. Файл іде в лінивий
 * чанк редактора.
 */
import * as React from "react"
import { Extension, type Editor } from "@tiptap/core"
import type { Node as EditorNode } from "@tiptap/pm/model"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

import {
  richTextTokenClasses,
  type RichTextTokenTone,
} from "@/registry/erp/rich-text-styles"
import { letterTokensIn } from "@/registry/lib/letter-variables"

/** Як показати мітку: `filled` — є в переліку, `missing` — без значення чи невідома. */
export type RichTextTokenLook = (key: string) => RichTextTokenTone

const TOKENS_KEY = new PluginKey<DecorationSet>("erp-ui-tokens")

/** Згадка й розрив рядка займають одну позицію документа й стільки ж місця в тексті: мітка через них не йде. */
const LEAF = "\ufffc"

/** Тримач вигляду: редактор створюється раз, а перелік змінних приходить і пізніше. */
export interface TokenLooks {
  readonly current: () => RichTextTokenLook | null
  /** `false` — вигляд той самий, перемальовувати нічого. */
  readonly change: (look: RichTextTokenLook | null) => boolean
}

export function createTokenLooks(
  initial: RichTextTokenLook | null,
): TokenLooks {
  let look = initial
  return {
    current: () => look,
    change: (next) => {
      const isChanged = next !== look
      look = next
      return isChanged
    },
  }
}

function decorate(doc: EditorNode, looks: TokenLooks): DecorationSet {
  const look = looks.current()
  if (!look) return DecorationSet.empty
  const decorations: Decoration[] = []
  doc.descendants((node, position) => {
    if (!node.isTextblock) return true
    const text = node.textBetween(0, node.content.size, LEAF, LEAF)
    for (const { key, start, end } of letterTokensIn(text)) {
      const from = position + 1 + start
      const tone = look(key)
      decorations.push(
        Decoration.inline(from, position + 1 + end, {
          class: richTextTokenClasses[tone],
          "data-slot": "rich-text-token",
          "data-tone": tone,
        }),
      )
    }
    return false
  })
  return DecorationSet.create(doc, decorations)
}

export const createTokensExtension = (looks: TokenLooks) =>
  Extension.create({
    name: "erpUiTokens",
    addProseMirrorPlugins: () => [
      new Plugin<DecorationSet>({
        key: TOKENS_KEY,
        state: {
          init: (_, state) => decorate(state.doc, looks),
          apply: (transaction, current) =>
            transaction.docChanged || transaction.getMeta(TOKENS_KEY)
              ? decorate(transaction.doc, looks)
              : current,
        },
        props: { decorations: (state) => TOKENS_KEY.getState(state) },
      }),
    ],
  })

/** Перемалювати мітки: змінився перелік змінних, а не текст. */
function refreshTokens(editor: Editor) {
  editor.view.dispatch(
    editor.state.tr.setMeta(TOKENS_KEY, true).setMeta("addToHistory", false),
  )
}

/** Новий перелік змінних перефарбовує мітки, не чіпаючи тексту й курсора. */
export function useTokenLook(
  editor: Editor,
  tokens: TokenLooks,
  look: RichTextTokenLook | undefined,
) {
  React.useEffect(() => {
    if (tokens.change(look ?? null)) refreshTokens(editor)
  }, [editor, tokens, look])
}
