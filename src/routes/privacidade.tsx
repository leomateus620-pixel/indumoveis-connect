import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/app/LegalPage";

export const Route = createFileRoute("/privacidade")({
  head: () => ({ meta: [{ title: "Política de Privacidade — Indumóveis Connect" }, { name: "description", content: "Como o Indumóveis Connect usa e protege seus dados." }] }),
  component: () => (
    <LegalPage title="Política de Privacidade" updated="09/12/2026">
      <p>O Indumóveis Connect é o sistema interno de gestão da feira Indumóveis, usado pela organização e pelas comissões. Esta política explica quais dados usamos e como você controla o acesso.</p>
      <section><h2>Dados que usamos</h2><ul>
        <li>Dados da sua conta: nome, e-mail e foto, para identificar você no sistema.</li>
        <li>Atividades da Agenda em que você participa ou que criou, e os registros operacionais da feira que seu perfil pode acessar.</li>
        <li>Se você ativar avisos, um identificador do aparelho para envio das notificações.</li>
        <li>Se você conectar o Google Agenda, o e-mail da conta Google conectada e as autorizações de acesso concedidas.</li>
      </ul></section>
      <section><h2>Integração com o Google Agenda</h2><ul>
        <li>A conexão é opcional e feita por cada pessoa, com a própria conta Google.</li>
        <li>O sistema cria uma agenda chamada “INDUMÓVEIS — Agenda” na sua conta e só cria, atualiza ou remove eventos dentro dela, correspondentes às suas atividades no Indumóveis Connect.</li>
        <li>Não lemos, alteramos nem apagamos eventos das suas outras agendas.</li>
        <li>As credenciais de acesso fornecidas pelo Google são guardadas criptografadas e usadas apenas no servidor.</li>
        <li>Você pode desconectar a qualquer momento pela Agenda do sistema, o que revoga o acesso. Também pode revogar em <a className="underline" href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>. Eventos já criados permanecem na sua agenda até você removê-los.</li>
        <li>O uso das informações recebidas das APIs do Google segue a Política de Dados do Usuário dos Serviços de API do Google, incluindo os requisitos de uso limitado.</li>
      </ul></section>
      <section><h2>Notificações</h2><p>Os avisos no navegador ou celular são opcionais, pedidos somente quando você clica em “Ativar notificações” e podem ser desativados a qualquer momento no próprio aparelho ou no sistema.</p></section>
      <section><h2>Compartilhamento</h2><p>Não vendemos nem compartilhamos seus dados com terceiros para publicidade. Os dados ficam em infraestrutura de nuvem contratada para operar o sistema.</p></section>
      <section><h2>Contato</h2><p>Dúvidas ou pedidos sobre seus dados: <a className="underline" href="mailto:indumoveisinternacional@gmail.com">indumoveisinternacional@gmail.com</a>.</p></section>
    </LegalPage>
  ),
});
