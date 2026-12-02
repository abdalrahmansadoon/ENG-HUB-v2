/** لا تظهر قائمة المتصفح (الزر الأيمن أو الضغط المطول) إلا في حقول الكتابة، حيث يحتاج اللصق. */
const editable = 'textarea, [contenteditable=""], [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="file"], [type="range"], [type="button"], [type="submit"])';
/** ما يفتح الضغط المطول عليه قائمة على شاشة اللمس. نص المحتوى ليس منها حتى يبقى تحديده ونسخه. */
const controls = 'a, button, img, video, summary, label, .appbar, .tabbar, .side, .c-app, .segmented';

export interface Target { closest(selector: string): unknown }
export function blocksMenu(target: Target, touch: boolean) {
  if (target.closest(editable)) return false;
  return !touch || !!target.closest(controls);
}

export function quietContextMenu() {
  addEventListener('contextmenu', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    // كروم يذكر مصدر الحدث، وغيره يعرف من نوع المؤشر الأساسي.
    const source = (event as Partial<PointerEvent>).pointerType;
    const touch = source ? source === 'touch' : matchMedia('(pointer: coarse)').matches;
    if (blocksMenu(target, touch)) event.preventDefault();
  });
}
