import { useEffect, useState } from "react";
import { Modal } from "../common/Modal";
import { journalService, type JournalDay, type JournalEntryKind } from "../../services/journalService";
import { getArtwork } from "../../assets/artwork";

const GLYPHS: Record<JournalEntryKind, string> = {
  task: "✓",
  moment: "◉",
  collection: "✦",
  project: "⚑",
  idle: "·",
};

/**
 * 团子的日志：点击房间里的角色，翻开小家伙的日记本——
 * 它把每天做的事（任务、瞬间、收藏、项目）都记在上面。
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
    <Modal open={open} onClose={onClose} title="团子的日志" subtitle="小家伙这几天都在忙什么" size="md">
      <div className="journal-character">
        <img src={getArtwork("furniture.character")} alt="团子" className="journal-avatar" />
        <div className="journal-speech">嗨，我是团子！这是我的小本本——每天做了什么都记在上面，快帮我看看吧。</div>
      </div>
      {days === null ? (
        <p className="py-8 text-center text-[13px] text-ink-soft">团子正在翻本本…</p>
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