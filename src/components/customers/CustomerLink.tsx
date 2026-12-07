import { Button } from '@/components/ui/button';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
export function CustomerLink({name,customerId}:{name:string;customerId?:string|null}) {
 const {empresaAtual}=useEmpresa();const {hasPermission}=useAuth();const navigate=useNavigate();
 const open=async()=>{
  if(!empresaAtual?.id)return;
  if(customerId){navigate(`/customers/${customerId}`);return;}
  const {data,error}=await supabase.from('clientes').select('id').eq('empresa_id',empresaAtual.id).eq('nome',name).limit(2);
  if(error){toast.error('Unable to open customer');return;}
  if(data?.length===1&&data[0])navigate(`/customers/${data[0].id}`);else navigate(`/customers?search=${encodeURIComponent(name)}`);
 };
 if(!hasPermission('cadastros'))return <span>{name}</span>;
 return <Button variant="link" className="p-0 h-auto justify-start text-left whitespace-normal break-words font-medium" title="View and edit customer" onClick={()=>void open()}>{name}</Button>;
}
