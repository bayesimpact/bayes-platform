import { SidebarContent } from "@bayes-platform/ui/shad/sidebar"
import { useScrollEdges } from "@/common/hooks/use-scroll-edges"

/**
 * The sidebar's body, which scrolls. Its entries dissolve into its bottom edge while more of
 * them are hidden below, so a list cut between two entries does not look complete. A group marks
 * the top edge itself, with a heading that stays in view.
 */
export function SidebarScrollContent({ children }: { children?: React.ReactNode }) {
  const { ref, hasMoreBelow } = useScrollEdges()
  return (
    <SidebarContent
      ref={ref}
      data-more-below={hasMoreBelow || undefined}
      // A mask, not an overlay: it takes no click and follows whatever is behind the sidebar.
      // The scroll padding keeps an entry the keyboard reaches out of the fade and of a heading
      // that stays in view.
      className="scroll-pt-10 scroll-pb-10 [--fade-bottom:0px] data-more-below:[--fade-bottom:2.5rem] [mask-image:linear-gradient(to_bottom,black_calc(100%_-_var(--fade-bottom)),transparent)]"
    >
      {children}
    </SidebarContent>
  )
}
