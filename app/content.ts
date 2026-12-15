import { authContent, workspaceContent } from "../features/auth/content";

export { authContent, workspaceContent };

export const appContent = {
  brand: "block-system",
  metadata: {
    title: "block-system — Secure workspace access",
    description: "Sign in or create your block-system account.",
  },
  notFound: {
    status: "404",
    eyebrow: "PAGE NOT FOUND",
    heading: "This page isn’t here.",
    description: "The address may be incorrect, or the page may have moved.",
    signInAction: "Return to sign in",
    footer: "Secure workspace access",
  },
} as const;
