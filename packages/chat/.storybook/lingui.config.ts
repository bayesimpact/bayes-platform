// Read by Lingui's Vite plugin in Storybook alone, which compiles a catalog it finds here: the
// chat's and app-ui's, which the language of the toolbar loads as an app does. Nothing extracts
// with it: the apps write these catalogs (apps/desk/lingui.config.ts).
export default {
  sourceLocale: "en",
  locales: ["en", "fr", "de", "it", "es", "pl"],
  catalogs: [
    { path: "<rootDir>/../src/locales/{locale}", include: [] },
    { path: "<rootDir>/../../app-ui/src/locales/{locale}", include: [] },
  ],
}
