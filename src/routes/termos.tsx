import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/app/LegalPage";

export const Route = createFileRoute("/termos")({
  head: () => ({ meta: [{ title: "Termos de Uso — Indumóveis Connect" }, { name: "description", content: "Condições de uso do Indumóveis Connect." }] }),
  component: () => (
    <LegalPage title="Termos de Uso" updated="09/12/2026">
      <p>O Indumóveis Connect é de uso interno da organização da feira Indumóveis. O acesso é pessoal e concedido conforme o perfil de cada pessoa.</p>
      <section><h2>Uso da conta</h2><ul>
        <li>Mantenha sua senha em sigilo e não compartilhe o acesso.</li>
        <li>Use as informações do sistema apenas para as atividades da feira.</li>
      </ul></section>
      <section><h2>Google Agenda e notificações</h2><ul>
        <li>A conexão com o Google Agenda é opcional. Quando ativa, o sistema mantém a agenda “INDUMÓVEIS — Agenda” da sua conta atualizada com as atividades em que você participa ou que criou.</li>
        <li>Você pode desconectar e revogar o acesso quando quiser, no sistema ou em myaccount.google.com/permissions.</li>
        <li>Os avisos push são opcionais e podem ser desativados em cada aparelho.</li>
      </ul></section>
      <section><h2>Contato</h2><p><a className="underline" href="mailto:indumoveisinternacional@gmail.com">indumoveisinternacional@gmail.com</a></p></section>
    </LegalPage>
  ),
});
