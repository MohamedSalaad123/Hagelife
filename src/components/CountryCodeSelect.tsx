import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, Search } from 'lucide-react';
import {
  findCountryMatch,
  formatCountryDisplay,
  formatCountryLabel,
  GLOBAL_COUNTRIES,
  type CountryItem,
} from '../lib/countries.ts';

interface CountryCodeSelectProps {
  value: string;
  onChange: (formattedValue: string, item?: CountryItem) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  id?: string;
  compact?: boolean;
}

export const CountryCodeSelect: React.FC<CountryCodeSelectProps> = ({
  value,
  onChange,
  placeholder = '+252 — Somalia',
  searchPlaceholder = 'Search +252 or country...',
  id,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const displayValue = useMemo(() => formatCountryDisplay(value), [value]);
  const selectedMatch = useMemo(() => findCountryMatch(value), [value]);

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOBAL_COUNTRIES;
    return GLOBAL_COUNTRIES.filter((c) => {
      const label = formatCountryLabel(c).toLowerCase();
      return (
        label.includes(q) ||
        c.dialCode.toLowerCase().includes(q) ||
        c.dialCode.replace(/[^0-9]/g, '').includes(q.replace(/[^0-9]/g, '') || '__nomatch__') ||
        c.name.toLowerCase().includes(q)
      );
    });
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchRef.current?.focus(), 10);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full ${compact ? 'min-h-[42px]' : 'min-h-[44px]'} flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-left text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A] transition-colors`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <MapPin className="h-4 w-4 text-[#16A37A] shrink-0" />
          <span className={`truncate ${displayValue ? '' : 'text-slate-400'}`}>
            {displayValue || placeholder}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute z-50 mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-8 pr-3 text-xs text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No country found
              </div>
            ) : (
              filteredCountries.map((c) => {
                const label = formatCountryLabel(c);
                const isSelected = selectedMatch
                  ? selectedMatch.iso === c.iso
                  : displayValue === label;
                return (
                  <button
                    key={`${c.iso}-${c.dialCode}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(label, c);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#16A37A]/15 text-[#16A37A] font-semibold'
                        : 'text-[#101827] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <span className="font-mono font-semibold text-[#16A37A] shrink-0">{c.dialCode}</span>
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{c.iso}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
