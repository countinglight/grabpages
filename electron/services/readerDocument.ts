/** Waits, for a bounded time, until every picture in the document can be drawn. */
const WAIT_FOR_IMAGES = `async () => {
  const pending = Array.from(document.images).filter(image =>
    !image.complete && (image.currentSrc || image.src || image.srcset))
  await Promise.race([
    Promise.all(pending.map(image => new Promise(resolve => {
      image.addEventListener('load', resolve, { once: true })
      image.addEventListener('error', resolve, { once: true })
    }))),
    new Promise(resolve => setTimeout(resolve, 10000))
  ])
}`

/** Rebuilding the page as a reader document recreates its pictures, which then load again. */
export const WAIT_FOR_IMAGES_SCRIPT = `(${WAIT_FOR_IMAGES})()`

/**
 * Scrolls through the page the way a reader would. Many sites keep text transparent, or
 * leave images unloaded, until they scroll into view; printed without this, those parts
 * come out as blank pages.
 */
export const REVEAL_PAGE_SCRIPT = `(async () => {
  const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
  const twoFrames = () => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const root = document.scrollingElement || document.documentElement
  document.querySelectorAll('img[loading="lazy"]').forEach(image => { image.loading = 'eager' })
  const step = Math.max(200, Math.floor(window.innerHeight * 0.8))
  for (let top = 0, steps = 0; top < root.scrollHeight && steps < 60; top += step, steps += 1) {
    window.scrollTo({ top, behavior: 'instant' })
    // Scroll observers report once per drawn frame, so wait for frames and not only for time.
    await Promise.race([twoFrames(), pause(1500)])
    await pause(50)
  }
  await (${WAIT_FOR_IMAGES})()
  window.scrollTo({ top: 0, behavior: 'instant' })
  await pause(100)
  for (const animation of document.getAnimations()) {
    try { animation.finish() } catch {}
  }
  // Some scripts still miss a fast scroll. Hidden text that takes up room in the page flow
  // is waiting to be revealed; menus and tooltips are positioned outside the flow.
  for (const node of document.body.querySelectorAll('*')) {
    if (!(node instanceof HTMLElement)) continue
    const style = getComputedStyle(node)
    if (style.display === 'none' || ['absolute', 'fixed'].includes(style.position)) continue
    if (Number(style.opacity) > 0.05 || node.offsetHeight === 0) continue
    node.style.setProperty('transition', 'none', 'important')
    node.style.setProperty('opacity', '1', 'important')
    node.style.setProperty('transform', 'none', 'important')
  }
})()`

export const READER_CSS = `
  body.grabpages-reader { margin: 0; color: #172033; background: #fff; }
  .grabpages-reader-shell { max-width: 860px; margin: 0 auto; padding: 28px 34px; font: 12pt/1.55 system-ui, sans-serif; }
  .grabpages-reader-shell > h1 {
    margin: 0 0 10px !important; padding: 0 !important; color: #172033 !important;
    font: 700 22pt/1.25 system-ui, sans-serif !important; text-transform: none !important;
  }
  .grabpages-reader-source { margin: 0 0 22px; color: #607582; font-size: 9pt; overflow-wrap: anywhere; }
  .grabpages-reader-shell img, .grabpages-reader-shell video, .grabpages-reader-shell canvas { max-width: 100%; height: auto; }
  .grabpages-reader-shell table { max-width: 100%; border-collapse: collapse; }
  .grabpages-reader-shell pre { white-space: pre-wrap; overflow-wrap: anywhere; }
  .grabpages-reader-content :is(article, section, main, figure, div):not(pre *) {
    min-height: 0 !important; height: auto !important;
    padding-top: 0 !important; padding-bottom: 0 !important;
  }
  .grabpages-reader-shell, .grabpages-reader-content :is(article, section, main) {
    width: auto !important; margin-top: 0 !important;
    padding-left: 0 !important; padding-right: 0 !important;
  }
  .grabpages-reader-content :is(img, video, canvas) {
    position: static !important; height: auto !important; max-width: 100% !important;
    max-height: 90vh !important; object-fit: contain !important;
  }
  .grabpages-reader-content svg { max-width: 100% !important; }
  nav, aside, footer, header { display: none !important; }
  h1, h2, h3 { break-after: avoid; }
  table, figure, pre, blockquote { break-inside: avoid; }
`
