# SousaDev — Portfólio de Aurélio Sousa

Portfólio profissional de **Aurélio Sousa (SousaDev)**, construído com HTML semântico, CSS próprio e JavaScript puro (ES Modules). O único papel do Vite é servir e empacotar os arquivos para desenvolvimento e produção — não há framework de UI.

Os projetos, as linguagens e os números exibidos vêm exclusivamente da **API pública do GitHub** da conta [`aureliosousaif-ops`](https://github.com/aureliosousaif-ops). Não existem dados fictícios, textos de projetos inventados ou valores estimados.

Além do desenvolvimento web, o portfólio apresenta a especialidade em **agentes de IA para WhatsApp, atendimento automatizado e automações com IA**.

## Tecnologias

- **HTML5 semântico** e acessível (landmarks, hierarquia de títulos, `dialog` nativo).
- **CSS3** organizado em tokens, base, componentes, layout, seções e responsividade.
- **JavaScript (ES Modules)**, sem dependências de runtime.
- **Vite 7** apenas como dev server e bundler.
- **GitHub REST API** pública, sem token.
- **Canvas 2D** para a abertura cinematográfica e para as partículas de fundo.
- Fontes **Sora** e **Inter** hospedadas localmente (`.woff2`).

## Como executar

Pré-requisito: Node.js 18+ e npm.

```bash
npm install
npm run dev       # http://localhost:5173/
npm run build     # gera dist/
npm run preview   # pré-visualiza o build de produção
```

## Estrutura

```text
.
├── index.html                  # marcação de todas as seções, metadados, JSON-LD, intro e sprite SVG
├── src/
│   ├── main.js                 # inicialização (intro, navegação, animações, projetos, stats, GitHub)
│   ├── js/
│   │   ├── intro.js            # abertura cinematográfica em Canvas + timeline + fallback
│   │   ├── github.js           # API pública, paginação, cache, README e estados de erro
│   │   ├── projects.js         # busca, filtros, ordenação, paginação, cards e modal
│   │   ├── stats.js            # contagem real de repositórios, estrelas, forks e linguagens
│   │   ├── navigation.js       # header, scroll spy, menu mobile, progresso e ano
│   │   ├── animations.js       # reveal, partículas, cursor, tilt e spotlight
│   │   ├── utils.js            # escape, formatação, storage e helpers de movimento
│   │   └── toast.js            # avisos não bloqueantes
│   ├── styles/                 # tokens, base, componentes, layout, seções, intro, animações e responsivo
│   └── partials/icons.html     # origem do sprite SVG (já injetado no index.html)
├── public/
│   ├── brand/                  # crest e wordmark transparentes em WebP
│   ├── fonts/                  # Sora e Inter locais
│   ├── favicon-*.png, apple-touch-icon.png, icon-192.png, icon-512.png
│   ├── og-image.jpg
│   ├── site.webmanifest
│   └── robots.txt
└── Logo futurista SousaDev em neon azul.png  # arte original, preservada sem alterações
```

## Abertura cinematográfica

A intro conta a história visual *The Developer → Digital Awakening* em ~10 s, desenhada em tempo real no Canvas (sem vídeo stock e sem assets de terceiros):

1. ambiente escuro com o programador de costas diante dos monitores, com aproximação suave da câmera;
2. close das mãos digitando em um teclado iluminado;
3. código aparecendo na tela do monitor;
4. código se desprendendo da tela e virando partículas azuis/ciano;
5. partículas convergindo para formar o monograma, amostrado do alfa real da logo oficial `crest-760.webp`;
6. revelação da logo SousaDev com sheen metálico e brilho azul;
7. frase “TRANSFORMANDO IDEIAS EM TECNOLOGIA.” e transição para a home.

Comportamento:

- Botão **“Pular intro”**, tecla `Esc` e skip-link encerram a abertura imediatamente.
- Não repete na mesma sessão (`sessionStorage`, chave `sousadev:intro:v1`). Para forçar: `?intro=1`; para desativar: `?intro=0`.
- É ignorada com `prefers-reduced-motion`, `saveData`, `deviceMemory <= 2` ou `hardwareConcurrency <= 2`; em dispositivos modestos reduz DPR e quantidade de partículas.
- Header, main e footer ficam `inert` durante a intro e são liberados no encerramento.
- Um timeout de segurança garante que o portfólio nunca fique bloqueado, mesmo se a intro falhar.
- Sem áudio (o requisito de áudio desligado é atendido por ausência de som).
- As animações da página só iniciam após o evento `sousadev:intro-complete`.

## Dados do GitHub

- Perfil: `https://api.github.com/users/aureliosousaif-ops`
- Repositórios: `https://api.github.com/users/aureliosousaif-ops/repos?per_page=100&sort=updated&direction=desc`
- A paginação segue o cabeçalho `Link` da API.
- Apenas repositórios públicos são considerados; forks são identificados nos cards.
- Estatísticas (repositórios, estrelas, forks e distribuição de linguagens) são calculadas a partir dos dados reais retornados pela API.
- **Cache local:** a última consulta bem-sucedida é guardada em `localStorage` (`sousadev:github:v2`) e exibida imediatamente. Em seguida, uma consulta ao vivo atualiza os dados. Se a rede falhar, o cache é mantido com um aviso explícito de que os dados são salvos.
- **Rate limit:** quando o limite público do GitHub é atingido, a interface informa o ocorrido e, se houver, mantém o cache anterior. Nenhum valor é inventado para preencher a tela.
- **Descrições:** usa-se a descrição da API. Quando ela não existe, tenta-se o primeiro parágrafo textual do `README.md` público via `raw.githubusercontent.com`, decodificando UTF-8 ou UTF-16 quando necessário. Esses resumos são armazenados por 7 dias (`sousadev:readmes:v2`).
- Nenhum token ou autenticação é utilizado.

> Observação: repositórios sem `README.md` geram respostas 404 no console do navegador. Isso é esperado e tratado; não interrompe a página.

## Acessibilidade e movimento

- Skip link, foco visível, `aria-current`, `aria-pressed`, `aria-busy` e rótulos descritivos.
- Modal de projeto com `<dialog>` nativo: fecha por botão, `Esc` e clique no backdrop; bloqueia o scroll e devolve o foco ao gatilho.
- Menu mobile em `<dialog>`, com fechamento por link, botão e `Esc`.
- A intro usa `inert` no conteúdo de fundo, botão acessível de pular, `Esc` como atalho e região `aria-live` com o status da abertura.
- `prefers-reduced-motion` desativa a intro, reveal, partículas, cursor customizado, tilt e animações de contagem; as barras de linguagem aparecem sem transição.
- Layout responsivo testado em desktop (1440×900) e mobile (390×844), sem rolagem horizontal.

## Contato

- WhatsApp: [`+55 63 9921-5379`](https://wa.me/556399215379?text=Ol%C3%A1%2C%20Aur%C3%A9lio%21%20Vi%20seu%20portf%C3%B3lio%20SousaDev%20e%20quero%20conversar.)
- Instagram: [@aureliox_x7](https://www.instagram.com/aureliox_x7/)
- GitHub: [aureliosousaif-ops](https://github.com/aureliosousaif-ops)

O número foi validado como `+55 63 9921-5379`. Não há formulário de contato simulado.

## Identidade visual

- A arte original `Logo futurista SousaDev em neon azul.png` foi mantida intacta.
- Os recortes usados na interface (`public/brand/crest*.webp` e `wordmark*.webp`) foram derivados dela com transparência real (canal alfa), evitando caixas pretas.
- Favicons, ícones do manifest e imagem Open Graph também são locais.

## Pendências

- **Domínio final:** as URLs canônicas, `og:url`, `twitter:url`, `sitemap.xml` e `robots.txt` definitivo dependem do domínio de publicação.
- **Fonte vetorial da marca:** não foi fornecida uma versão SVG; os assets atuais são WebP transparentes derivados do PNG original.
- **Datas de conclusão do IFPA:** omitidas intencionalmente por não terem sido verificadas.

## Build

```bash
npm run build
```

A saída é gerada em `dist/`, pronta para hospedagem estática (Vercel, Netlify, GitHub Pages ou qualquer servidor de arquivos).
