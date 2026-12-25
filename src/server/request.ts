import { auth } from './auth';

/** The logged-in account that owns the data in this request, or null. */
export async function ownerFrom(request: Request): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  return session ? `user:${session.user.id}` : null;
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Reads a JSON body, refusing anything over the limit. Returns undefined when it is too big or invalid. */
export async function readJson(request: Request, maxChars: number): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxChars) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
