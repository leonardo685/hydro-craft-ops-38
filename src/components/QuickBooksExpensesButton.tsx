import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {supabase} from '@/integrations/supabase/client';
import {useEmpresa} from '@/contexts/EmpresaContext';
import {useCategoriasFinanceiras} from '@/hooks/use-categorias-financeiras';
import {supportsQuickBooks} from '@/lib/company-features';
import {QUICKBOOKS} from '@/lib/quickbooks';
import {QuickBooksPanel} from '@/components/QuickBooksPanel';
import {StatementReconciliation} from '@/components/StatementReconciliation';

/** Shortcut to connect QuickBooks, bring its new expenses and approve them, from any finance page. */
export function QuickBooksExpensesButton({onReconciled}:{onReconciled:()=>void}){
 const {empresaAtual}=useEmpresa();const empresaId=empresaAtual?.id;
 const enabled=!!empresaId&&supportsQuickBooks(empresaAtual?.nome);
 const [open,setOpen]=useState(false);
 const {categorias,refetch:refetchCategories}=useCategoriasFinanceiras();
 // Shares the 'extrato-transacoes' prefix so syncing or approving refreshes the number.
 const waiting=useQuery({queryKey:['extrato-transacoes',empresaId,'quickbooks-waiting'],enabled,queryFn:async()=>{
  const {count,error}=await supabase.from('extrato_transacoes').select('id',{count:'exact',head:true}).eq('empresa_id',empresaId!).eq('origem',QUICKBOOKS).eq('status','pendente');
  if(error)throw error;return count||0;}});
 if(!enabled)return null;
 return <>
  <Button variant="outline" onClick={()=>setOpen(true)}>QuickBooks expenses{!!waiting.data&&<Badge className="ml-2" aria-label={`${waiting.data} waiting for approval`}>{waiting.data}</Badge>}</Button>
  <Dialog open={open} onOpenChange={setOpen}>
   <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
    <DialogHeader><DialogTitle>QuickBooks expenses</DialogTitle><DialogDescription>Connect QuickBooks, bring in new expenses and approve them into your cash flow.</DialogDescription></DialogHeader>
    {open&&<><QuickBooksPanel/><StatementReconciliation quickbooksOnly categorias={categorias} onReconciled={onReconciled} onCategoriesChanged={refetchCategories}/></>}
   </DialogContent>
  </Dialog>
 </>;
}
