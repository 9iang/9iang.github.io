"use strict";

const form = document.querySelector("#article-form");
const blocks = document.querySelector("#editor-blocks");
const status = document.querySelector("#editor-status");
const picker = document.querySelector("#image-picker");
const savedLink = document.querySelector("#open-article");
const saveButton = document.querySelector("#save");
const refreshButton = document.querySelector("#refresh-index");
const collections = ["analysis", "portfolio"];
const blockNames = { text: "文字", image: "图片", link: "链接" };
const imageTypes = new Map([
  ["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"],
  ["image/gif", "gif"], ["image/avif", "avif"],
]);
const imageBlocks = new WeakMap();
let repository;

function addBlock(type, picture, after = null) {
  const block = document.querySelector("#block-template").content.firstElementChild.cloneNode(true);
  block.dataset.type = type;
  block.querySelector("legend").textContent = blockNames[type];
  block.querySelector(".block-content").append(document.querySelector(`#${type}-template`).content.cloneNode(true));
  if (picture) {
    const url = URL.createObjectURL(picture);
    block.querySelector("img").src = url;
    imageBlocks.set(block, { picture, url });
  }
  if (after) after.after(block);
  else blocks.append(block);
  return block;
}

function addImages(files, after = null) {
  let unsupported = 0;
  for (const file of files) {
    if (imageTypes.has(file.type)) after = addBlock("image", file, after);
    else unsupported += 1;
  }
  status.textContent = unsupported ? "请选择 PNG、JPG、WebP、GIF 或 AVIF 图片。" : "";
}

function readArticle() {
  const title = form.elements.title.value.trim();
  const collection = form.elements.collection.value;
  if (!title) throw new Error("请填写文章标题。");
  if (!collections.includes(collection)) throw new Error("请选择文章栏目。");

  const content = [];
  for (const block of blocks.children) {
    const type = block.dataset.type;
    if (type === "text") {
      const value = block.querySelector("textarea").value.trim();
      if (value) content.push({ type, value });
    } else if (type === "image") {
      const caption = block.querySelector("input").value.trim();
      content.push({ type, ...imageBlocks.get(block), caption });
    } else if (type === "link") {
      const [label, address] = Array.from(block.querySelectorAll("input"), input => input.value.trim());
      if (!label && !address) continue;
      let url;
      try { url = new URL(address); } catch { throw new Error("请填写有效的链接网址，例如 https://example.com。"); }
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("链接网址需要以 https:// 或 http:// 开头。");
      content.push({ type, label: label || address, address: url.href });
    }
  }
  if (!content.length) throw new Error("请添加文字、图片或链接。");
  return { title, collection, content };
}

function escapeHtml(value) {
  return value.replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
}

