// author: Khoa Phan <https://www.pldkhoa.dev>

"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type HTMLAttributes,
  type PropsWithChildren,
} from "react";
import {
  motion,
  useScroll,
  useTransform,
  type MotionValue,
  type UseScrollOptions,
} from "motion/react";

import { cn } from "@/lib/utils";

interface StackingCardsProps
  extends PropsWithChildren, HTMLAttributes<HTMLDivElement> {
  scrollOptions?: UseScrollOptions;
  scaleMultiplier?: number;
  totalCards: number;
  /**
   * [site edit] Where the browser runs scroll-driven animations itself
   * (ViewTimeline), hand it the cards' scale: the same scale over the same
   * stretch of scroll, run by the browser in step with the scroll, with no
   * script on any scroll frame. Elsewhere, and when absent (published), the
   * scale follows useScroll as before.
   */
  native?: boolean;
}

// [site edit] The browser's own view timeline, where it has one (not yet in TypeScript's DOM types).
type ViewTimelineCtor = new (options: { subject: Element; axis?: "block" | "inline" }) => AnimationTimeline;
const viewTimeline = () =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as { ViewTimeline?: ViewTimelineCtor }).ViewTimeline;

interface StackingCardItemProps
  extends HTMLAttributes<HTMLDivElement>, PropsWithChildren {
  index: number;
  topPosition?: string;
}

export default function StackingCards({
  children,
  className,
  scrollOptions,
  scaleMultiplier,
  totalCards,
  native = false, // [site edit]
  ...props
}: StackingCardsProps) {
  const targetRef = useRef<HTMLDivElement>(null);
  // [site edit] Handed to the browser: motion follows the stack's own box,
  // which never scrolls, so its scroll tracking never fires.
  const handed = native && !!viewTimeline();
  const { scrollYProgress } = useScroll({
    offset: ["start start", "end end"],
    ...scrollOptions,
    target: targetRef,
    ...(handed ? { container: targetRef } : {}),
  });

  return (
    <StackingCardsContext.Provider
      value={{ progress: scrollYProgress, scaleMultiplier, totalCards, stack: handed ? targetRef : undefined }}
    >
      <div className={cn(className)} ref={targetRef} {...props}>
        {children}
      </div>
    </StackingCardsContext.Provider>
  );
}

const StackingCardItem = ({
  index,
  topPosition,
  className,
  children,
  ...props
}: StackingCardItemProps) => {
  const {
    progress,
    scaleMultiplier,
    totalCards = 0,
    stack, // [site edit]
  } = useStackingCardsContext(); // Get from Context
  const scaleTo = 1 - (totalCards - index) * (scaleMultiplier ?? 0.03);
  const rangeScale = [index * (1 / totalCards), 1];
  // [site edit] Handed to the browser (below), motion's own scale holds at 1.
  const scale = useTransform(progress, rangeScale, [1, stack ? 1 : scaleTo]);
  const top = topPosition ?? `${5 + index * 3}%`;

  // [site edit] The same scale on the browser's view timeline of the stack:
  // from 1 where this card's stretch starts to scaleTo where the stack's
  // ends (motion's offset ["start start", "end end"] is the timeline's
  // `contain` range), linear and held at either end, as useTransform clamps.
  const card = useRef<HTMLDivElement>(null);
  const from = rangeScale[0];
  useEffect(() => {
    const Timeline = viewTimeline();
    const subject = stack?.current;
    const el = card.current;
    if (!Timeline || !subject || !el) return;
    const animation = el.animate({ scale: [1, scaleTo] } as PropertyIndexedKeyframes, {
      timeline: new Timeline({ subject, axis: "block" }),
      rangeStart: `contain ${from * 100}%`,
      rangeEnd: "contain 100%",
      easing: "linear",
      fill: "both",
    } as KeyframeAnimationOptions);
    return () => animation.cancel();
  }, [stack, scaleTo, from]);

  return (
    <div className={cn("h-full sticky top-0", className)} {...props}>
      <motion.div
        ref={card}
        className={"origin-top relative h-full"}
        style={{ top, scale }}
      >
        {children}
      </motion.div>
    </div>
  );
};

const StackingCardsContext = createContext<{
  progress: MotionValue<number>;
  scaleMultiplier?: number;
  totalCards?: number;
  stack?: React.RefObject<HTMLDivElement | null>; // [site edit]
} | null>(null);

export const useStackingCardsContext = () => {
  const context = useContext(StackingCardsContext);
  if (!context)
    throw new Error("StackingCardItem must be used within StackingCards");
  return context;
};

export { StackingCardItem };
