import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

interface AuthStepTransitionProps {
  children: ReactNode;
  step: string;
}

const variants = {
  animate: {
    opacity: 1,
    x: 0,
  },
  exit: {
    opacity: 0,
    x: 50,
  },
  initial: {
    opacity: 0,
    x: -50,
  },
};

export const AuthStepTransition = ({
  children,
  step,
}: AuthStepTransitionProps) => (
  <AnimatePresence initial={false} mode="wait">
    <motion.div
      animate="animate"
      className="w-full"
      exit="exit"
      initial="initial"
      key={step}
      transition={{
        damping: 30,
        stiffness: 300,
        type: "spring",
      }}
      variants={variants}
    >
      {children}
    </motion.div>
  </AnimatePresence>
);
