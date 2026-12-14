import { VERTEX_LOCATIONS, type VertexLocation } from "@bayes-platform/api-contracts"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@bayes-platform/ui/shad/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/ui/shad/tooltip"
import { ChevronDownIcon, GlobeIcon } from "lucide-react"

const ZONES: Record<VertexLocation, { name: string; detail?: string }> = {
  eu: { name: "Europe (EU)" },
  us: { name: "United States" },
  global: { name: "Global", detail: "No guarantee of location" },
}

/**
 * The zones a workspace allows for a Gemini model. At rest, each zone is its flag, or a globe for
 * the global zone, and a hint names them. A click opens a menu with the full names, to check or
 * uncheck a zone. At least one zone stays checked. Someone who cannot change the zones gets the
 * flags and the hint, without the menu.
 */
export function ModelZones({
  modelName,
  locations,
  canUpdate,
  onChange,
}: {
  modelName: string
  locations: VertexLocation[]
  canUpdate: boolean
  onChange: (locations: VertexLocation[]) => void
}) {
  const names = locations.map(zoneLabel).join(", ")
  const icons = (
    <span className="flex items-center gap-1.5">
      {locations.map((location) => (
        <ZoneIcon key={location} location={location} />
      ))}
    </span>
  )

  if (!canUpdate)
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the hint must open from the keyboard too */}
          <span tabIndex={0} role="img" aria-label={`Zones: ${names}`} className="inline-flex h-7">
            {icons}
          </span>
        </TooltipTrigger>
        <TooltipContent>{names}</TooltipContent>
      </Tooltip>
    )

  // The zones go out in protection order, whatever the order of the clicks.
  const change = (chosen: VertexLocation[]) => {
    const next = VERTEX_LOCATIONS.filter((location) => chosen.includes(location))
    if (next.length > 0) onChange(next)
  }

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            {/* A fixed width, so the column keeps its size when the zones change. */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`Zones of ${modelName}: ${names}`}
              className="h-7 w-28 justify-between px-2"
            >
              {icons}
              <ChevronDownIcon className="size-3.5 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{names}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Where agents may run {modelName}
        </DropdownMenuLabel>
        {VERTEX_LOCATIONS.map((location) => {
          const checked = locations.includes(location)
          return (
            <DropdownMenuCheckboxItem
              key={location}
              checked={checked}
              // The last zone cannot go: a model with no zone could not run.
              disabled={checked && locations.length === 1}
              // The menu stays open, to check several zones in one go.
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={(value) =>
                change(
                  value
                    ? [...locations, location]
                    : locations.filter((current) => current !== location),
                )
              }
            >
              <ZoneIcon location={location} />
              <div className="flex flex-col">
                <span>{ZONES[location].name}</span>
                {ZONES[location].detail && (
                  <span className="text-xs text-muted-foreground">{ZONES[location].detail}</span>
                )}
              </div>
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The name of a zone with what it means, when the name alone does not say it. */
function zoneLabel(location: VertexLocation): string {
  const { name, detail } = ZONES[location]
  return detail ? `${name}: ${detail.toLowerCase()}` : name
}

// The sizes are forced: a button and a menu item give their icons a square size, which would
// shrink a flag.
const FLAG_CLASS_NAME = "h-3.5! w-5! shrink-0 rounded-[2px] ring-1 ring-black/10"

/** The twelve stars of the European flag, as dots on a circle: at this size a star is a dot. */
const EU_STARS = Array.from({ length: 12 }, (_, index) => {
  const angle = (index * Math.PI) / 6
  return { x: 10 + 4.4 * Math.sin(angle), y: 7 - 4.4 * Math.cos(angle) }
})

/** The flag of a zone, or a globe for the global zone. Drawn here, so it looks the same on every system. */
function ZoneIcon({ location }: { location: VertexLocation }) {
  if (location === "global")
    return <GlobeIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
  if (location === "eu")
    return (
      <svg
        viewBox="0 0 20 14"
        role="img"
        aria-label={ZONES[location].name}
        className={FLAG_CLASS_NAME}
      >
        <rect width="20" height="14" fill="#003399" />
        {EU_STARS.map((star) => (
          <circle key={`${star.x}-${star.y}`} cx={star.x} cy={star.y} r="0.75" fill="#FFCC00" />
        ))}
      </svg>
    )
  return (
    <svg
      viewBox="0 0 20 14"
      role="img"
      aria-label={ZONES[location].name}
      className={FLAG_CLASS_NAME}
    >
      <rect width="20" height="14" fill="#FFFFFF" />
      {[0, 4, 8, 12].map((y) => (
        <rect key={y} y={y} width="20" height="2" fill="#B22234" />
      ))}
      <rect width="9" height="8" fill="#3C3B6E" />
      {[2, 4.5, 7].map((x) =>
        [2, 4, 6].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="0.6" fill="#FFFFFF" />),
      )}
    </svg>
  )
}
