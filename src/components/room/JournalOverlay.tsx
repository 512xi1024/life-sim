import { useEffect, useState } from "react";
import { Modal } from "../common/Modal";
import { journalService, type JournalDay, type JournalEntryKind } from "../../services/journalService";
import { WITCH_SPRITE } from "../../assets/witchSprite";

const GLYPHS: Record<JournalEntryKind, string> = {
  task: "✓",
  moment: "◉",
  collection: "✦",
  project: "⚑",
  idle: "·",
};

/**
 * 魔女日记：小魔女把你每天做的事（任务、瞬间、收藏、项目）都记在上面。
 */
export function JournalOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [days, setDays] = useState<JournalDay[] | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setDays(null);
    journalService
      .getJournal(7)
      .then((result) => {
        if (active) setDays(result);
      })
      .catch(() => {
        if (active) setDays([]);
      });
    return () => {
      active = false;
    };
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title="魔女日记" subtitle="小魔女替你记下的日子" size="md">
      <div className="journal-character">
        <img src={WITCH_SPRITE} alt="小魔女" className="journal-avatar" />
        <div className="journal-speech">我是守着你的小魔女～每天发生的事，我都帮你记在这里啦。</div>
      </div>
      {days === null ? (
        <p className="py-8 text-center text-[13px] text-ink-soft">小魔女正在翻日记…</p>
      ) : (
        <div className="journal-pages">
          {days.map((day) => (
            <section className="journal-day" key={day.date}>
              <h3 className="journal-day-label">{day.label}</h3>
              <ul className="journal-entries">
                {day.entries.map((entry) => (
                  <li className="journal-entry" key={entry.id}>
                    <span className={`journal-entry-glyph is-${entry.kind}`}>{GLYPHS[entry.kind]}</span>
                    {entry.time ? <span className="journal-entry-time">{entry.time}</span> : null}
                    <span className="journal-entry-text">{entry.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Modal>
  );
}