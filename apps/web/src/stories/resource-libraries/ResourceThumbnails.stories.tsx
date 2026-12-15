import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, within } from "storybook/test"
import { ResourceThumbnail } from "@/common/components/resources/ResourceThumbnail"
import i18n from "@/i18n"
import { ResourcesTable } from "@/studio/features/resource-libraries/components/ResourcesTable"
import { buildResource } from "@/studio/features/resource-libraries/resource-libraries.factory"

/**
 * The picture of each resource of a library. A YouTube link shows the preview of its video, an
 * image shows itself, a link and any other file show an icon in the same frame.
 */
const meta: Meta = {
  title: "resource-libraries/thumbnails",
  parameters: { layout: "padded" },
}

export default meta
type Story = StoryObj

const VIDEO_URL = "https://www.youtube.com/watch?v=aqz-KE-bpKQ"
const SHORT_URL = "https://www.youtube.com/shorts/aqz-KE-bpKQ"

/** A drawn landscape, so the stories need no picture from the network. */
const SAMPLE_PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#bfdbfe"/><circle cx="120" cy="26" r="12" fill="#fde68a"/><path d="M0 90 L45 40 L80 72 L110 50 L160 90 Z" fill="#4ade80"/></svg>',
)}`

const pictureUrl = () => `${window.location.origin}/theme/logo.svg`

const resources = () => [
  buildResource({
    title: "Product tour",
    description: "A five-minute video of the main screens.",
    url: VIDEO_URL,
  }),
  buildResource({
    title: "Quick tip",
    description: "A short video.",
    url: SHORT_URL,
  }),
  buildResource({
    title: "Pricing overview",
    description: "Plans and prices, on the website.",
    url: "https://example.com/pricing",
  }),
  buildResource({
    title: "Brand picture",
    description: "An image given by its link.",
    url: pictureUrl(),
  }),
  buildResource({
    title: "Getting started guide",
    description: "A PDF uploaded to the library.",
    linkType: "file",
    file: {
      fileId: "22222222-2222-4222-8222-222222222222",
      fileName: "getting-started.pdf",
      mimeType: "application/pdf",
    },
  }),
  buildResource({
    title: "A long title that takes more room than the column gives it in a narrow window",
    description: "",
    url: "https://example.com/a/very/long/path/to/a/page/with/a/long/name?and=a&query=string",
  }),
]

const tableProps = {
  organizationId: "00000000-0000-4000-8000-000000000001",
  projectId: "00000000-0000-4000-8000-000000000002",
  resourceLibraryId: "00000000-0000-4000-8000-000000000003",
  onEdit: fn(),
  onDelete: fn(),
}

/** The table of a library, with one resource of each kind. */
export const Table: Story = {
  render: () => (
    <div className="max-w-4xl">
      <ResourcesTable {...tableProps} resources={resources()} />
    </div>
  ),
}

/** A click on a picture opens the preview of its resource. */
export const PreviewFromThumbnail: Story = {
  ...Table,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const [firstThumbnail] = await canvas.findAllByRole("button", {
      name: new RegExp(`^${i18n.t("actions:preview")}`),
    })
    if (!firstThumbnail) throw new Error("No thumbnail button in the table")
    await userEvent.click(firstThumbnail)
    const dialog = await within(document.body).findByRole("dialog")
    await expect(within(dialog).getByText("Product tour")).toBeVisible()
  },
}

/** A library with no resource yet. */
export const EmptyTable: Story = {
  render: () => (
    <div className="max-w-4xl">
      <ResourcesTable {...tableProps} resources={[]} />
    </div>
  ),
}

const kinds = () => [
  { label: "YouTube video", resource: { link: VIDEO_URL } },
  { label: "YouTube short", resource: { link: SHORT_URL } },
  { label: "Image by link", resource: { link: SAMPLE_PICTURE.replace(/$/, "#.svg") } },
  { label: "Uploaded image", resource: { link: pictureUrl(), fileMimeType: "image/svg+xml" } },
  { label: "Link", resource: { link: "https://example.com/pricing" } },
  { label: "Uploaded file", resource: { link: "", fileMimeType: "application/pdf" } },
  {
    label: "Picture that fails to load",
    resource: { link: "https://example.invalid/missing.png" },
  },
  {
    label: "Uploaded image that fails to load",
    resource: { link: "https://example.invalid/missing", fileMimeType: "image/png" },
  },
]

/** Every kind of picture, in the two sizes, with what shows when a picture does not load. */
export const Kinds: Story = {
  render: () => (
    <div className="grid w-fit grid-cols-[auto_auto_auto] items-center gap-x-6 gap-y-3 text-sm">
      {kinds().map((kind) => (
        <div key={kind.label} className="contents">
          <span>{kind.label}</span>
          <ResourceThumbnail resource={kind.resource} />
          <ResourceThumbnail resource={kind.resource} size="md" />
        </div>
      ))}
    </div>
  ),
}
