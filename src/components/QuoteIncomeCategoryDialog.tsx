import { useState } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CategoriaFinanceira } from '@/hooks/use-categorias-financeiras';
import { hasFailedEnglishTranslation, hasPendingEnglishTranslation } from '@/lib/automatic-english';

type Props = {
  english: boolean;
  disabled?: boolean;
  categorias: CategoriaFinanceira[];
  adicionarCategoria: (value: Omit<CategoriaFinanceira, 'id' | 'codigo' | 'cor'>) => Promise<CategoriaFinanceira | null>;
  onCreated: (id: string) => void;
};

export function QuoteIncomeCategoryDialog({ english, disabled, categorias, adicionarCategoria, onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [parent, setParent] = useState('none');
  const [busy, setBusy] = useState(false);
  const parents = categorias.filter(c => c.tipo === 'mae' && c.classificacao === 'entrada' && !/n[aã]o operacion/i.test(c.nome));
  const text = (en: string, pt: string) => english ? en : pt;
  const save = async () => {
    if (busy || !name.trim()) return;
    if (hasPendingEnglishTranslation() || hasFailedEnglishTranslation()) {
      toast.error(text('Finish translating the text before saving.', 'Conclua a tradução do texto antes de salvar.'));
      return;
    }
    if (parent !== 'none' && !parents.some(c => c.id === parent)) return;
    setBusy(true);
    try {
      const created = await adicionarCategoria({ nome: name.trim(), classificacao: 'entrada', tipo: parent === 'none' ? 'mae' : 'filha', ...(parent !== 'none' ? { categoriaMaeId: parent } : {}) });
      if (!created) return;
      onCreated(created.id);
      setOpen(false);
      setName('');
      setParent('none');
    } finally { setBusy(false); }
  };
  return <>
    <Button type="button" variant="outline" size="sm" className="mt-2" disabled={disabled} onClick={() => setOpen(true)}>
      <Plus className="h-4 w-4 mr-2" />{text('Add income category', 'Adicionar categoria de entrada')}
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text('New income category', 'Nova categoria de entrada')}</DialogTitle>
          <DialogDescription>{text('Create a category and select it for this quote. It will also be available in Finance.', 'Crie uma categoria e selecione-a neste orçamento. Ela também ficará disponível no financeiro.')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="quote-category-parent">{text('Main category', 'Categoria mãe')}</Label>
            <Select value={parent} onValueChange={setParent} disabled={busy}>
              <SelectTrigger id="quote-category-parent"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{text('Create a main category', 'Criar categoria mãe')}</SelectItem>
                {parents.map(c => <SelectItem key={c.id} value={c.id}>{c.codigo} - {c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="quote-service-category-description">{text('Category name', 'Nome da categoria')}</Label>
            <Input id="quote-service-category-description" value={name} onChange={e => setName(e.target.value)} disabled={busy} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>{text('Cancel', 'Cancelar')}</Button>
          <Button type="button" disabled={busy || !name.trim()} onClick={() => void save()}>{busy ? text('Saving…', 'Salvando…') : text('Create and select', 'Criar e selecionar')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}