import {
  composeStories,
  type Meta,
  type StoryObj,
  setProjectAnnotations,
} from "@storybook/react-vite"
import { render, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import { type ChatStoryParameters, serveStoryWorld } from "./story-api"

// The specs read the English source of each message (setup.ts): the loader of the preview, which
// loads a catalog through Lingui's Vite plugin, is left out, and the world of each story is served
// as it would serve it.
setProjectAnnotations({
  ...previewAnnotations,
  loaders: [
    ({ parameters }) => {
      const chatParameters: ChatStoryParameters | undefined = parameters.chat
      serveStoryWorld(chatParameters)
    },
  ],
})

/** A file of stories: its meta, and its stories by name. */
type StoryModule = { default: Meta } & Record<string, StoryObj>

const storyModules = import.meta.glob<StoryModule>("./*.stories.tsx", { eager: true })

/** Every story of the Storybook, by its file and its name. */
const STORIES = Object.entries(storyModules).flatMap(([path, storyModule]) =>
  Object.entries(composeStories(storyModule)).map(
    ([name, Story]) => [`${path.replace(/^\.\/|\.stories\.tsx$/g, "")} ${name}`, Story] as const,
  ),
)

describe("the stories of the chat", () => {
  it("cover each component of the package", () => {
    const componentNames = Object.keys(import.meta.glob("../components/*.tsx"))
      .map((path) => path.replace(/^\.\.\/components\/|\.tsx$/g, ""))
      .filter((name) => !name.endsWith(".spec"))
    const storyNames = Object.keys(storyModules).map((path) =>
      path.replace(/^\.\/|\.stories\.tsx$/g, ""),
    )
    expect(componentNames.filter((name) => !storyNames.includes(name))).toEqual([])
  })

  // The plays are left out: they act as a person does, which the browser shows better. Some
  // stories render nothing on purpose (a navigator below its minimum, apps with no HTML).
  it.each(STORIES)("%s renders without an error", async (_name, Story) => {
    const reactErrors = vi.spyOn(console, "error")
    await Story.load()
    render(<Story />)

    await waitFor(() =>
      expect(
        reactErrors.mock.calls.filter(([message]) => /React|Warning:/.test(String(message))),
      ).toEqual([]),
    )
  })
})
