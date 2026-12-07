export async function verifiedPortalUser(auth: { getUser: (token: string) => Promise<{data: {user: {id: string} | null}; error: unknown}> }, authorization: string | null): Promise<string | null> {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token=authorization.slice(7).trim(); if(!token) return null;
  const {data,error}=await auth.getUser(token);
  return error ? null : data.user?.id || null;
}
