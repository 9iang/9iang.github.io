(function (root, create) {
  if (typeof module === "object" && module.exports) module.exports = create(require("./word-import.js"));
  else root.ArticleRenderer = create(root.ArticleWord);
})(globalThis, word => {
  "use strict";

  const { escapeHtml } = word;
  const styleVersion = "20261208-tables";

  function renderCard(article, imageSource) {
    const body = article.content.map(block => {
      if (block.type === "text") {
        return block.value.split(/\n\s*\n/).map(paragraph => `<p>${escapeHtml(paragraph.trim())}</p>`).join("\n");
      }
      if (block.type === "link") {
        return `<p><a href="${escapeHtml(block.address)}" target="_blank" rel="noopener noreferrer">${escapeHtml(block.label)}</a></p>`;
      }
      if (block.type === "word") return `<div class="article-word">${word.renderWord(block.nodes, block.images, imageSource)}</div>`;

      const caption = escapeHtml(block.caption);
      const captionMarkup = caption ? `<figcaption>${caption}</figcaption>` : "";
      return `<figure><img src="${escapeHtml(imageSource(block))}" alt="" loading="lazy" decoding="async">${captionMarkup}</figure>`;
    }).join("\n");
    return `<article class="reading-card" aria-labelledby="article-title">
  <h1 id="article-title">${escapeHtml(article.title)}</h1>
  <div class="article-body">${body}</div>
</article>`;
  }

  function renderPage(article) {
    return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(article.title)}</title>
  <link rel="stylesheet" href="../../../style.css?v=${styleVersion}">
</head>
<body>
  <main class="site-width reader-shell">
    <a class="reader-back" href="../../../index.html#${article.collection}"><span aria-hidden="true">←</span> 返回首页</a>
    ${renderCard(article, block => block.path)}
  </main>
</body>
</html>
`;
  }

  function packageArticle(article) {
    const images = article.content.flatMap(block => {
      if (block.type === "image") return [block];
      if (block.type === "word") return [...block.images.values()];
      return [];
    });
    for (const [index, image] of images.entries()) {
      image.path = `images/image-${index + 1}.${word.imageTypes.get(image.picture.type)}`;
    }
    const metadata = `---\nlayout: null\ntitle: ${JSON.stringify(article.title)}\n---\n{{ page.title | jsonify }}\n`;
    return { html: renderPage(article), metadata, images };
  }

  return { renderCard, packageArticle };
});
