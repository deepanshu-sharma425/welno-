import { expo } from '@better-auth/expo';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { neonDialect } from './neon-dialect.ts';

const databaseUrl = process.env.DATABASE_URL;
const secret = process.env.BETTER_AUTH_SECRET;
const googleId = process.env.GOOGLE_CLIENT_ID;
const googleSecret = process.env.GOOGLE_CLIENT_SECRET;
if (!databaseUrl || !secret) throw new Error('DATABASE_URL and BETTER_AUTH_SECRET must be set');
const development = process.env.NODE_ENV === 'development';

export const authOptions = {
  database: { dialect: neonDialect(databaseUrl), type: 'postgres' },
  secret,
  // Without a public address, use whichever one the request came in on. Fine locally; set it when deployed.
  baseURL: process.env.BETTER_AUTH_URL || undefined,
  trustedOrigins: ['fitnessapp://', ...(development ? ['exp://', 'exp://**'] : [])],
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  socialProviders: googleId && googleSecret
    ? { google: { clientId: googleId, clientSecret: googleSecret, prompt: 'select_account' } }
    : {},
  // Emails aren't verified, so someone could sign up with an address they don't own.
  // Never attach a Google login to such an account.
  account: { accountLinking: { disableImplicitLinking: true } },
  session: { cookieCache: { enabled: true, maxAge: 300 } },
  rateLimit: { enabled: true, storage: 'database' },
  advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
  plugins: [expo()],
} satisfies BetterAuthOptions;

export const auth = betterAuth(authOptions);
