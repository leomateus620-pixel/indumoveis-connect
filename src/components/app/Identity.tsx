import { useEffect, useRef, useState, type ReactNode } from "react";
import { useEcoPortrait, updateAccess, pickup, identityChanged, type Me } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export function Portrait({
  person,
  large = false,
  className = "eco-avatar",
}: {
  person: { name: string; portrait?: string | null; avatar?: string | null };
  large?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(large);
  const [image, setImage] = useState<{ blob: Blob; url: string }>();
  const { data } = useEcoPortrait(person.portrait ?? null, large, visible);
  useEffect(() => {
    if (visible || !person.portrait || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [person.portrait, visible]);
  useEffect(() => {
    if (!data) return;
    const url = URL.createObjectURL(data);
    setImage({ blob: data, url });
    return () => URL.revokeObjectURL(url);
  }, [data]);
  const names = (person.name.trim() || "?").split(/\s+/);
  return (
    <span className={className} data-large={large} ref={ref} aria-hidden="true">
      {image && data === image.blob ? (
        <img
          decoding="async"
          width={large ? 104 : 44}
          height={large ? 104 : 44}
          alt=""
          src={image.url}
          onError={() => setImage(undefined)}
        />
      ) : !person.portrait && person.avatar ? (
        <img decoding="async" src={person.avatar} alt="" referrerPolicy="no-referrer" />
      ) : (
        (names[0][0] + (names.length > 1 ? names.at(-1)![0] : "")).toLocaleUpperCase("pt-BR")
      )}
    </span>
  );
}

export function Identity({
  name,
  portrait,
  avatar,
  large = false,
  children,
}: {
  name: string;
  portrait?: string | null;
  avatar?: string | null;
  large?: boolean;
  children?: ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 align-middle">
      <Portrait
        person={{ name, portrait, avatar }}
        large={large}
        className={
          "inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary [&_img]:size-full [&_img]:object-cover " +
          (large ? "size-20 text-xl" : "size-7 text-[10px]")
        }
      />
      <span className="min-w-0 break-words">
        <span className="block">{name}</span>
        {children && (
          <span className="block text-xs font-normal text-muted-foreground">{children}</span>
        )}
      </span>
    </span>
  );
}

export function Account({ me, children }: { me: Me; children?: ReactNode }) {
  const qc = useQueryClient(),
    [busy, setBusy] = useState(false);
  const person = {
    name: me.name || me.email || "Conta",
    portrait: me.identity?.portrait,
    avatar: me.avatarUrl,
  };
  async function change(value: { email: string } | { password: string }) {
    setBusy(true);
    try {
      await updateAccess(value);
      identityChanged();
      await qc.invalidateQueries({ queryKey: ["db", "me"] });
      toast.success(
        "email" in value ? "Confira as confirmações enviadas pelo provedor." : "Senha alterada.",
      );
    } catch {
      toast.error("Alteração recusada. Confira os dados da conta.");
    } finally {
      setBusy(false);
    }
  }
  async function withdraw() {
    const windowRef = window.open("about:blank", "_blank");
    if (!windowRef) {
      toast.error("Autorize a janela privada para retirar a senha.");
      return;
    }
    windowRef.opener = null;
    setBusy(true);
    try {
      const doc = windowRef.document;
      doc.title = "Retirada individual";
      const value = doc.createElement("code");
      const close = doc.createElement("button");
      close.textContent = "Fechar e limpar";
      const clear = () => {
        doc.body.replaceChildren();
        windowRef.close();
      };
      close.onclick = clear;
      doc.body.style.cssText = "font:18px system-ui;padding:8vw;max-width:35em;line-height:2";
      value.style.cssText = "display:block;font-size:1.3em;overflow-wrap:anywhere;padding:24px 0";
      doc.body.append(
        "Guarde sua senha em local seguro. Esta janela será limpa em um minuto.",
        value,
        close,
      );
      value.textContent = await pickup();
      windowRef.setTimeout(clear, 60000);
      windowRef.addEventListener("pagehide", () => doc.body.replaceChildren(), { once: true });
      await qc.invalidateQueries({ queryKey: ["db", "me"] });
    } catch {
      windowRef.close();
      toast.error("Retirada indisponível ou já concluída.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="Meu perfil"
          title="Meu perfil"
          className="flex min-w-0 items-center gap-2 text-left"
        >
          {children ?? (
            <Portrait
              person={person}
              className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-sidebar-accent text-xs font-semibold [&_img]:size-full [&_img]:object-cover"
            />
          )}
          {me.identity?.pickup && (
            <span className="rounded-md bg-primary px-2 text-xs text-primary-foreground">
              Retirar senha
            </span>
          )}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Meu perfil</DialogTitle>
          <DialogDescription>Identidade institucional e acesso à sua conta</DialogDescription>
        </DialogHeader>
        <Identity {...person} large>
          {me.identity?.memberships?.join(" · ") || "Sem lotação na edição"}
        </Identity>
        {me.identity?.personId && !person.portrait && <small>Foto pendente</small>}
        <div className="text-sm">
          <p>Contato institucional · {me.identity?.contact || "Pendente"}</p>
          <p>Login · {me.email}</p>
        </div>
        {me.identity?.pickup && (
          <Button disabled={busy} onClick={withdraw}>
            Retirar minha senha uma única vez
          </Button>
        )}
        {(["email", "password"] as const).map((type) => (
          <details key={type} className="border-t pt-3 text-sm">
            <summary className="cursor-pointer font-semibold">
              {type === "email" ? "Alterar e-mail de acesso" : "Alterar senha"}
            </summary>
            <form
              className="mt-3 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const value = String(new FormData(form).get(type));
                form.reset();
                void change(type === "email" ? { email: value } : { password: value });
              }}
            >
              {type === "email" && (
                <p>
                  A troca depende da confirmação do provedor. Seu contato institucional permanece o
                  mesmo.
                </p>
              )}
              <Input
                type={type}
                name={type}
                required
                autoComplete={type === "email" ? "email" : "new-password"}
                aria-label={type === "email" ? "Novo e-mail de acesso" : "Nova senha"}
              />
              <Button disabled={busy}>Confirmar alteração</Button>
            </form>
          </details>
        ))}
      </DialogContent>
    </Dialog>
  );
}
