"use client";

import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  // The login form reads `twoFactorRedirect` from the sign-in result itself
  // and shows the code step in place, so no redirect page is configured here.
  plugins: [twoFactorClient()],
});

export const { signIn, signOut, useSession, twoFactor } = authClient;
