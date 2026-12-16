/**
 * What goes well shows in green. The app has no success token yet: it takes the greens of
 * Tailwind's palette, as the Studio does, and names them here once.
 */
export const SUCCESS_BADGE_CLASSES =
  "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"

/** A value that stands out as the best one, or as right. */
export const SUCCESS_TEXT_CLASSES = "text-green-700 dark:text-green-400"

/** A progress bar (app-ui's `Progress`) that measures what is right. */
export const SUCCESS_PROGRESS_CLASSES =
  "[&_[data-slot=progress-indicator]]:bg-green-600 dark:[&_[data-slot=progress-indicator]]:bg-green-500"
