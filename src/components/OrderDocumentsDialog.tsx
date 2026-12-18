import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useEmpresa } from '@/contexts/EmpresaContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';

/** Attaching a document never saves or transitions the order itself. */
export function OrderDocumentsDialog({ ordemId }: { ordemId: string }) {
  const { empresaAtual } = useEmpresa();
  const { language } = useLanguage();
  const en = language === 'en';
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const inputId = useId();
  const client = useQueryClient();
  const key = ['order-documents', empresaAtual?.id, ordemId];
  const documents = useQuery({
    queryKey: key,
    enabled: open && !!empresaAtual?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('documentos_ordem')
        .select('id,nome_arquivo').eq('empresa_id', empresaAtual!.id)
        .eq('ordem_servico_id', ordemId).order('created_at');
      if (error) throw error;
      return data;
    },
  });
  const upload = useMutation({
    mutationFn: async () => {
      if (!empresaAtual?.id) throw new Error(en ? 'Select a company.' : 'Selecione uma empresa.');
      // Verify the selected order belongs to the current company before uploading.
      const { data: order, error } = await supabase.from('ordens_servico').select('id')
        .eq('empresa_id', empresaAtual.id).eq('id', ordemId).single();
      if (error || !order) throw new Error(en ? 'Order unavailable for this company.' : 'Ordem indisponível nesta empresa.');
      for (const file of files) {
        const path = `${empresaAtual.id}/${ordemId}/${crypto.randomUUID()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const bucket = supabase.storage.from('documentos-tecnicos');
        const { error: storageError } = await bucket.upload(path, file);
        if (storageError) throw new Error(`${file.name}: ${storageError.message}`);
        const { data: url } = bucket.getPublicUrl(path);
        const { error: saveError } = await supabase.from('documentos_ordem').insert({
          empresa_id: empresaAtual.id, ordem_servico_id: ordemId,
          nome_arquivo: file.name, tipo_arquivo: file.type || 'application/octet-stream',
          tamanho_bytes: file.size, arquivo_url: url.publicUrl,
        });
        if (saveError) {
          await bucket.remove([path]);
          throw new Error(`${file.name}: ${saveError.message}`);
        }
        // A retry only sends files which were not saved successfully.
        setFiles(current => current.filter(item => item !== file));
        await client.invalidateQueries({ queryKey: key });
      }
    },
  });
  return <Dialog open={open} onOpenChange={value => { if (!upload.isPending) setOpen(value); }}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><FileText className="mr-2 h-4 w-4" />{en ? 'Attach files' : 'Anexar arquivos'}</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{en ? 'Technical documents' : 'Documentos técnicos'}</DialogTitle>
        <DialogDescription>{en ? 'Attach drawings and files without changing the production stage.' : 'Anexe desenhos e arquivos sem mudar a etapa de produção.'}</DialogDescription>
      </DialogHeader>
      {documents.isPending && <p>{en ? 'Loading…' : 'Carregando…'}</p>}
      {documents.isError && <p role="alert">{en ? 'Could not load documents.' : 'Não foi possível carregar os documentos.'}</p>}
      <ul className="max-h-48 overflow-auto text-sm">{documents.data?.map(doc => <li key={doc.id} className="break-all py-1">{doc.nome_arquivo}</li>)}</ul>
      <label htmlFor={inputId} className="text-sm font-medium">{en ? 'Choose files' : 'Selecionar arquivos'}</label>
      <input id={inputId} type="file" multiple disabled={upload.isPending} onChange={event => {
        setFiles(Array.from(event.target.files || [])); upload.reset();
      }} />
      <ul className="text-sm">{files.map((file, i) => <li key={i} className="break-all">{file.name}</li>)}</ul>
      {upload.isError && <p role="alert" className="text-destructive">{en ? 'Attachment failed. Unsaved files remain selected.' : 'Falha ao anexar. Os arquivos não salvos continuam selecionados.'} {upload.error.message}</p>}
      {upload.isSuccess && files.length === 0 && <p role="status">{en ? 'Files attached.' : 'Arquivos anexados.'}</p>}
      <Button disabled={!files.length || upload.isPending || documents.isError} onClick={() => upload.mutate()}>
        {upload.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{en ? 'Save attachments' : 'Salvar anexos'}
      </Button>
    </DialogContent>
  </Dialog>;
}