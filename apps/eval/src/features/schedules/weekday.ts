import type { I18n } from "@lingui/core"

/** January 7, 2024 was a Sunday, the first day in the schedule contract. */
export const weekdayName = (i18n: I18n, weekday: number) =>
  i18n.date(new Date(2024, 0, 7 + weekday), { weekday: "long" })
