import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { WITCH_SPRITE } from "../../assets/witchSprite";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { sound } from "../../services/soundService";
import { useUserStore } from "../../stores/useUserStore";

/**
 * 开场引导故事（V2 方向，见 docs/LIFE-SIM 开场故事.md）。
 *
 * 小女巫第一人称：她忘了加固森林里的临时住所，大风一来彻底坏掉了——
 * 引出核心循环「每天打卡 / 番茄钟熬制魔药 → 积攒能量 → 变出材料与掉落物 → 修好并装扮小屋」。
 *
 * 基调：温柔陪伴、无惩罚、不引入数值系统；可跳过；完成后（或跳过后）不再显示。
 */
const STORY_PANELS: string[] = [
  "哎呀……这下要完蛋了，早知道我就早早准备了！！!",
  "我来到这片森林，搭起这座临时住所，之后天天出门玩，把「加固房子」忘得一干二净。",
  "明明知道后面可能会有恶劣天气……结果大风一来，住所彻底坏掉了。真是材料到用时方恨少啊。",
  "不过没关系！每天坚持打卡、完成专注，就能一点点积攒能量和法力。用番茄钟「熬制魔药」，魔药熬好后，就能变出材料和掉落物，来按照你的想法自由装扮吧~",
  "这里没有ddl和失败惩罚。你随时可以停下来休息，而我会一直陪在你身边。\n\n——准备好了吗？我们一起熬今天的第一锅魔药吧！",
];

export function OnboardingStory() {
  const navigate = useNavigate();
  const completeOnboarding = useUserStore((s) => s.completeOnboarding);
  const trapRef = useFocusTrap<HTMLDivElement>(true);
  const [step, setStep] = useState(0);
  const isLast = step === STORY_PANELS.length - 1;

  /** 收尾：写入「已完成引导」；goHome=true 时导航回首页（引导完回到小屋，自习室/熬药由首页再进入） */
  const finish = (goHome: boolean) => {
    void completeOnboarding().catch(() => {});
    if (goHome) {
      sound.play("open");
      navigate("/");
    }
  };

  const advance = () => {
    if (isLast) {
      finish(true);
    } else {
      sound.play("open");
      setStep((s) => s + 1);
    }
  };

  return (
    <div
      ref={trapRef}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto px-4 py-8"
      style={{ background: "linear-gradient(180deg, #31403a 0%, #41493b 48%, #5a5142 100%)" }}
      role="dialog"
      aria-modal="true"
      aria-label="开场引导"
    >
      <motion.img
        src={WITCH_SPRITE}
        alt="小女巫"
        className="h-28 w-28 shrink-0 object-contain sm:h-32 sm:w-32"
        style={{ filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.35))" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, -7, 0] }}
        transition={{
          opacity: { duration: 0.5 },
          y: { duration: 3.2, repeat: Infinity, ease: "easeInOut" },
        }}
        draggable={false}
      />

      <div className="card card-pad mt-6 w-full max-w-[500px] text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={step}
            className="min-h-[104px] whitespace-pre-line text-[15px] leading-relaxed text-ink"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35 }}
          >
            {STORY_PANELS[step]}
          </motion.p>
        </AnimatePresence>

        <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden>
          {STORY_PANELS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === step ? "w-4 bg-forest" : "w-1.5 bg-ink/20"}`}
            />
          ))}
        </div>

        <button type="button" className="btn btn-primary mt-5 w-full" onClick={advance}>
          {isLast ? "进入我的小屋" : "继续"}
        </button>

        {!isLast && (
          <button
            type="button"
            className="mt-3 text-[12px] text-ink-faint underline-offset-2 hover:underline"
            onClick={() => finish(false)}
          >
            先跳过引导
          </button>
        )}
      </div>
    </div>
  );
}