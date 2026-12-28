import { useEffect, useState } from "react";

import { toast } from "@my-blog/ui/components/toast";

export function useCopy(failure: string) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch (error) {
      toast.add({ id: "copy", title: failure });
      if (!(error instanceof DOMException) || error.name !== "NotAllowedError") throw error;
    }
  }
  return { copied, copy };
}
