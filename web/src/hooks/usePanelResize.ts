import { useEffect, useRef } from 'react';
/** Drag-to-resize for the right panel: pointer capture via window listeners. */
export function usePanelResize(
  width: number,
  onWidthChange: (w: number) => void,
  onResizingChange: (resizing: boolean) => void
) {
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      if (!dragRef.current) return;
      const delta = dragRef.current.startX - e.clientX;
      onWidthChange(dragRef.current.startWidth + delta);
    }
    function onPointerUp() {
      if (!dragRef.current) return;
      dragRef.current = null;
      onResizingChange(false);
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [onWidthChange, onResizingChange]);
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startWidth: width };
    onResizingChange(true);
  }
  return { startResize };
}
