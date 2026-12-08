import { supabase } from '@/integrations/supabase/client';

export async function invokeDeliverySignature<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('delivery-signature', { body });
  if (error) {
    let message = error.message;
    const response = (error as any).context;
    if (response?.clone) {
      try {
        const payload = await response.clone().json();
        if (payload?.error) message = payload.error;
      } catch { /* retain the transport error */ }
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
