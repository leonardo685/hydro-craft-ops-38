import { supabase } from "@/integrations/supabase/client";

/** Downloads a stored company file through the backend, as the signed-in team member. */
export async function fetchStoredFile(fileUrl: string, fileName: string): Promise<Blob> {
  const url = new URL(fileUrl);
  const project = new URL(import.meta.env.VITE_SUPABASE_URL);
  // External files are fetched in the browser, never by the backend with elevated credentials.
  if (url.origin !== project.origin) {
    const external = await fetch(url.href);
    if (!external.ok) throw new Error("Erro ao baixar arquivo");
    return external.blob();
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to download this file");
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/download-file`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ fileUrl, fileName }),
  });
  if (!response.ok) throw new Error("Erro ao baixar arquivo");
  return response.blob();
}
