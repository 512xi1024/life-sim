import { Lock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GamePage } from "../components/layout/GamePage";
import { describeRule } from "../domain/unlockText";
import { REWARD_SETS } from "../domain/rewardSets";
import type { CollectibleTemplate, UnlockRule, UserCollectible } from "../types";
import { useCollectionStore } from "../stores/useCollectionStore";
import { sound } from "../services/soundService";
import { cx } from "../utils/cx";

const PAGE_SIZE = 8;
const SET_LABELS: Record<string, string> = {
  set_birds: "鸟类组",
  set_flowers: "花卉组",
  set_stars: "星光组",
  set_cards: "时光收藏卡",
  set_furniture: "家具组",
};

function rarityStars(rarity?: string): string {
  switch (rarity) {
    case "普通":
      return "★";
    case "珍贵":
      return "★★";
    case "稀有":
    case "限定":
      return "★★★";
    case "纪念":
      return "★★";
    default:
      return "★";
  }
}

function sourceLabel(
  own: UserCollectible | undefined,
  rule: UnlockRule | undefined,
): string {
  if (own) {
    switch (own.sourceType) {
      case "task":
        return "来源：完成任务";
      case "moment":
        return "来源：记录生活瞬间";
      case "project":
        return "来源：长期项目奖励";
      default:
        return rule ? `来源：${describeRule(rule)}` : "来源：特别获得";
    }
  }
  if (rule) return describeRule(rule);
  return "尚未解锁";
}

/** 收藏图鉴（Figma「收藏图鉴」）：蜂蜜橡木展示柜 + 奖励套装筛选。 */
export function CollectionPage() {
  const navigate = useNavigate();
  const [setId, setSetId] = useState<string>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const templates = useCollectionStore((s) => s.templates);
  const owned = useCollectionStore((s) => s.owned);
  const rules = useCollectionStore((s) => s.rules);
  const loading = useCollectionStore((s) => s.loading);
  const loaded = useCollectionStore((s) => s.loaded);
  const error = useCollectionStore((s) => s.error);

  useEffect(() => {
    void useCollectionStore.getState().load();
  }, []);

  const ownedByTemplate = useMemo(() => new Map(owned.map((o) => [o.templateId, o])), [owned]);
  const ruleMap = useMemo(() => new Map(rules.map((r) => [r.id, r])), [rules]);

  const filtered = useMemo(() => {
    if (setId === "all") return templates;
    const set = REWARD_SETS.find((item) => item.id === setId);
    if (!set) return templates;
    const ids = new Set(set.templateIds);
    return templates.filter((template) => ids.has(template.id));
  }, [templates, setId]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [setId]);

  const shown = filtered.slice(0, visible);
  const shelves = useMemo(() => {
    const groups: CollectibleTemplate[][] = [];
    for (let i = 0; i < shown.length; i += 4) groups.push(shown.slice(i, i + 4));
    return groups;
  }, [shown]);

  const total = templates.length;
  const ownedCount = templates.filter((template) => ownedByTemplate.has(template.id)).length;

  return (
    <GamePage
      tone="#c9e6cf"
      icon="/ui/home/collection.webp"
      title="收藏图鉴"
      subtitle={`已获得 ${ownedCount} / ${total}`}
      actions={
        <>
          <button
            type="button"
            className={cx("qp-tab", setId === "all" && "is-active")}
            onClick={() => {
              setSetId("all");
              sound.play("click");
            }}
          >
            全部
          </button>
          {REWARD_SETS.map((set) => (
            <button
              key={set.id}
              type="button"
              className={cx("qp-tab", setId === set.id && "is-active")}
              onClick={() => {
                setSetId(set.id);
                sound.play("click");
              }}
            >
              {SET_LABELS[set.id] ?? set.name}
            </button>
          ))}
        </>
      }
    >
      <div className="qp-scroll co-scroll">
        {loading && !loaded && <div className="qp-empty">正在擦拭展示柜…</div>}
        {!loading && error && !loaded && <div className="qp-empty">{error}</div>}
        {loaded && filtered.length === 0 && (
          <div className="qp-empty">这个套装下还没有藏品，换个分类看看吧。</div>
        )}
        {filtered.length > 0 && (
          <div className="co-cabinet">
            {shelves.map((shelf, shelfIndex) => (
              <div key={shelfIndex} className="co-shelf">
                {shelf.map((template) => {
                  const own = ownedByTemplate.get(template.id);
                  const isOwned = Boolean(own);
                  const rule = template.unlockRuleId ? ruleMap.get(template.unlockRuleId) : undefined;
                  return (
                    <button
                      key={template.id}
                      type="button"
                      className={cx("co-item", !isOwned && "is-locked")}
                      onClick={() => {
                        sound.play("open");
                        navigate(`/collection/${template.id}`);
                      }}
                      aria-label={`${template.name}${isOwned ? "（已获得）" : "（未解锁）"}`}
                    >
                      <img className="co-art" src={template.imageUrl} alt="" draggable={false} />
                      {!isOwned && (
                        <span className="co-lock" aria-hidden>
                          <Lock size={22} />
                        </span>
                      )}
                      <span className="co-plaque">
                        <span className="co-name-row">
                          <span className="co-name">{template.name}</span>
                          <span className="co-stars">{rarityStars(template.rarity)}</span>
                        </span>
                        <span className="co-source">{sourceLabel(own, rule)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
            {visible < filtered.length && (
              <button
                type="button"
                className="qp-btn ghost small co-more"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
              >
                还有 {filtered.length - visible} 件，继续翻柜子
              </button>
            )}
          </div>
        )}
      </div>
    </GamePage>
  );
}
