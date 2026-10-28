import { useState } from 'react';
import { Check, ChevronsUpDown, CircleAlert, UserPlus } from 'lucide-react';
import type { Customer } from '@workspace/api-client-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const digits = (s: string) => s.replace(/\D/g, '');

export function customerMatches(c: Customer, q: string) {
  const t = norm(q.trim());
  if (!t) return true;
  if (norm(c.name).includes(t) || norm(c.phone ?? '').includes(t)) return true;
  const d = digits(q);
  return d.length >= 2 && digits(c.phone ?? '').includes(d);
}

type Props = {
  customers: Customer[] | undefined; isLoading: boolean; isError: boolean; onRetry: () => void;
  selected: Customer | undefined; typedName: string;
  onSelect: (c: Customer) => void; onNewCustomer: () => void;
};

export function CustomerPicker({ customers, isLoading, isError, onRetry, selected, typedName, onSelect, onNewCustomer }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const list = (customers || []).filter((c) => customerMatches(c, query));
  const triggerText = selected ? selected.name : typedName ? `New: ${typedName}` : 'Search saved customers…';
  return <div className="field">
    <span className="field-label" id="customer-picker-label">Customer</span>
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(''); }}>
      <PopoverTrigger asChild>
        <button type="button" role="combobox" aria-expanded={open} aria-labelledby="customer-picker-label" className="control picker-trigger" data-testid="select-invoice-customer">
          <span className={selected || typedName ? '' : 'picker-placeholder'}>{triggerText}</span>
          {selected?.phone && <small className="mono">{selected.phone}</small>}
          <ChevronsUpDown size={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="picker-pop" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={query} onValueChange={setQuery} placeholder="Name or phone…" data-testid="input-customer-search" />
          <CommandList>
            {isLoading ? <div className="picker-state">Loading customers…</div>
              : isError ? <div className="picker-state"><CircleAlert size={14} />Couldn’t load customers <button type="button" className="row-action" onClick={onRetry}>Retry</button></div>
              : <>
                {!list.length && <CommandEmpty>{customers?.length ? 'No customer matches.' : 'No saved customers yet.'}</CommandEmpty>}
                {list.length > 0 && <CommandGroup heading={`Saved customers · ${list.length}`}>
                  {list.map((c) => <CommandItem key={c.id} value={String(c.id)} onSelect={() => { onSelect(c); setOpen(false); setQuery(''); }} data-testid={`option-customer-${c.id}`}>
                    <Check size={14} style={{ opacity: selected?.id === c.id ? 1 : 0 }} />
                    <span className="picker-opt"><b>{c.name}</b><small>{[c.phone, c.location].filter(Boolean).join(' · ') || 'No phone added'}</small></span>
                  </CommandItem>)}
                </CommandGroup>}
              </>}
            <CommandGroup>
              <CommandItem value="__new__" onSelect={() => { onNewCustomer(); setOpen(false); setQuery(''); }} data-testid="option-new-customer">
                <UserPlus size={14} /><span>Enter a new customer</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
    <small className="field-hint">{selected ? 'Saved customer selected — details filled in below.' : 'Pick a saved customer, or type a new one below.'}</small>
  </div>;
}
