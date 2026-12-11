import React, { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';

interface ApiKeyModalProps {
  isOpen: boolean;
  initialKey: string;
  onSave: (key: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  initialKey,
  onSave,
  onClear,
  onClose,
}) => {
  const [value, setValue] = useState(initialKey);

  useEffect(() => {
    if (isOpen) {
      setValue(initialKey);
    }
  }, [initialKey, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#242936] bg-[#12151C] shadow-[0_24px_48px_rgba(0,0,0,0.65)] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#242936] flex items-center justify-between bg-[#151922]">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#3B82F6]" strokeWidth={1.5} />
            <h2 className="text-[13.5px] font-semibold text-[#F4F4F5]">
              Optional Gemini API Key
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#9CA3AF] hover:text-[#F4F4F5] hover:bg-[#1E2330] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#9CA3AF]">
            CiteGraph runs 100% locally in your browser without an API key using its deterministic Graph-RAG engine. Providing a Gemini API key enables optional LLM synthesis and structured claim extraction for uploaded PDFs.
          </p>

          <div>
            <label
              htmlFor="gemini-api-key"
              className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#9CA3AF] mb-1.5"
            >
              API Key (stored in localStorage only)
            </label>
            <input
              id="gemini-api-key"
              type="password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="AIza... or AQ...."
              className="w-full rounded-lg border border-[#242936] bg-[#0A0C10] px-3 py-2 font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#242936] bg-[#151922] flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setValue('');
              onClear();
              onClose();
            }}
            className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-1.5 text-[12px] font-medium text-[#FCA5A5] hover:bg-[#EF4444]/20 cursor-pointer"
          >
            Clear Key
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#242936] bg-[#181C25] px-3 py-1.5 text-[12px] font-medium text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(value);
                onClose();
              }}
              className="rounded-lg bg-[#F4F4F5] px-3.5 py-1.5 text-[12px] font-semibold text-[#0A0C10] hover:bg-white cursor-pointer"
            >
              Save Key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
