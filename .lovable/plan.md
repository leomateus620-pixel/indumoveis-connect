# Contas administrativas para três responsáveis

Criar três contas com acesso total (papel administrador), já confirmadas, para:
- Volnei Allmer — volnei@singularimob.com.br
- Simone Casagrande — contato@acasagrandeloja.com.br
- Michele Paveglio — secretaria@indumoveis.com.br

## Etapas
1. Gerar uma senha de 8 caracteres por pessoa, relacionada a Indumóveis, com maiúscula, minúscula, número e símbolo (ex.: formato "Indu" + 2 dígitos + símbolo + letra), diferente para cada conta.
2. Criar cada conta pelo serviço de autenticação com o e-mail já confirmado e o nome completo no perfil.
3. Atribuir o papel administrador a cada uma; a conta administrativa atual continua igual.
4. Testar o login de cada conta no preview e confirmar acesso ao Painel e à Administração.
5. Entregar um arquivo com nome, e-mail e senha das três contas na área de arquivos, sem repetir as senhas no chat.

## Observações
- Senhas de 8 caracteres com prefixo de marca são mais previsíveis; recomenda-se que cada pessoa troque a senha depois do primeiro acesso.
- Nenhum convite por e-mail é enviado; nada é publicado.

## Detalhes técnicos
- Criação via Admin API do Auth (email_confirm true); `ensure_profile()` cria o perfil; inserir `user_roles(role='admin')`.
- Senhas geradas com `secrets` do Python, nunca registradas em logs ou no repositório; arquivo em /mnt/documents.
