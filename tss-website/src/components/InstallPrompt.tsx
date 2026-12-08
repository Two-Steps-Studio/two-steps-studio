"use client";

import { useEffect, useState } from "react";
import { Download as DownloadIcon } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "@/components/locale-link";
import { useLanguage } from "@/hooks/use-translation";

export default function InstallPrompt() {
  const { t } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handler);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === "accepted") {
      console.log("User accepted the install prompt");
    } else {
      console.log("User dismissed the install prompt");
    }
    
    setDeferredPrompt(null);
    setIsVisible(false);
  };

  return (
      <AnimatePresence>
        {isVisible && (
            <motion.div
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 50 }}
                className="fixed bottom-6 right-6 z-[100]"
            >
              <Link
                  href="/download"
                  className="flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-md border border-[var(--border-color)] rounded-full text-[var(--text)] hover:bg-white/20 transition-all shadow-lg"
              >
                <DownloadIcon size={18} />
                <span className="text-sm font-medium">{t.home.installApp}</span>
              </Link>
            </motion.div>
        )}
      </AnimatePresence>
  );
}
