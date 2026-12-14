// Time Machine settings. This is the only file to edit when you want to change
// which repositories appear on /time-machine or which link a repository opens.

// Repository names (exactly as on GitHub) that should NOT appear on the timeline.
export const HIDDEN_REPOS: string[] = [];

// Use this when a repository's "Website" field on GitHub is empty or wrong.
export const HOMEPAGE_OVERRIDES: Record<string, string> = {
  "stockmarket.io": "https://thestockmarket.io",
  "creativebee.app": "https://creativebee.app",
};

// Hosts that serve this portfolio itself. A site that only allows same-origin
// embedding is still embeddable when it lives on one of these.
export const SELF_HOSTS: string[] = ["avinashthakur.com", "www.avinashthakur.com"];