function renderCard(article, imageSource) {
  const body = article.content.map(block => {
    if (block.type === "text") {
      return block.value.split(/\n\s*\n/).map(paragraph => `<p>${escapeHtml(paragraph.trim())}</p>`).join("\n");
    }
    if (block.type === "link") {
      return `<p><a href="${escapeHtml(block.address)}" target="_blank" rel="noopener noreferrer">${escapeHtml(block.label)}</a></p>`;
    }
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
  <link rel="stylesheet" href="../../../style.css?v=20261206-articles">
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

async function getRepository() {
  if (repository) return repository;
  if (typeof window.showDirectoryPicker !== "function") throw new Error("请用电脑上的 Edge 或 Chrome 打开本地编辑器。");
  const selected = await window.showDirectoryPicker({ id: "resume-articles", mode: "readwrite" });
  try {
    await selected.getFileHandle("article-index.local.js");
    const documents = await selected.getDirectoryHandle("documents");
    await Promise.all(collections.map(collection => documents.getDirectoryHandle(collection)));
  } catch (error) {
    if (error.name !== "NotFoundError" && error.name !== "TypeMismatchError") throw error;
    throw new Error("请选择 9iang.github.io 项目根文件夹。");
  }
  repository = selected;
  return repository;
}

async function writeFile(directory, name, content) {
  const handle = await directory.getFileHandle(name, { create: true });
  const writer = await handle.createWritable();
  try {
    await writer.write(content);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
}

async function rebuildIndex(root) {
  const documents = await root.getDirectoryHandle("documents");
  const articles = [];
  for (const collection of collections) {
    const directory = await documents.getDirectoryHandle(collection);
    for await (const entry of directory.values()) {
      if (entry.kind !== "directory" || /^[._#~]/.test(entry.name)) continue;
      let metadata;
      try {
        metadata = await entry.getFileHandle("article.json");
        await entry.getFileHandle("index.html");
      } catch (error) {
        if (error.name === "NotFoundError") continue;
        throw error;
      }
      const source = await (await metadata.getFile()).text();
      const titleLine = source.match(/^title: (.+)$/m);
      if (!titleLine) throw new Error(`文章目录缺少标题：${entry.name}`);
      const title = JSON.parse(titleLine[1]);
      if (typeof title !== "string" || !title.trim()) throw new Error(`文章标题有误：${entry.name}`);
      articles.push({ title, path: `documents/${collection}/${entry.name}/index.html` });
    }
  }
  await writeFile(root, "article-index.local.js", `window.LOCAL_ARTICLES = ${JSON.stringify(articles, null, 2)};\n`);
}

async function saveArticle(root, article) {
  const documents = await root.getDirectoryHandle("documents");
  const collection = await documents.getDirectoryHandle(article.collection);
  const slug = Array.from(article.title.replace(/[^\p{L}\p{N}]+/gu, "-")).slice(0, 40).join("").replace(/^-+|-+$/g, "");
  const timestamp = Date.now();
  const folderName = `${timestamp}-${slug || "article"}-${crypto.randomUUID().slice(0, 8)}`;
  const folder = await collection.getDirectoryHandle(folderName, { create: true });
  const images = article.content.filter(block => block.type === "image");

  if (images.length) {
    const directory = await folder.getDirectoryHandle("images", { create: true });
    for (const [index, block] of images.entries()) {
      const name = `image-${index + 1}.${imageTypes.get(block.picture.type)}`;
      await writeFile(directory, name, block.picture);
      block.path = `images/${name}`;
    }
  }

  await writeFile(folder, "index.html", renderPage(article));
  const metadata = `---\nlayout: null\ntitle: ${JSON.stringify(article.title)}\n---\n{{ page.title | jsonify }}\n`;
  await writeFile(folder, "article.json", metadata);
  return `../documents/${article.collection}/${encodeURIComponent(folderName)}/index.html`;
}

async function withRepository(action) {
  saveButton.disabled = refreshButton.disabled = true;
  status.textContent = "";
  try {
    await action(await getRepository());
  } catch (error) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") repository = undefined;
    status.textContent = error.name === "AbortError" ? "已取消选择文件夹。" : error.message;
  } finally {
    saveButton.disabled = refreshButton.disabled = false;
  }
}

document.querySelector("#add-text").addEventListener("click", () => addBlock("text").querySelector("textarea").focus());
document.querySelector("#add-link").addEventListener("click", () => addBlock("link").querySelector("input").focus());
document.querySelector("#add-image").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  addImages(picker.files);
  picker.value = "";
});

blocks.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const block = button.closest("fieldset");
  if (button.hasAttribute("data-remove")) {
    const image = imageBlocks.get(block);
    if (image) URL.revokeObjectURL(image.url);
    block.remove();
  } else if (button.dataset.move === "up" && block.previousElementSibling) {
    block.previousElementSibling.before(block);
    button.focus();
  } else if (button.dataset.move === "down" && block.nextElementSibling) {
    block.nextElementSibling.after(block);
    button.focus();
  }
});

form.addEventListener("paste", event => {
  const images = Array.from(event.clipboardData.files).filter(file => file.type.startsWith("image/"));
  if (!images.length) return;
  event.preventDefault();
  addImages(images, event.target.closest(".editor-block"));
});

form.addEventListener("dragover", event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  blocks.classList.add("is-dragging");
});
form.addEventListener("dragleave", event => {
  if (!form.contains(event.relatedTarget)) blocks.classList.remove("is-dragging");
});
form.addEventListener("drop", event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  blocks.classList.remove("is-dragging");
  addImages(event.dataTransfer.files, event.target.closest(".editor-block"));
});

document.querySelector("#preview").addEventListener("click", () => {
  try {
    document.querySelector("#preview-content").innerHTML = renderCard(readArticle(), block => block.url);
    status.textContent = "";
    document.querySelector("#article-preview").showModal();
  } catch (error) {
    status.textContent = error.message;
  }
});

form.addEventListener("submit", event => {
  event.preventDefault();
  let article;
  try { article = readArticle(); } catch (error) { status.textContent = error.message; return; }
  withRepository(async root => {
    savedLink.href = await saveArticle(root, article);
    savedLink.hidden = false;
    try {
      await rebuildIndex(root);
      status.textContent = "文章已保存。刷新首页就能看到新条目。";
    } catch (error) {
      status.textContent = `文章已保存。目录更新失败，请使用「更新本地目录」重试。${error.message}`;
    }
  });
});

refreshButton.addEventListener("click", () => withRepository(async root => {
  await rebuildIndex(root);
  status.textContent = "本地首页目录已更新。";
}));

addBlock("text");
