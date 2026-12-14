export type ModelVendorMarkProps = {
  /** The heading a model is listed under: its vendor, or the workspace for an added model. */
  heading: string
}

/** A neutral mark with the first letter of the heading, so the groups read at a glance. */
export function ModelVendorMark({ heading }: ModelVendorMarkProps) {
  return (
    <span
      aria-hidden
      className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground"
    >
      {heading.charAt(0).toUpperCase()}
    </span>
  )
}
