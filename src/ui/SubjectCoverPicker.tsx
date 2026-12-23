import { ImagePlus, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import { usePrefs } from './prefs';

/** Personal cover images are stored on this device. */
export default function SubjectCoverPicker({ value, onChange }: { value?: string; onChange(value: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const { lang } = usePrefs();
  const ar = lang === 'ar';
  const choose = async (file?: File) => {
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 280;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
      ctx.drawImage(image, (canvas.width - image.width * scale) / 2, (canvas.height - image.height * scale) / 2, image.width * scale, image.height * scale);
      image.close();
      onChange(canvas.toDataURL('image/jpeg', .8));
      setFailed(false);
    } catch { setFailed(true); }
    if (input.current) input.current.value = '';
  };
  return <div className="cover-picker">
    <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void choose(e.target.files?.[0])} />
    <button type="button" className="subject-cover-edit" aria-label={ar ? 'تغيير صورة المقرر على هذا الجهاز' : 'Change course image on this device'} title={ar ? 'تغيير الصورة' : 'Change image'} onClick={() => input.current?.click()}><ImagePlus size={18} aria-hidden /></button>
    {value && <button type="button" className="subject-cover-edit" aria-label={ar ? 'استعادة الصورة' : 'Restore image'} onClick={() => onChange('')}><RotateCcw size={16} aria-hidden /></button>}
    {failed && <span role="alert">{ar ? 'تعذر فتح الصورة' : 'Could not open image'}</span>}
  </div>;
}
