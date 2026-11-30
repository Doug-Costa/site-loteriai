# Rota Live POS (`/livepos`) - Visualização de Sorteio via QR Code POS

A rota `/livepos` foi desenvolvida especificamente para clientes que adquiriram bilhetes de Bingo em pontos de venda físicos (terminais POS). Ao realizar a leitura do QR Code impresso no comprovante ou bilhete POS, o cliente é direcionado para esta página e consegue acompanhar a transmissão do sorteio ao vivo em tempo real sem a necessidade de realizar cadastro ou login no site.

---

## 1. Parâmetros de URL (Payload do QR Code)

A URL lida pelo QR Code envia os seguintes parâmetros via Query String para o domínio do site:

| Parâmetro | Parâmetro Alternativo | Tipo | Descrição |
| :--- | :--- | :--- | :--- |
| `drawId` | `drawid` | `string` | ID único (UUID) do sorteio a ser consultado. |
| `ticketId` | `ticketid` | `string` / `number` | ID do bilhete (UUID ou ID incremental impresso no cupom). |
| `roomId` | `roomid` | `string` | ID da sala de Bingo associada ao sorteio. |
| `pin` | `pin` | `string` | Código PIN do terminal POS / sala para autenticação no stream SSE. |
| `afiliadoid` | `affiliateId` / `affiliate` | `string` | UUID do afiliado indicador. Armazenado em `localStorage` para vinculação automática no cadastro. |

### Exemplo de URL Gerada pelo QR Code:
```http
https://site.com/livepos?drawId=c0a80101-8b9a-4c2d-9e12-3456789abcde&ticketId=1046&roomId=80b13973-e1b3-4149-9d89-4eb18e91d053&pin=265478&afiliadoid=3fc90235-3ebd-49b7-9fb5-c24b059ebf49
```

> [!NOTE]
> **Retenção de Afiliado para Registro:**
> Quando o parâmetro `afiliadoid` (ou `affiliateId`/`affiliate`) está presente na URL da leitura do QR Code, o sistema salva automaticamente este UUID na chave `bingo_affiliate_id` do `localStorage`. Se o usuário anônimo clicar no link/botão **Cadastre-se**, o modal de registro reutilizará esse `affiliateId` na chamada `POST /auth/player/register` (`affiliateId: "..."` e `?affiliate=...`), garantindo o comissionamento e vinculo com o afiliado responsável pelo ponto de venda POS.

---

## 2. Endpoints e Integrações de Backend

### 2.1. Conferência do Bilhete: `POST /bingo/draws/check-draw-ticket`

Assim que o usuário acessa a rota `/livepos`, a aplicação realiza uma requisição para o endpoint público de checagem do bilhete (com suporte ao proxy Next.js `POST /api/check-draw-ticket`).

* **Descrição:** Endpoint público (`@Public()`) para conferência e verificação de status e horário do sorteio.
* **Request Body:**
```json
{
  "drawId": "c0a80101-8b9a-4c2d-9e12-3456789abcde",
  "ticketId": "1046"
}
```

* **Response Payload (`200 OK`):**
```json
{
  "exists": true,
  "drawExists": true,
  "ticketExists": true,
  "statusMessage": "O sorteio será realizado em 15 minutos e 30 segundos.",
  "isFinished": false,
  "timeRemainingFormatted": "15 minutos e 30 segundos",
  "draw": {
    "id": "c0a80101-8b9a-4c2d-9e12-3456789abcde",
    "scheduledAt": "2026-08-06T20:00:00.000Z",
    "status": "SCHEDULED",
    "finishedAt": null
  },
  "ticket": {
    "id": "eabde151-66da-4924-92eb-fcc913e8cf88",
    "incrementalId": 1046,
    "drawId": "c0a80101-8b9a-4c2d-9e12-3456789abcde",
    "playerId": "b66e3905-3a9c-4085-8715-9331f0adb4c5",
    "totalValue": 2.50,
    "status": "PENDING",
    "statuswin": false,
    "numbers": [
      {
        "value": 0.50,
        "status": "pending",
        "numbers": [
          [7, 16, 74, 82, 89],
          [10, 17, 31, 65, 72],
          [33, 38, 55, 70, 76]
        ]
      }
    ],
    "createdAt": "2026-08-06T18:00:00.000Z"
  }
}
```

