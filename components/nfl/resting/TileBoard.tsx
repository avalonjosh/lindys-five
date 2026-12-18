'use client';

import { useState, type ReactNode } from 'react';

export default function TileBoard({ children, total, shown }: { children: ReactNode; total: number; shown: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-open={open} className="group mt-5">
      <div id="tile-board" className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
        {children}
      </div>
      {total > shown && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="tile-board"
          onClick={() => setOpen((o) => !o)}
          className="mt-3 w-full rounded-full border border-[#c9ccd1] bg-white px-4 py-2 text-sm font-semibold text-[#1c1c1c] hover:bg-[#ebebea] sm:hidden"
        >
          {open ? `Show only the ${shown} most recent` : `Show all ${total} teams`}
        </button>
      )}
    </div>
  );
}
