import { Search } from 'lucide-react';

export default function CompactSearch({ label, value, onChange }: { label: string; value: string; onChange(value: string): void }) {
  return (
    <details className="compact-search" open={value ? true : undefined}>
      <summary aria-label={label} title={label}><Search size={20} aria-hidden /></summary>
      <label><input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} /></label>
    </details>
  );
}
