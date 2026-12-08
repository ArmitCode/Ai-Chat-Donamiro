"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessageSquare,
  Server,
  Cpu,
  FolderOpen,
  Settings,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/chat", label: "چت", labelEn: "Chat", icon: MessageSquare },
  { href: "/mcp", label: "سرورهای MCP", labelEn: "MCP Servers", icon: Server },
  { href: "/models", label: "مدل‌های هوش مصنوعی", labelEn: "AI Models", icon: Cpu },
  { href: "/files", label: "فایل‌ها و فضای کار", labelEn: "Files & Workspace", icon: FolderOpen },
];

const secondaryItems = [
  { href: "/openrouter", label: "OpenRouter", labelEn: "OpenRouter", icon: Sparkles },
  { href: "/settings", label: "تنظیمات", labelEn: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-[72px] flex-col items-center border-r border-black/[0.04] bg-white py-5 lg:w-60 lg:items-stretch lg:px-3">
      {/* Logo */}
      <div className="mb-8 flex items-center justify-center gap-2.5 px-2 lg:justify-start lg:px-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-700 shadow-sm">
          <span className="text-sm font-bold text-white">M</span>
        </div>
        <div className="hidden lg:block">
          <p className="text-sm font-semibold tracking-tight text-zinc-900">
            MCP Workspace
          </p>
          <p className="text-[11px] text-zinc-400">AI + Tools</p>
        </div>
      </div>

      {/* Primary nav */}
      <nav className="flex flex-1 flex-col gap-1">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              )}
            >
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0",
                  active ? "text-white" : "text-zinc-400 group-hover:text-zinc-700"
                )}
                strokeWidth={1.75}
              />
              <span className="hidden lg:inline">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Secondary */}
      <div className="mt-auto flex flex-col gap-1 border-t border-zinc-100 pt-3">
        {secondaryItems.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active
                  ? "bg-zinc-100 text-zinc-900"
                  : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800"
              )}
            >
              <Icon
                className="h-[18px] w-[18px] shrink-0 text-zinc-400 group-hover:text-zinc-600"
                strokeWidth={1.75}
              />
              <span className="hidden lg:inline">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
