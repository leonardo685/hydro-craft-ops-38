export async function verifiedPortalEmail(auth: { getUser: (token: string) => Promise<{data: {user: {id: string; email?: string} | null}; error: unknown}> }, authorization: string | null): Promise<string | null> {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token=authorization.slice(7).trim(); if(!token) return null;
  const {data,error}=await auth.getUser(token);
  return error ? null : data.user?.email?.trim().toLowerCase() || null;
}

export function portalReportArgs(email: string): { p_email: string } {
  return { p_email: email };
}
