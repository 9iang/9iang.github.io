"use strict";

const form = document.querySelector("#article-form");
const blocks = document.querySelector("#editor-blocks");
const status = document.querySelector("#editor-status");
const picker = document.querySelector("#image-picker");
const savedLink = document.querySelector("#open-article");
const saveButton = document.querySelector("#save");
const refreshButton = document.querySelector("#refresh-index");
const wordPicker = document.querySelector("#word-picker");
const importButton = document.querySelector("#import-word");
const collections = ["analysis", "portfolio"];
const blockNames = { text: "文字", image: "图片", link: "链接", word: "Word 内容", table: "表格" };
const { fromDocx, parseBrowserHtml, extractTables, createTable, renderWord, imageTypes } = window.ArticleWord;
const { renderCard, packageArticle } = window.ArticleRenderer;
const imageBlocks = new WeakMap();
const wordBlocks = new WeakMap();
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

function addWordBlock(word, after = null, label = blockNames.word) {
  const html = renderWord(word.nodes, word.images, image => {
    image.url ??= URL.createObjectURL(image.picture);
    return image.url;
  });
  const initial = blocks.firstElementChild;
  if (blocks.children.length === 1 && initial.dataset.type === "text" && !initial.querySelector("textarea").value.trim()) initial.remove();
  const block = addBlock("word", null, after?.isConnected ? after : null);
  block.querySelector("legend").textContent = label;
  block.querySelector(".article-word").innerHTML = html;
  wordBlocks.set(block, word);
  return block;
}

function addTableCell(row) {
  const field = document.createElement("textarea");
  field.rows = 1;
  row.insertCell().append(field);
}

function addTableRow(table, columns) {
  const row = table.tBodies[0].insertRow();
  for (let column = 0; column < columns; column += 1) addTableCell(row);
}

function updateTableControls(block) {
  const table = block.querySelector("table");
  for (const [rowIndex, row] of Array.from(table.rows).entries()) {
    for (const [columnIndex, cell] of Array.from(row.cells).entries()) {
      cell.firstElementChild.setAttribute("aria-label", `第 ${rowIndex + 1} 行第 ${columnIndex + 1} 列`);
    }
  }
  block.querySelector('[data-table-action="remove-row"]').disabled = table.rows.length === 1;
  block.querySelector('[data-table-action="remove-column"]').disabled = table.rows[0].cells.length === 1;
}

function resizeTable(block, action) {
  const table = block.querySelector("table");
  switch (action) {
    case "add-row":
      addTableRow(table, table.rows[0].cells.length);
      break;
    case "add-column":
      for (const row of table.rows) addTableCell(row);
      break;
    case "remove-row":
      if (table.rows.length > 1) table.deleteRow(-1);
      break;
    case "remove-column":
      if (table.rows[0].cells.length > 1) {
        for (const row of table.rows) row.deleteCell(-1);
      }
      break;
  }
  updateTableControls(block);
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
    } else if (type === "word") {
      content.push(wordBlocks.get(block));
    } else if (type === "table") {
      const table = block.querySelector("table");
      const values = Array.from(table.rows, row => Array.from(row.cells, cell => cell.firstElementChild.value.trim()));
      if (values.some(row => row.some(Boolean))) {
        const hasHeader = block.querySelector("[data-table-header]").checked;
        content.push({ type: "word", nodes: [createTable(values, hasHeader)], images: new Map() });
      }
    } else if (type === "link") {
      const [label, address] = Array.from(block.querySelectorAll("input"), input => input.value.trim());
      if (!label && !address) continue;
      let url;
      try { url = new URL(address); } catch { throw new Error("请填写有效的链接网址，例如 https://example.com。"); }
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("链接网址需要以 https:// 或 http:// 开头。");
      content.push({ type, label: label || address, address: url.href });
    }
  }
  if (!content.length) throw new Error("请添加文字、图片、链接或表格内容。");
  return { title, collection, content };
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
  const { html, images, metadata } = packageArticle(article);

  if (images.length) {
    const directory = await folder.getDirectoryHandle("images", { create: true });
    for (const image of images) await writeFile(directory, image.path.slice("images/".length), image.picture);
  }

  await writeFile(folder, "index.html", html);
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
document.querySelector("#add-table").addEventListener("click", () => {
  const block = addBlock("table");
  const table = block.querySelector("table");
  for (let row = 0; row < 3; row += 1) addTableRow(table, 3);
  updateTableControls(block);
  block.querySelector("textarea").focus();
});
importButton.addEventListener("click", () => wordPicker.click());
wordPicker.addEventListener("change", async () => {
  const file = wordPicker.files[0];
  wordPicker.value = "";
  if (!file) return;
  if (!/\.docx$/i.test(file.name)) {
    status.textContent = "请选择 .docx 文件。";
    return;
  }
  importButton.disabled = true;
  try {
    const name = file.name.replace(/\.docx$/i, "");
    const word = await fromDocx(window.mammoth, await file.arrayBuffer(), parseBrowserHtml, name);
    if (!word.nodes.length) throw new Error("文档里没有可导入的正文。");
    addWordBlock(word);
    if (!form.elements.title.value.trim()) form.elements.title.value = name.slice(0, 120);
    const tables = extractTables(word.nodes).length;
    const result = tables ? `Word 已导入，识别到 ${tables} 张表格。` : "Word 已导入。";
    status.textContent = result + (word.warnings ? "部分元素无法按原格式转换，请先预览。" : "可以预览并保存。");
  } catch (error) {
    status.textContent = `无法导入 Word：${error.message}`;
  } finally {
    importButton.disabled = false;
  }
});
picker.addEventListener("change", () => {
  addImages(picker.files);
  picker.value = "";
});

blocks.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const block = button.closest("fieldset");
  if (button.dataset.tableAction) {
    resizeTable(block, button.dataset.tableAction);
  } else if (button.hasAttribute("data-remove")) {
    const image = imageBlocks.get(block);
    if (image) URL.revokeObjectURL(image.url);
    const word = wordBlocks.get(block);
    if (word) for (const importedImage of word.images.values()) if (importedImage.url) URL.revokeObjectURL(importedImage.url);
    block.remove();
  } else if (button.dataset.move === "up" && block.previousElementSibling) {
    block.previousElementSibling.before(block);
    button.focus();
  } else if (button.dataset.move === "down" && block.nextElementSibling) {
    block.nextElementSibling.after(block);
    button.focus();
  }
});

blocks.addEventListener("change", event => {
  if (event.target.hasAttribute("data-table-header")) {
    event.target.closest(".editor-block").querySelector("table").toggleAttribute("data-header", event.target.checked);
  }
});

form.addEventListener("paste", event => {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const after = event.target.closest(".editor-block");
  const html = clipboard.getData("text/html");
  if (!event.target.matches("input") && /<table(?:\s|>)/i.test(html)) {
    const tables = extractTables(parseBrowserHtml(html));
    if (tables.length) {
      event.preventDefault();
      addWordBlock({ type: "word", nodes: tables, images: new Map() }, after, "粘贴的表格");
      status.textContent = `已粘贴 ${tables.length} 张表格。`;
      return;
    }
  }
  const images = Array.from(clipboard.files).filter(file => file.type.startsWith("image/"));
  if (!images.length) return;
  event.preventDefault();
  addImages(images, after);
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
