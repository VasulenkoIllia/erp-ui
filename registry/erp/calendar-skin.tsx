// erp-ui: основа — FullCalendar shadcn-registry/monarch-event-calendar, ui/event-calendar-views.tsx (7.1.5, 28.11.2026)
import * as React from "react"
import FullCalendar, {
  type CalendarOptions,
  type DayCellInfo,
} from "@fullcalendar/react"
import "@fullcalendar/react/skeleton.css"

import { cn } from "@/registry/lib/utils"

/**
 * Частина erp/event-calendar (лінивий чанк): FullCalendar 7 з класами токенів теми (UI08, ADR-0105). Ставиться разом
 * з erp/event-calendar; напряму його не підключають.
 *
 * Правки erp-ui проти основи:
 * - подія — тло з 15 % кольору людини, смуга кольору збоку й текст `foreground` (контраст тексту не залежить від
 *   кольору людини); у переліку дня й списку — кружечок кольору;
 * - фокус — суцільне кільце 2 px `--ring` усередині події (подія в клітинці з `overflow: hidden`);
 * - «сьогодні» — `primary` з `primary-foreground`, як вибраний день у полі дати;
 * - без зміни тривалості (краї подій), фонових подій, номерів тижнів і кількох місяців: календар їх не дає;
 * - найменший текст — `text-xs`, без довільних розмірів (check-tokens).
 */

// erp-ui: фокус усередині події — кільце не обрізається клітинкою.
const FOCUS_INSET =
  "outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"

const getShortDayCellBottomClass = (info: DayCellInfo) =>
  cn(!info.isNarrow && "min-h-px")

// erp-ui: подія в місяці й числа днів — не нижчі за 24 px (WCAG 2.5.8): дві події поспіль не перекриваються.
const dayRowCommonClasses: CalendarOptions = {
  listItemEventClass: (info) =>
    cn("mb-px min-h-6 rounded-sm p-px", info.isNarrow ? "mx-px" : "mx-0.5"),
  listItemEventBeforeClass: (info) =>
    cn("border-4", info.isNarrow ? "ms-0.5" : "ms-1"),
  listItemEventInnerClass: (info) =>
    cn("text-xs", info.isNarrow ? "py-px" : "py-0.5"),
  listItemEventTimeClass: (info) =>
    cn(
      info.isNarrow ? "ps-0.5" : "ps-1",
      "shrink-1 overflow-hidden whitespace-nowrap",
    ),
  listItemEventTitleClass: (info) =>
    cn(
      info.isNarrow ? "px-0.5" : "px-1",
      "shrink-100 overflow-hidden font-medium whitespace-nowrap",
    ),
  rowEventClass: (info) =>
    cn("min-h-6", info.isStart && "ms-px", info.isEnd && "me-px"),
  rowEventInnerClass: (info) => cn(info.isNarrow ? "py-px" : "py-0.5"),
  rowMoreLinkClass: (info) =>
    cn(
      "mb-px rounded-sm border hover:bg-accent hover:text-accent-foreground",
      info.isNarrow ? "mx-px border-primary" : "mx-0.5 border-transparent",
    ),
  rowMoreLinkInnerClass: (info) =>
    cn("text-xs", info.isNarrow ? "px-0.5 py-px" : "px-1 py-0.5"),
}

export type CalendarSkinProps = CalendarOptions &
  Required<Pick<CalendarOptions, "popoverCloseContent">> & {
    // erp-ui: клік по порожньому місцю створює подію (ADR-0122) — рука на днях і годинах.
    canCreate?: boolean
  }