---

### 2.2. Transmissão em Tempo Real via SSE: `GET /bingo/realtime-sse/stream`

Simultaneamente à chamada REST de verificação do bilhete, o aplicativo frontend inicia imediatamente a conexão com o endpoint de Server-Sent Events (SSE) do backend utilizando os parâmetros `pin` e `roomId` extraídos da URL:

```http
GET /bingo/realtime-sse/stream?pin=265478&roomId=80b13973-e1b3-4149-9d89-4eb18e91d053
```

Isso garante que, mesmo enquanto a verificação do bilhete está carregando, a transmissão do sorteio ao vivo já é renderizada ao fundo.

---

## 3. Interface de Usuário — Lobby de espera → Ao vivo → Resultado

Não há mais modal com botão "Acessar". Ao ler o QR Code o cliente cai direto na tela certa, e ela troca sozinha conforme o sorteio avança:

| Fase | Quando | O que aparece |
| :--- | :--- | :--- |
| **Lobby** (`lobby`) | Sorteio do bilhete ainda não começou | Contagem regressiva (dias/horas/min/seg a partir de `draw.scheduledAt`), data/hora do sorteio, cartelas do bilhete em 2 colunas e link "Cadastre-se". Ao zerar: "O sorteio vai começar em instantes...". |
| **Ao vivo** (`live`) | `draw_start` (ou `snapshot` com status `STARTED`/`IN_PROGRESS`) **do mesmo `drawId` do bilhete** | Transmissão completa; o painel "MINHAS CARTELAS" é conferido automaticamente a cada `new_ball`. Avisos de ganhador e resumo final funcionam como em `/live` ("VOCÊ GANHOU!" quando o `ticketId` do ganhador é o UUID do bilhete). |
| **Resultado** (`finished`) | Após o resumo do `draw_finish` fechar, ou ao abrir o link de um sorteio já encerrado | Cartelas com as bolas que saíram (se o cliente acompanhou) e, se `ticket.statuswin === true`, "Seu bilhete foi premiado!". |
| **Inválido** (`invalid`) | `exists`/`drawExists`/`ticketExists` falso ou erro | "Bem-vindo! Este sorteio não existe" + cadastro. |

Regras importantes:
* As cartelas só são marcadas com as bolas do **sorteio do próprio bilhete**. Se a sala estiver transmitindo um sorteio anterior, o cliente continua no lobby (com o aviso "Há um sorteio anterior em andamento...") e as cartelas não são marcadas indevidamente. Ao terminar, as marcações ficam congeladas.
* O evento `my_tickets` é ignorado quando as cartelas vieram do QR Code (o PIN é do terminal e poderia trazer bilhetes de outros clientes).
* No lobby o bilhete é reconsultado em segundo plano a cada 60s (a cada 15s após o horário marcado), como rede de segurança caso o SSE perca o `draw_start`. Ao chegar no resultado, é reconsultado uma vez para trazer o `statuswin` atualizado.

---

## 4. Estrutura de Arquivos Criados / Modificados

* `app/livepos/page.tsx`: Componente de página React (Next.js App Router) com suporte a `Suspense`, `useSearchParams`, conexão SSE e integração REST.
* `app/api/check-draw-ticket/route.ts`: Proxy API Route Next.js para encaminhar requisições POST para o backend.
* `lib/api.ts`: Exportação do tipo `CheckDrawTicketResponse` e da função `checkDrawTicket(drawId, ticketId)`.
* `app/globals.css`: Classes `.pos-lobby`, `.pos-countdown`, `.pos-lobby-hint`, `.pos-modal-cards-grid` e adaptações responsivas mobile.
* `docs/livepos.md`: Documentação técnica completa da rota `/livepos`.
