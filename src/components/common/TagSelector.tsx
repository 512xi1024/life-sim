import { Plus, X } from "lucide-react";
import { useState } from "react";

interface TagSelectorProps {
  value: string[];
  onChange: (value: string[]) => void;
  suggestions?: string[];
  max?: number;
  placeholder?: string;
}

/** 标签选择：可点选已有标签，也可输入新标签（回车 / 逗号 / 添加按钮） */
export function TagSelector({
  value,
  onChange,
  suggestions = [],
  max = 10,
  placeholder = "输入标签后回车",
}: TagSelectorProps) {
  const [draft, setDraft] = useState("");

  const add = (raw: string) => {
    const name = raw.trim().replace(/^#/, "").slice(0, 20);
    setDraft("");
    if (!name) return;
    if (value.includes(name)) return;
    if (value.length >= max) return;
    onChange([...value, name]);
  };

  const remove = (name: string) => onChange(value.filter((v) => v !== name));
  const trimmed = draft.trim().replace(/^#/, "");
  const available = suggestions.filter((s) => !value.includes(s)).slice(0, 12);

  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span key={tag} className="chip chip-sage !min-h-[32px] !pl-2.5 !pr-1 text-[13px]">
              #{tag}
              <button
                type="button"
                onClick={() => remove(tag)}
                className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full hover:bg-forest/15"
                aria-label={`移除标签 ${tag}`}
              >
                <X size={14} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-1.5">
        <input
          value={draft}
          onChange={(event) => {
            const next = event.target.value;
            if (/[,，]$/.test(next)) add(next.slice(0, -1));
            else setDraft(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            }
          }}
          placeholder={placeholder}
          className="input"
          maxLength={24}
        />
        <button
          type="button"
          className="icon-btn solid shrink-0"
          onClick={() => add(draft)}
          disabled={!trimmed || value.length >= max || value.includes(trimmed)}
          aria-label="添加标签"
        >
          <Plus size={18} />
        </button>
      </div>
      {available.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {available.map((tag) => (
            <button
              key={tag}
              type="button"
              className="chip chip-outline chip-btn"
              onClick={() => add(tag)}
              disabled={value.length >= max}
            >
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
