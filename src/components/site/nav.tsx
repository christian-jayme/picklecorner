"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { Logo } from "./logo";

const LINKS = [
  { href: "#rates", label: "Rates" },
  { href: "#courts", label: "Courts" },
  { href: "#booking", label: "How it works" },
  { href: "#faq", label: "Questions" },
];

export function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-(--page-bg)">
      <nav className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-5 max-[359px]:px-4 sm:px-8 md:gap-8" aria-label="Main">
        <Link href="/" aria-label="PickleCorner home"><Logo className="max-[359px]:h-9" /></Link>
        <div className="hidden gap-6 text-[15px] md:flex">
          {LINKS.map((l) => <a key={l.href} href={l.href} className="opacity-70 transition-opacity hover:opacity-100">{l.label}</a>)}
        </div>
        <div className="ml-auto flex items-center gap-2 max-[359px]:gap-0">
          <LinkButton href="/book" size="sm" variant="page">Book a court</LinkButton>
          <button className="grid h-10 w-10 place-items-center md:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden md:hidden">
            <div className="flex flex-col px-5 pb-6">
              {LINKS.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-t border-current/15 py-4 text-xl">{l.label}</a>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
