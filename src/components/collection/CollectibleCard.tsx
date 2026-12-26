import { Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { formatDateLabel, toDateKey } from "../../domain/date";
import { describeRule } from "../../domain/unlockText";
import {
  COLLECTIBLE_CATEGORY_LABELS,
  type CollectibleTemplate,
  type UnlockRule,
  type UserCollectible,
} from "../../types";
import { cx } from "../../utils/cx";

interface CollectibleCardProps {
  template: CollectibleTemplate;
  owned?: UserCollectible;
  rule?: UnlockRule;
  placed?: boolean;
}

export function CollectibleCard({ template, owned, rule, placed = false }: CollectibleCardProps) {
  const obtained = Boolean(owned);
  return (
    <Link
      to={`/collection/${template.id}`}
      className="card group relative flex flex-col items-center px-2.5 pb-3 pt-7 text-center transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-forest"
      aria-label={`${template.name}，${obtained ? "已获得" : "未获得"}${placed ? "，已摆放在房间" : ""}`}
    >
      <span
        className={cx(
          "absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
          obtained ? "bg-sage-soft text-forest-deep" : "bg-paper-deep text-ink-soft",
        )}
      >
        {!obtained && <Lock size={10} aria-hidden />}
        {obtained ? "已获得" : "未获得"}
      </span>
      {placed && (
        <span className="absolute right-2 top-2 rounded-full bg-terracotta-soft px-2 py-0.5 text-[10.5px] font-semibold text-[#8f5e43]">
          房间中
        </span>
      )}

      <div className="relative flex h-[104px] w-[104px] items-center justify-center sm:h-[116px] sm:w-[116px]">
        <img
          src={obtained ? template.imageUrl : (template.silhouetteUrl ?? template.imageUrl)}
          alt={obtained ? template.name : `${template.name}的剪影`}
          className={cx(
            "h-full w-full rounded-[24px] object-contain transition-transform duration-300 group-hover:scale-[1.04]",
            !obtained && "silhouette",
          )}
          draggable={false}
        />
      </div>

      <div className="mt-2 text-[13.5px] font-semibold leading-tight text-ink">{template.name}</div>
      <div className="mt-0.5 text-[11.5px] text-ink-soft">
        {COLLECTIBLE_CATEGORY_LABELS[template.category]}
        {template.rarity ? ` · ${template.rarity}` : ""}
      </div>
      <div className="mt-1.5 w-full text-[11px] leading-snug text-ink-faint">
        {owned ? (
          <span>获得于 {formatDateLabel(toDateKey(new Date(owned.obtainedAt)))}</span>
        ) : (
          <span className="line-clamp-2">{describeRule(rule)}</span>
        )}
      </div>
    </Link>
  );
}
