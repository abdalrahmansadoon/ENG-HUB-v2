// شعار Enghub: أربع شرائح حادة. اللونان من --logo-a و--logo-b فيتبدّلان مع الثيم (كحلي وأزرق فاتحاً، أبيض وسماوي داكناً).
export default function Logo({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={['logo', className].filter(Boolean).join(' ')} aria-hidden="true" focusable="false">
      <path className="lg-a" d="M0 5.4 25.6 23 70.6 11.1 27 54.8 0 33.9ZM100 94.6 74.4 77 29.4 88.9 73 45.2 100 66.1Z" />
      <path className="lg-b" d="M100 0.1 63.3 37 78.9 50.7 100 35.8ZM0 99.9 36.7 63 21.1 49.3 0 64.2Z" />
    </svg>
  );
}
