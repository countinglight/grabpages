import { createServer } from 'node:http'

const article = (title, links) =>
  `<!doctype html><title>${title}</title>
  <nav id="site-menu"><a href="/">Home</a><a href="/b">Guide</a><a href="/c">Topics</a></nav>
  <aside class="sidebar">Repeated site navigation, account links, and other boilerplate that should not repeat in reader output.</aside>
  <main>
    <article>
      <h1>${title}</h1>
      ${links}
      <p>This page provides the substantive educational content for ${title}. It contains several
      complete paragraphs so that conservative extraction can distinguish the primary article from
      the repeated navigation and sidebar blocks. Important details remain here instead of appearing
      in the surrounding template.</p>
      <p>The extraction policy preserves tables, images, captions, quotations, and code where those
      elements are selected. It is intentionally conservative: uncertain pages should fall back to
      full-page output rather than silently lose meaningful content.</p>
      <table><tr><th>Topic</th><td>${title}</td></tr></table>
    </article>
  </main>
  <footer>Repeated footer and copyright notice.</footer>`

// Mimics site builders that show text only once it scrolls into view, inside tall sections.
// Each paragraph gets its text on reveal, so the manifest's character count shows whether
// the page was scrolled before capture.
const revealParagraphs = 40
const reveal = `<!doctype html><title>Reveal</title>
  <style>section { min-height: 100vh; padding: 220px 0 } p { min-height: 60px; opacity: 0 } p.shown { opacity: 1 }</style>
  <main><section>${'<p></p>'.repeat(revealParagraphs)}</section>
  <section class="item-pagination"><a href="/b">Previous</a></section></main>
  <script>
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting || entry.target.textContent) return
      entry.target.textContent = 'This sentence appears only after the reader scrolls down to it.'
      entry.target.className = 'shown'
    }))
    document.querySelectorAll('p').forEach(node => observer.observe(node))
  </script>`
let busyRequests = 0

const pages = {
  '/': article('A', '<a href="/b">B</a><a href="/c">C</a>'),
  '/b': article('B', '<a href="/d">D</a><a href="/">A</a>'),
  '/c': article('C', ''),
  '/d': article('D', ''),
  '/reveal': reveal,
  '/busy': article('Busy', ''),
}

const server = createServer((request, response) => {
  if (request.url === '/robots.txt') {
    response.writeHead(200, { 'content-type': 'text/plain' })
    response.end('User-agent: *\\nAllow: /\\n')
    return
  }
  if (request.url === '/busy' && (busyRequests += 1) === 1) {
    response.writeHead(429, { 'content-type': 'text/html; charset=utf-8' })
    response.end('<title>429 Too Many Requests</title>')
    return
  }
  const body = pages[request.url ?? '/']
  response.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' })
  response.end(body ?? '<title>Not Found</title>')
})

server.listen(4179, '127.0.0.1', () => {
  console.log('fixture server ready')
})
