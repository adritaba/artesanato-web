# Instruções para o Claude

## Requisitos → TODO.md

No início de cada sessão, antes de qualquer outra tarefa, leia `docs/REQUIREMENTS.txt`. Releia também sempre que o usuário pedir ("processe os requisitos", "atualize o TODO" etc.).

O arquivo recebe requisitos soltos, escritos em linguagem natural e sem estrutura. Se ele estiver vazio (ou só com espaços), não faça nada. Se tiver conteúdo:

1. **Interprete** cada requisito e converta em uma ou mais atividades concretas e acionáveis. Consulte o código e o `README.md` quando precisar entender o contexto (arquivos afetados, o que já existe).
2. **Atualize o `TODO.md`** (na raiz do projeto), seguindo o formato que ele já usa:
   - itens `- [ ] **Título curto**: descrição`, citando arquivos relevantes entre crases quando fizer sentido;
   - coloque cada item na seção que melhor se encaixa (`1. Antes de publicar`, `2. Funcionalidades`, `3. Qualidade e operação`) ou crie uma nova seção numerada se nenhuma servir;
   - respeite a ordem de prioridade dentro da seção;
   - não duplique: se um requisito já estiver coberto por um item existente, complemente esse item em vez de criar outro;
   - não altere nem remova itens existentes que não tenham relação com os novos requisitos.
3. **Ambiguidades**: se um requisito estiver ambíguo a ponto de mudar a atividade, registre o item com a dúvida explícita (ex.: "_A definir: ..._") e mencione-a ao usuário.
4. **Limpe o `docs/REQUIREMENTS.txt`**, deixando-o vazio (sem apagar o arquivo), somente depois que o `TODO.md` estiver salvo.
5. **Informe ao usuário** um resumo curto dos itens adicionados ou alterados no `TODO.md`.
