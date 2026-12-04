import { companySearchText, type CompanyIdentity } from "@/lib/company-exhibitors";

// Identidades conferidas nos cadastros de 2027. As fontes identificam a arte usada em cada ícone.
const brands: Record<string, { file: string; dark?: boolean }> = {
  // Acordare · https://acordare.com.br/wp-content/uploads/2025/07/cropped-favicon-192x192.png
  "acordare|acordare comercio de moveis ltda": { file: "acordare.webp" },
  // AERO TOPOGRAFIA · https://aerotopografia.com.br/wp-content/uploads/2024/07/cropped-FOTO-DE-PERFIL-192x192.png
  "aero topografia|aero servicos de topografia ltda": { file: "aero.webp" },
  // Bentec · https://www.bentec.com.br/wp-content/themes/bentec/assets/favicon/apple-touch-icon.png
  "bentec|sauer grings e cia ltda": { file: "bentec.webp" },
  // Genermac · https://www.genermac.com.br/wa_images/logo-final.png?v=1f2k7hf
  "genermac|britzke santos comercio e locacao de geradores ltda": { file: "genermac.webp" },
  // CASA FUHR · https://www.casafuhr.com.br/wp-content/uploads/2025/12/favicon.svg
  "casa fuhr|adelar irineu fuhr e cia ltda": { file: "fuhr.webp" },
  // COSTANA FRONTIER RESORT · https://costanaresort.com.br/wp-content/uploads/2024/01/FAVICON-Costana.png
  "costana frontier resort|msk empreendimentos imobiliarios spe ltda": { file: "costana.webp" },
  // AP Automóveis · https://www.apautomoveis.com.br/img/logo.png
  "ap automoveis|feltraco feltraco ltda": { file: "ap.webp", dark: true },
  // Kaefer Veículos · https://www.kaeferveiculos.com.br/assets/img/marca-nova-2.png
  "kaefer veiculos|kaefer cia ltda": { file: "kaefer.webp", dark: true },
  // BYD · https://irp.cdn-website.com/7c33c0fe/dms3rep/multi/opt/Logo-4505e5ab-1920w.png
  "byd|nicola revendedor de veiculos ltda": { file: "nicola-byd.webp", dark: true },
  // Roratto Automoveis · https://clickgarage-prod.s3.us-west-1.amazonaws.com/revendas/144/QyUhSdobePuL27SIetQHGRB86qCkuGaN.png
  "roratto automoveis|roratto e roratto automoveis ltda": { file: "roratto.webp" },
  // HEUTE INCORPORADORA · https://heuteinvestimentos.com.br/wp-content/uploads/2025/09/logo-negativa_heute_investimentos.png
  "heute incorporadora|heute incorporadora ltda": { file: "heute.webp", dark: true },
  // Lojas Concreto · https://images.tcdn.com.br/files/976910/themes/9/img/settings/logo.png
  "lojas concreto|kleinert cia ltda": { file: "concreto.webp" },
  // SICOOB · https://www.sicoob.com.br/o/sicoob-theme/images/favicon/android-icon-192x192.png
  "sicoob|cooperativa de credito de livre admissao de associados itapiranga sicoob creditapiranga sc rs":
    { file: "sicoob.webp" },
  // CASA CASAGRANDE · https://acdn-us.mitiendanube.com/stores/001/947/834/themes/common/logo-1240352822-1646147449-0b30e2c7fbc134ace56d8d8c1767c3181646147449.ico?0
  "casa casagrande|casa casagrande ltda": { file: "casagrande.webp", dark: true },
  // CASA D · https://www.casadsr.com.br/apple-icon.png?apple-icon.27dccetva5hpx.png
  "casa d|denise interiores decor ltda": { file: "casad.webp" },
  // MB Decorações (Marmoraria Binotto) · https://marmorariabinotto.com.br/wp-content/uploads/2025/11/cropped-favicon-192x192.png
  "mb decoracoes marmoraria binotto|mb decoracoes ltda": { file: "binotto.webp" },
  // SORT ARQUITETURA · https://sortarquitetura.com/wp-content/uploads/2024/08/Sort-04.png
  "sort arquitetura|sort arquitetura ltda": { file: "sort.webp" },
  // Sul Cores · https://sulcores.com.br/pub/media/logo/stores/1/logo.png
  "sul cores|gsm distribuidora de tintas ltda": { file: "sulcores.webp", dark: true },
  // ORTOBOM SANTA ROSA · https://upload.wikimedia.org/wikipedia/commons/f/f0/Ortobom_logo.png
  "ortobom santa rosa|colsan comercio de colchoes ltda": { file: "ortobom.webp", dark: true },
  // EME Arquitetura · https://aerotopografia.com.br/wp-content/uploads/2020/04/Untitled-design-3.png
  "eme arquitetura|schopf e mtz arquitetura e negocios imobiliarios ltda me": { file: "eme.webp" },
  // CRESOL ESSENCIA · https://d335luupugsy2.cloudfront.net/cms/files/59351/1731409346/$sgel5sd0gm
  "cresol essencia|cooperativa de credito e investimento com interacao solidaria essencia cresol essencia":
    { file: "cresol.webp" },
};

function brandName(value?: string | null) {
  return companySearchText(value ?? "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export function CompanyLogo({
  identity,
  year,
}: {
  identity?: CompanyIdentity | null;
  year?: number;
}) {
  if (year !== 2027 || !identity) return null;
  const brand = brands[brandName(identity.trade_name) + "|" + brandName(identity.legal_name)];
  if (!brand) return null;
  return (
    <img
      className={brand.dark ? "company-logo dark" : "company-logo"}
      src={`/expositores/2027/${brand.file}`}
      alt=""
      width={64}
      height={56}
      loading="lazy"
      decoding="async"
    />
  );
}
