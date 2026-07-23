/**
 * criar-usuarios-em-massa.js
 * ---------------------------------------------------------
 * Cria contas no Firebase Authentication a partir de uma lista
 * de colaboradores (CSV), e envia a cada um um link de "definir senha"
 * por e-mail (o colaborador nunca vê senha provisória em texto).
 *
 * COMO USAR
 * ---------------------------------------------------------
 * 1) Instalar dependências:
 *      npm install firebase-admin csv-parse
 *
 * 2) Gerar a chave de conta de serviço:
 *      Console Firebase > Configurações do projeto > Contas de serviço
 *      > "Gerar nova chave privada" → salva como service-account.json
 *      NUNCA suba esse arquivo pro Git (adicione no .gitignore).
 *
 * 3) Criar um arquivo colaboradores.csv na mesma pasta, formato:
 *      nome,email,re
 *      Maria Souza,maria.souza@suaempresa.com.br,12345
 *      João Lima,joao.lima@suaempresa.com.br,12346
 *
 * 4) Rodar:
 *      node criar-usuarios-em-massa.js
 * ---------------------------------------------------------
 */

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

// ------------------------------------------------------------
// 1) Inicializa o Admin SDK com a chave de conta de serviço
// ------------------------------------------------------------
const serviceAccount = require('./service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// ------------------------------------------------------------
// 2) Lê o CSV de colaboradores
// ------------------------------------------------------------
const csvPath = path.join(__dirname, 'colaboradores.csv');
const csvContent = fs.readFileSync(csvPath, 'utf-8');
const colaboradores = parse(csvContent, {
  columns: true,
  skip_empty_lines: true,
  trim: true
});

// ------------------------------------------------------------
// 3) Cria cada usuário e dispara o link de redefinição de senha
//    (equivalente a um "convite" — o próprio colaborador define
//    a senha, ninguém no RH precisa saber ou transmitir senha)
// ------------------------------------------------------------
async function criarUsuarios() {
  const relatorio = [];

  for (const linha of colaboradores) {
    const { nome, email, re } = linha;

    if (!email) {
      relatorio.push({ nome, email, re, status: 'ERRO: e-mail vazio' });
      continue;
    }

    try {
      // cria o usuário já com e-mail verificado (evita etapa extra)
      const userRecord = await admin.auth().createUser({
        email,
        displayName: nome,
        emailVerified: true,
        disabled: false
      });

      // grava dados auxiliares (RE, nome) num documento de perfil,
      // útil para consultas no Firestore sem depender só do Auth
      await admin.firestore().collection('perfis').doc(userRecord.uid).set({
        nome,
        email,
        re,
        criadoEm: admin.firestore.FieldValue.serverTimestamp()
      });

      // gera o link de "definir senha" — envie por e-mail manualmente
      // ou integre com um serviço de e-mail transacional (ex: SendGrid)
      const link = await admin.auth().generatePasswordResetLink(email);

      relatorio.push({ nome, email, re, status: 'CRIADO', link });
    } catch (err) {
      if (err.code === 'auth/email-already-exists') {
        relatorio.push({ nome, email, re, status: 'JÁ EXISTIA (pulado)' });
      } else {
        relatorio.push({ nome, email, re, status: `ERRO: ${err.message}` });
      }
    }
  }

  // salva um relatório local com todos os links gerados
  const saida = path.join(__dirname, 'relatorio-usuarios-criados.json');
  fs.writeFileSync(saida, JSON.stringify(relatorio, null, 2), 'utf-8');

  console.log(`\nConcluído. ${relatorio.length} linha(s) processada(s).`);
  console.log(`Relatório salvo em: ${saida}`);
  console.log('\nPróximo passo: envie o "link" de cada colaborador criado por e-mail');
  console.log('(ou integre o envio automático com Nodemailer / SendGrid / etc).');
}

criarUsuarios().catch(err => {
  console.error('Falha geral no processo:', err);
  process.exit(1);
});
