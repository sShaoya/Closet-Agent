"use client";

// Left-side menu. Computer: always visible on the left. Phone: a top bar with a menu button that slides the menu in.
import { CalendarDays, ChartColumn, LogOut, Menu, MessageCircle, Shirt, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/login/actions";

const LINKS = [
  { href: "/", label: "Chat", icon: MessageCircle },
  { href: "/wardrobe", label: "Wardrobe", icon: Shirt },
  { href: "/stats", label: "Stats", icon: ChartColumn },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
];

/** `canSignOut`: the cloud app (sign-in on) shows a Sign out item; local runs don't. */
export default function NavBar({ canSignOut }: { canSignOut: boolean }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const current = LINKS.find((l) => isActive(l.href));
  const handleOpenMenu = () => setIsOpen(true);
  const handleCloseMenu = () => setIsOpen(false);
  if (pathname === "/login") return null; // no menu before signing in

  return (
    <>
      {/* phone: top bar with the menu button */}
      <header className="sticky top-0 z-30 flex h-[calc(env(safe-area-inset-top)+49px)] items-center gap-2 border-b border-neutral-200 bg-white/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <button onClick={handleOpenMenu} aria-label="Open menu" className="rounded-lg p-1.5 hover:bg-neutral-100">
          <Menu size={22} />
        </button>
        <span className="flex items-center gap-2 font-semibold">
          {current && <current.icon size={18} />}
          {current?.label ?? "Closet Agent"}
        </span>
      </header>

      {isOpen && <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={handleCloseMenu} />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-56 shrink-0 flex-col border-r border-neutral-200 bg-white pt-[env(safe-area-inset-top)] transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center px-4 py-4">
          <span className="font-semibold">Closet Agent</span>
          <button
            onClick={handleCloseMenu}
            aria-label="Close menu"
            className="ml-auto rounded p-1 text-neutral-500 hover:bg-neutral-100 md:hidden"
          >
            <X size={20} />
          </button>
        </div>
        <nav className="flex flex-col gap-1 px-2">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={handleCloseMenu}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] ${
                isActive(l.href) ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              <l.icon size={18} />
              {l.label}
            </Link>
          ))}
        </nav>
        {canSignOut && (
          <form action={signOut} className="mt-auto px-2 pb-[calc(env(safe-area-inset-bottom)+12px)]">
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] text-neutral-700 hover:bg-neutral-100"
            >
              <LogOut size={18} />
              Sign out
            </button>
          </form>
        )}
      </aside>
    </>
  );
}