// erp-ui: memo — меню, вікно й рядок стану календаря не перемальовують сітку (опції від власника стабільні).
export const CalendarSkin = React.memo(function CalendarSkin({
  views: userViews,
  canCreate = false,
  ...restOptions
}: CalendarSkinProps) {
  return (
    <FullCalendar
      eventShortHeight={50}
      eventColor="var(--primary)"
      eventContrastColor="var(--foreground)"
      eventClass={(info) =>
        cn(
          FOCUS_INSET,
          info.isDragging && "shadow-md",
          // erp-ui: подія, яку переносять, ще не на сервері — блідіша.
          info.event.extendedProps.isMoving === true && "opacity-60",
        )
      }
      listItemEventClass={(info) =>
        cn("items-center", info.isSelected ? "bg-accent" : "hover:bg-accent")
      }
      listItemEventBeforeClass="rounded-full border-(--fc-event-color)"
      listItemEventInnerClass="flex flex-row items-center"
      // erp-ui: тло з кольору людини, смуга збоку, текст foreground (а не заливка з контрастним текстом).
      blockEventClass={(info) =>
        cn(
          "group relative border-(--fc-event-color) bg-(--fc-event-color)/15 hover:bg-(--fc-event-color)/25",
          !info.isSelected && info.isDragging && "opacity-75",
        )
      }
      blockEventInnerClass="text-foreground"
      blockEventTimeClass="overflow-hidden whitespace-nowrap"
      blockEventTitleClass="overflow-hidden whitespace-nowrap"
      rowEventClass={(info) =>
        cn(
          "mb-px",
          info.isStart ? "rounded-s-sm border-s-4" : !info.isNarrow && "ms-2",
          info.isEnd ? "rounded-e-sm" : !info.isNarrow && "me-2",
        )
      }
      rowEventInnerClass={(info) =>
        cn("flex flex-row items-center text-xs", info.isNarrow && "px-0.5")
      }
      rowEventTimeClass={(info) =>
        cn("shrink-1 font-medium", info.isNarrow ? "ps-0.5" : "ps-1")
      }
      rowEventTitleClass={(info) =>
        cn("shrink-100", info.isNarrow ? "px-0.5" : "px-1")
      }
      columnEventTitleSticky={false}
      columnEventClass={(info) =>
        cn(
          "border-s-4 ring ring-background",
          info.isStart && "rounded-t-sm",
          info.isEnd && "mb-px rounded-b-sm",
        )
      }
      columnEventInnerClass={(info) =>
        cn(
          "flex text-xs",
          info.isShort
            ? "flex-row items-center gap-1 p-1"
            : ["flex-col", info.isNarrow ? "px-1 py-0.5" : "px-2 py-1"],
        )
      }
      columnEventTimeClass={(info) =>
        // erp-ui: на низькій події час обрізається, а не налазить на ім'я.
        cn("order-1 shrink-100 overflow-hidden", !info.isShort && "pb-0.5")
      }
      columnEventTitleClass={(info) =>
        cn("shrink-1 font-medium", !info.isShort && "py-0.5")
      }
      moreLinkClass={FOCUS_INSET}
      moreLinkInnerClass="overflow-hidden whitespace-nowrap"
      columnMoreLinkClass="mb-px rounded-sm border border-border bg-muted ring ring-background hover:bg-accent"
      columnMoreLinkInnerClass="p-1 text-xs"
      dayHeaderAlign="center"
      dayHeaderClass={(info) =>
        cn("justify-center", info.isDisabled && !info.inPopover && "bg-muted")
      }
      dayHeaderInnerClass={cn(
        "group mx-2 mt-2 flex flex-col items-center",
        FOCUS_RING,
      )}
      dayHeaderContent={(info) => (
        <>
          {info.weekdayText ? (
            <div className="text-xs text-muted-foreground uppercase">
              {info.weekdayText}
            </div>
          ) : null}
          {info.dayNumberText ? (
            <div
              className={cn(
                "m-0.5 flex flex-row items-center justify-center rounded-full",
                info.isNarrow ? "size-7 text-base" : "size-8 text-lg",
                // erp-ui: «сьогодні» — пара токенів primary з перевіреним контрастом.
                info.isToday
                  ? "bg-primary text-primary-foreground"
                  : info.hasNavLink &&
                      "group-hover:bg-accent group-hover:text-accent-foreground",
              )}
            >
              {info.dayNumberText}
            </div>
          ) : null}
        </>
      )}
      dayCellClass={(info) =>
        cn(
          "border",
          info.isDisabled && "bg-muted",
          canCreate && !info.inPopover && "cursor-pointer",
        )
      }
      dayCellTopClass={(info) =>
        cn(
          "flex flex-row",
          info.isNarrow ? "min-h-px justify-end" : "min-h-0.5 justify-center",
        )
      }
      dayCellTopInnerClass={(info) =>
        cn(
          "flex flex-row items-center justify-center rounded-full whitespace-nowrap",
          info.isNarrow ? "m-px h-6 text-xs" : "m-1.5 h-6 text-sm",
          info.text === info.dayNumberText
            ? "w-6"
            : info.isNarrow
              ? "px-1"
              : "px-2",
          info.isToday
            ? "bg-primary text-primary-foreground"
            : info.hasNavLink && "hover:bg-accent hover:text-accent-foreground",
          info.hasNavLink && FOCUS_RING,
          info.isOther && !info.isToday && "text-muted-foreground",
          info.monthText && "font-semibold",
        )
      }
      dayCellInnerClass={(info) => cn(info.inPopover && "p-2")}
      popoverFormat={{ day: "numeric", weekday: "short" }}
      popoverClass="pointer-events-auto m-1 min-w-60 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg"
      popoverCloseClass={cn(
        "group absolute end-2 top-2 size-8 items-center justify-center rounded-full hover:bg-accent",
        FOCUS_RING,
      )}
      dayLaneClass={(info) =>
        cn(
          "border",
          info.isDisabled && "bg-muted",
          canCreate && "cursor-pointer",
        )
      }
      dayLaneInnerClass={(info) =>
        info.isStack ? "m-1" : info.isNarrow ? "mx-px" : "ms-0.5 me-2"
      }
      slotLaneClass={(info) => cn("border", info.isMinor && "border-dotted")}
      listDayFormat={{ day: "numeric" }}
      listDayAltFormat={{ month: "short", weekday: "short", forceCommas: true }}
      listDayClass={(info) =>
        cn(!info.isLast && "border-b", "flex flex-row items-start")
      }
      // erp-ui: на вузькому календарі (@container у erp/event-calendar) день і подія в стовпчик, щоб назва вміщалась.
      listDayHeaderClass="flex min-h-9 w-1/3 max-w-44 shrink-0 flex-row items-center gap-2 p-2 @max-md:w-auto @max-md:flex-col @max-md:gap-0"
      listDayHeaderInnerClass={(info) =>
        cn(
          !info.level
            ? [
                "flex h-9 flex-row items-center rounded-full text-lg",
                info.text === info.dayNumberText
                  ? "w-9 justify-center"
                  : "px-3",
                info.isToday
                  ? "bg-primary text-primary-foreground"
                  : info.hasNavLink &&
                    "hover:bg-accent hover:text-accent-foreground",
              ]
            : ["text-xs uppercase", info.hasNavLink && "hover:underline"],
          info.hasNavLink && FOCUS_RING,
        )
      }
      listDayBodyClass="min-w-0 grow gap-1 py-2"
      tableHeaderClass="bg-background"
      fillerClass={(info) =>
        cn("border opacity-50", info.inTableHeader && "border-transparent")
      }
      dayNarrowWidth={100}
      dayHeaderRowClass="border"
      dayRowClass="border"
      navLinkClass={FOCUS_RING}
      nonBusinessHoursClass="bg-muted"
      highlightClass="bg-accent"
      nowIndicatorLineClass="-m-px border border-destructive"
      nowIndicatorDotClass="-m-1.5 size-0 rounded-full border-6 border-destructive ring-2 ring-background"
      views={{
        ...userViews,
        dayGrid: {
          ...dayRowCommonClasses,
          dayCellBottomClass: getShortDayCellBottomClass,
          ...userViews?.dayGrid,
        },
        timeGrid: {
          ...dayRowCommonClasses,
          dayCellBottomClass: "min-h-4",
          allDayHeaderClass: "items-center justify-end",
          allDayHeaderInnerClass: (info) =>
            cn("m-2 text-end", info.isNarrow ? "text-xs" : "text-sm"),
          allDayDividerClass: "border-b",
          slotHeaderClass: (info) =>
            cn(
              "w-2 justify-end self-end border",
              info.isMinor && "border-dotted",
            ),
          slotHeaderInnerClass: (info) =>
            cn(
              "relative my-2 ms-2 me-3 text-muted-foreground",
              info.isNarrow ? "-top-4 text-xs" : "-top-5 text-sm",
              info.isFirst && "hidden",
            ),
          slotHeaderDividerClass: (info) =>
            cn(
              "border-e",
              info.inTableHeader &&
                info.options.dayMinWidth === undefined &&
                "border-transparent",
            ),
          ...userViews?.timeGrid,
        },
        list: {
          listItemEventClass: "group gap-2 rounded-s-full p-2",
          listItemEventBeforeClass: "mx-2 border-5",
          listItemEventInnerClass:
            "gap-2 text-sm @max-md:flex-col @max-md:items-start @max-md:gap-0",
          // erp-ui: час — однакова ширина (назви одна під одною), а не половина рядка; на вузькому — над назвою.
          listItemEventTimeClass:
            "w-24 shrink-0 overflow-hidden text-ellipsis whitespace-nowrap tabular-nums @max-md:w-auto",
          listItemEventTitleClass:
            "min-w-0 grow overflow-hidden whitespace-nowrap",
          noEventsClass: "flex grow flex-col items-center justify-center",
          noEventsInnerClass: "py-16 text-muted-foreground",
          ...userViews?.list,
        },
      }}
      {...restOptions}
    />
  )
})
