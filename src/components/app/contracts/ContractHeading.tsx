import type { CompanyIdentity } from "@/lib/company-exhibitors";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Paperclip } from "lucide-react";
import { useAppHeaderCommands } from "../AppHeaderContext";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/ui";
import { CONTRACT_STATUS, brl } from "@/lib/format";
import { CompanyLogo } from "../companies/CompanyLogo";
import "../companies/companies.css";
import "../directory.css";

export function ContractHeading({
  id,
  number,
  company,
  identity,
  year,
  total,
  status,
  documentState,
  onAttach,
}: {
  id: string;
  number?: string | null;
  company: string;
  identity?: CompanyIdentity | null;
  year?: number;
  total: number | null;
  status: string;
  documentState?: string;
  onAttach?: () => void;
}) {
  useAppHeaderCommands({
    route: "/contratos",
    pathname: `/contratos/${id}`,
    layout: "page",
    commands: (
      <div className="directory-toolbar">
        <div className="directory-title-row">
          <Link
            to="/contratos"
            className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary"
          >
            <ArrowLeft size={16} />
            Contratos
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {documentState ? (
              <span className="contract-status-label">{documentState}</span>
            ) : (
              <StatusBadge map={CONTRACT_STATUS} value={status} />
            )}
            {onAttach && (
              <Button size="sm" onClick={onAttach}>
                <Paperclip aria-hidden />
                Anexar contrato
              </Button>
            )}
          </div>
        </div>
        <div className="contract-profile-title">
          <div className="contract-owner">
            <CompanyLogo identity={identity} year={year} />
            <div>
              <p>{number ? `Contrato ${number}` : "Contrato da venda coletiva"}</p>
              <h1 className="directory-heading">{company}</h1>
            </div>
          </div>
          <div>
            <p>Valor do contrato</p>
            <strong>{brl(total)}</strong>
          </div>
        </div>
      </div>
    ),
  });
  return null;
}
