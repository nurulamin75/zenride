// OAuth client IDs are public by design (they ship inside every app and web page),
// so they live in the repo. An env var still overrides them for other projects.
export const GOOGLE_WEB_CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '343947684646-4edp8uujpiibmqlf7lmbd902ggfl9390.apps.googleusercontent.com'

export const GOOGLE_IOS_CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID || '343947684646-n27pr43qeh3n1o4rmin7upnvhn5cs9mf.apps.googleusercontent.com'

/** Inbox for suggestions, bug reports, and feature requests from Settings. */
export const CONTACT_EMAIL = 'hello@thenurulamin.com'
