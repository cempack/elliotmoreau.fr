"use client";

import { Paper } from "./Paper";

/**
 * Mail (the /contact app): the sheet in the typewriter (Paper). Letters always
 * leave from the site, never through the visitor's own mail app.
 *
 * `mailReady`: the server has a mailbox; a preview without one plays the whole
 * thing and says so. `turnstileKey`: Cloudflare Turnstile's site key, when the
 * server checks that a letter comes from a person.
 */
export function MailApp(props: { mailReady?: boolean; turnstileKey?: string }) {
  return <Paper {...props} />;
}
