import { LogOut } from "lucide-react";
import type { Me } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/format";

import { Account, Portrait } from "@/components/app/Identity";
export function PortalTopBar({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const display = me.name || me.email || "Conta";
  const roles =
    me.identity?.memberships?.join(" · ") || me.roles.map((r) => ROLE_LABEL[r] ?? r).join(", ");
  return (
    <header className="portal-topbar">
      <div className="portal-topbar__row">
        <div className="portal-account" role="group" aria-label="Conta conectada">
          <Account me={me}>
            <Portrait
              className="portal-account__avatar"
              person={{ name: display, portrait: me.identity?.portrait, avatar: me.avatarUrl }}
            />
            <span className="portal-account__copy">
              <span className="portal-account__name" title={display}>
                {display}
              </span>
              {roles && (
                <span className="portal-account__role" title={roles}>
                  {roles}
                </span>
              )}
            </span>
          </Account>
        </div>
        <button type="button" className="portal-signout" onClick={onSignOut}>
          <LogOut aria-hidden="true" />
          <span>Sair</span>
        </button>
      </div>
    </header>
  );
}
