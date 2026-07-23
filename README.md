# Portal PPP — Solicitação e Emissão

Portal interno para colaboradores solicitarem o **PPP (Perfil Profissiográfico Previdenciário)** sem precisar de login, com acompanhamento por número de protocolo e um painel de triagem para a equipe de RH/SESMT.

---

## Visão geral do fluxo

```
Colaborador (sem login)                RH / SESMT (com login)
────────────────────────               ───────────────────────
1. Preenche o formulário
2. Recebe um protocolo
   (ex: PPP-2026-00001)
3. Consulta o status a               4. Loga em "Acesso RH/SESMT"
   qualquer momento digitando        5. Vê todas as solicitações
   o protocolo, sem login               em uma tabela em tempo real
                                      6. Atualiza o status de cada
                                         uma pelo próprio painel
```

Status possíveis: `Recebido` → `Em triagem` → `Em emissão` → `Concluído`.

---

## Stack

- **Front-end**: HTML + CSS + JavaScript puro (sem framework, sem build step)
- **Backend**: Firebase
  - **Authentication** (e-mail/senha) — usado **só** pelo operador RH/SESMT
  - **Firestore** — armazena as solicitações e o contador de protocolo
- **Hospedagem**: Vercel (estático)

---

## Estrutura de arquivos

```
.
├── index.html                    # = solicitar.html (raiz do domínio, sem login)
├── solicitar.html                # formulário do colaborador (sem login)
├── operador.html                 # login + painel Kanban do RH/SESMT
├── vercel.json                   # configuração mínima de deploy
├── firestore.rules               # regras de segurança do Firestore (colar no Console)
└── criar-usuarios-em-massa.js    # script Node para criar contas do time de RH/SESMT
```

O domínio raiz (`/`) abre o formulário do colaborador. O operador acessa por `/operador.html` (tem um link discreto no topo de `index.html`, e vice-versa). As duas páginas são independentes, mas conectadas pelo mesmo projeto Firebase — o que é criado em uma aparece em tempo real na outra.

O painel do operador é um **quadro Kanban** (colunas Recebido → Em triagem → Em emissão → Concluído): arraste os cards entre colunas no desktop, ou use os botões "← Voltar / Avançar →" no rodapé de cada card (funciona também no celular, onde arrastar é mais difícil).

---

## Campos do formulário

| Campo | Obrigatório |
|---|---|
| Nome completo | Sim |
| RE / Matrícula | Sim |
| Telefone | Sim |
| E-mail | Não |
| Motivo da solicitação | Sim |

O documento é salvo no Firestore usando o **próprio número de protocolo como ID** do documento — é isso que permite consulta pública de um protocolo específico sem expor a lista inteira de solicitações.

---

## Configuração do Firebase

### 1. Criar o projeto
Em [console.firebase.google.com](https://console.firebase.google.com), crie um projeto e um app **Web**. Copie o objeto `firebaseConfig` gerado e cole no início do `<script type="module">` dentro de `index.html`.

> O `firebaseConfig` (apiKey, projectId etc.) **não é secreto** — ele só identifica o projeto. Quem protege os dados de verdade são as Firestore Rules abaixo.

### 2. Ativar Authentication
`Authentication → Sign-in method` → ativar **E-mail/senha**.

### 3. Ativar Firestore
`Firestore Database` → criar banco (modo produção).

### 4. Publicar as regras de segurança
`Firestore Database → Regras` → colar o conteúdo de `firestore.rules` → **Publicar**.

Resumo do que as regras fazem:

| Coleção | Quem lê | Quem escreve |
|---|---|---|
| `solicitacoes` | qualquer um lê **um** protocolo específico (`get`). Só admin lista todas (`list`) | qualquer um **cria** (formulário público). Só admin **atualiza** o status |
| `contadores` | qualquer um | qualquer um (necessário para o formulário público gerar o protocolo) |

### 5. Definir quem é operador (admin)
O e-mail do time de RH/SESMT precisa estar **idêntico, letra por letra**, em dois lugares:

1. `ADMIN_EMAILS` — no início do `<script>` em `index.html`
2. `isAdmin()` — dentro de `firestore.rules`

Se um dos dois estiver desatualizado ou com e-mail diferente, o operador consegue ver a tela do painel mas a tabela fica em branco (erro `permission-denied` no console).

---

## Criando o acesso do operador (RH/SESMT)

Não existe autocadastro no portal — só o RH cria as contas. Três formas:

- **Manual (poucas pessoas)**: `Authentication → Users → Add user`
- **Em massa**: use `criar-usuarios-em-massa.js` (veja instruções no topo do próprio arquivo — lê um CSV e cria todos de uma vez, com link de definição de senha por e-mail)
- Esqueceu a senha? A tela de login tem a opção **"Redefinir senha"**, que envia link por e-mail — não é necessário recriar a conta.

---

## Deploy no Vercel

```bash
npm i -g vercel
vercel
```
ou conecte o repositório do GitHub direto em [vercel.com](https://vercel.com) (deploy automático a cada push).

Depois do primeiro deploy:

`Firebase Console → Authentication → Settings → Authorized domains` → adicionar o domínio que o Vercel gerou (ex: `seu-projeto.vercel.app`), senão o login do operador falha com erro de domínio não autorizado.

---

## Solução de problemas

**"Missing or insufficient permissions" ao enviar solicitação**
As Firestore Rules publicadas não são a versão que libera criação sem login. Confira em `Firestore → Regras` se o conteúdo bate exatamente com `firestore.rules`.

**Painel do operador loga mas a tabela fica em branco**
Erro `permission-denied` no console do navegador. Normalmente é e-mail divergente entre `ADMIN_EMAILS` (no `index.html`) e `isAdmin()` (nas regras). Use o **Simulador de Regras** no Console Firebase (`Firestore → Regras → Simulador`) para testar uma operação `list` em `/solicitacoes` autenticado com o e-mail do operador.

**Login do operador não funciona / não dá erro nenhum**
Se o e-mail digitado não estiver em `ADMIN_EMAILS`, o app desloga silenciosamente por segurança. Confirme que o e-mail está na lista.

**`Failed to load resource: ERR_TUNNEL_CONNECTION_FAILED` apontando para `vercel.live`**
Inofensivo — é o widget de feedback de preview do Vercel tentando carregar. Não afeta o funcionamento do portal.

---

## Segurança — pontos de atenção

- Como a criação de solicitação é pública (sem login), tecnicamente é possível automatizar envios em massa. Para uso interno o risco costuma ser baixo; se quiser reforçar, adicionar **reCAPTCHA** ou **Firebase App Check** no formulário.
- A lista `ADMIN_EMAILS` no front-end é só conveniência de interface — a segurança de verdade está nas Firestore Rules. Não remova a checagem de `isAdmin()` das regras.
- Nunca commitar o `service-account.json` usado pelo `criar-usuarios-em-massa.js` — ele dá acesso total ao projeto Firebase.

---

## Possíveis próximos passos (fora do escopo atual)

- Upload/anexo do PDF final do PPP emitido
- Notificação automática por e-mail quando o status mudar (Cloud Functions)
- Custom Claims para admin, em vez de lista de e-mails fixa nas regras
- Contador de solicitações por status no topo do painel
- Campo de busca por protocolo/nome no painel do operador
