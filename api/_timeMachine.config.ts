// Time Machine settings. This is the only file to edit when you want to change
// which repositories appear on /time-machine or which link a repository opens.

// Repository names (exactly as on GitHub) that should NOT appear on the timeline.
export const HIDDEN_REPOS: string[] = [];

// Fallback addresses, used only while a repository's "Website" field on GitHub is empty.
// A link set on GitHub always takes over, wherever that site is hosted.
export const HOMEPAGE_OVERRIDES: Record<string, string> = {
  "creativebee.app": "https://creativebee.app",
  "stockmarket.io": "https://stockmarket-io-one.vercel.app",
  "To-Do-List": "https://to-do-list-six-iota-86.vercel.app",
  "SPG-Canteen": "https://spg-canteen.vercel.app",
  "creatorbyte.in": "https://creatorbyte-in.vercel.app",
  "creativebee-nextjs": "https://creativebee-nextjs.vercel.app",
  "StockSage": "https://stocksage-pink.vercel.app",
  "Real-Estate-CRM-2.0": "https://real-estate-crm-2-rho.vercel.app",
  "voice-chat": "https://voice-chat-six-nu.vercel.app",
};

// Shown on the card of a repository that has no live site, in place of the default text.
export const NOT_HOSTED_REASONS: Record<string, string> = {
  "yoyo-media": "This project needs its own server and database, so it is not hosted here.",
};

// Hosts that serve this portfolio itself. A site that only allows same-origin
// embedding is still embeddable when it lives on one of these.
export const SELF_HOSTS: string[] = ["avinashthakur.com", "www.avinashthakur.com"];
