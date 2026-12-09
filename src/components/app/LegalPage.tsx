import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <span className="font-heading text-sm font-bold tracking-wide">INDUMÓVEIS CONNECT</span>
          <Link to="/auth" className="text-sm underline-offset-4 hover:underline">Entrar</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="font-heading text-3xl font-bold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Atualizado em {updated}</p>
        <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-foreground [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
          {children}
        </div>
        <nav className="mt-12 flex gap-4 border-t pt-6 text-sm text-muted-foreground">
          <Link to="/privacidade" className="hover:underline">Privacidade</Link>
          <Link to="/termos" className="hover:underline">Termos de uso</Link>
        </nav>
      </main>
    </div>
  );
}
