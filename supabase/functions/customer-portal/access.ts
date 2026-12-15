type PortalUser = { id: string; email?: string; email_confirmed_at?: string | null };
/** Only a signed-in account whose email ownership was confirmed can identify a portal customer. */
export async function verifiedPortalEmail(auth: { getUser: (token: string) => Promise<{data: {user: PortalUser | null}; error: unknown}> }, authorization: string | null): Promise<string | null> {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token=authorization.slice(7).trim(); if(!token) return null;
  const {data,error}=await auth.getUser(token);
  if (error || !data.user?.email_confirmed_at) return null;
  return data.user.email?.trim().toLowerCase() || null;
}

export function portalReportArgs(email: string): { p_email: string } {
  return { p_email: email };
}
