import { createContext, type Dispatch, type SetStateAction } from "react";

export const ImageViewerContext = createContext<{
  current: string | null;
  revealed: string[];
  setRevealed: Dispatch<SetStateAction<string[]>>;
  open: (src: string) => void;
} | null>(null);
