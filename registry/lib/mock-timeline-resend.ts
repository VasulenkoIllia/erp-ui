/**
 * «Надіслати ще раз» у моку стрічки (ADR-0128), частина `lib/mock-timeline`: вихідне повідомлення зі станом `failed`
 * знову стає в чергу. Те, що вже в черзі чи пішло, повертається як є, без другого листа.
 */
import { json } from "@/registry/lib/mock-server"
import {
  changeMockTimeline,
  notifyMockTimeline,
  timelineNotFound,
  type MockTimelineRequest,
} from "@/registry/lib/mock-timeline-store"

export function resendMessage(
  access: MockTimelineRequest,
  entryId: unknown,
  sendLater: (access: MockTimelineRequest, entryId: string) => void,
): Response {
  const found = changeMockTimeline(access.key, ({ entries }) => {
    const entry = entries.find(
      (item) =>
        item.id === entryId &&
        item.kind === "message" &&
        item.direction === "outgoing",
    )
    const isFailed = entry?.status === "failed"
    if (entry && isFailed) {
      entry.status = "queued"
      entry.queuedAt = new Date().toISOString()
    }
    return entry ? { entry: { ...entry }, isFailed } : null
  })
  if (!found) return timelineNotFound()
  if (found.isFailed) {
    notifyMockTimeline(access.resource, access.id, access.companyId)
    sendLater(access, found.entry.id)
  }
  return json(found.entry)
}
