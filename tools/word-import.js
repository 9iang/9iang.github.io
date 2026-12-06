(function (root, create) {
  if (typeof module === "object" && module.exports) module.exports = create();
  else root.ArticleWord = create();
})(globalThis, () => {
  "use strict";

  const imageTypes = new Map([
    ["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"],
    ["image/gif", "gif"], ["image/avif", "avif"],
  ]);
  const tags = new Set([
    "p", "h2", "h3", "h4", "h5", "h6", "strong", "em", "u", "s", "sup", "sub",
    "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "blockquote", "br", "a", "img",
  ]);
  const dropTags = new Set(["script", "style", "iframe", "object", "svg", "math", "template"]);

  function escapeHtml(value) {
    return value.replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
  }

  function textOf(node) {
    return node.text ?? node.children?.map(textOf).join("") ?? "";
  }

  function parseBrowserHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = html;

    function parseChildren(parent) {
      return Array.from(parent.childNodes).flatMap(node => {
        if (node.nodeType === Node.TEXT_NODE) return [{ text: node.textContent }];
        if (node.nodeType !== Node.ELEMENT_NODE) return [];
        return [{
          tag: node.localName,
          attrs: Object.fromEntries(Array.from(node.attributes, attr => [attr.name, attr.value])),
          children: parseChildren(node),
        }];
      });
    }

    return parseChildren(template.content);
  }

  function normalizeHeadings(nodes, title) {
    return nodes.flatMap((node, index) => {
      const text = textOf(node).trim();
      const match = /^h([1-6])$/.exec(node.tag);
      if (match) {
        if (index === 0 && text === title) return [];
        return [{ ...node, tag: `h${Math.min(6, Number(match[1]) + 1)}` }];
      }
      if (node.tag !== "p") return [node];

      // Word documents often use bold or numbered text in place of heading styles.
      if (/^引言[：:]?$/.test(text)) return [{ tag: "h2", children: [{ text: "引言" }] }];
      if (/^(?:[一二三四五六七八九十]+[、．.]|附[：:])/.test(text)) return [{ tag: "h2", children: [{ text }] }];

      const numberHeading = /^\d+[、．.]\s*.+[？?]$/.test(text);
      const parts = node.children.filter(child => textOf(child).trim());
      const shortBoldHeading = text.length <= 24 && parts.length === 1 && parts[0].tag === "strong" && !/[。！!，,；;）)]$/.test(text);
      if (numberHeading || shortBoldHeading) return [{ tag: "h3", children: [{ text }] }];
      return [node];
    });
  }

  function webUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    } catch {
      return "";
    }
    return "";
  }

  function renderWord(nodes, images, imageSource) {
    function render(node) {
      if (typeof node.text === "string") return escapeHtml(node.text);
      if (dropTags.has(node.tag)) return "";

      const attrs = node.attrs ?? {};
      if (node.tag === "img") {
        const image = images.get(attrs.src);
        if (!image) return "";
        return `<img src="${escapeHtml(imageSource(image))}" alt="${escapeHtml(attrs.alt ?? "")}" loading="lazy" decoding="async">`;
      }
      if (node.tag === "br") return "<br>";

      const content = (node.children ?? []).map(render).join("");
      if (!tags.has(node.tag)) return content;
      if (node.tag === "a") {
        const address = webUrl(attrs.href);
        return address ? `<a href="${escapeHtml(address)}" target="_blank" rel="noopener noreferrer">${content}</a>` : content;
      }
      if (node.tag === "table") return `<div class="article-table"><table>${content}</table></div>`;

      const attributes = [];
      if (node.tag === "td" || node.tag === "th") {
        for (const key of ["colspan", "rowspan"]) {
          if (/^[1-9]\d?$/.test(attrs[key])) attributes.push(` ${key}="${attrs[key]}"`);
        }
        if (node.tag === "th" && (attrs.scope === "col" || attrs.scope === "row")) attributes.push(` scope="${attrs.scope}"`);
      }
      if (node.tag === "ol" && /^[1-9]\d{0,3}$/.test(attrs.start)) attributes.push(` start="${attrs.start}"`);
      return `<${node.tag}${attributes.join("")}>${content}</${node.tag}>`;
    }
    return nodes.map(render).join("\n");
  }

  async function fromDocx(mammoth, arrayBuffer, parseHtml, title) {
    const images = new Map();
    let unsupportedImages = 0;
    const result = await mammoth.convertToHtml({ arrayBuffer }, {
      styleMap: ["u => u"],
      externalFileAccess: false,
      convertImage: mammoth.images.imgElement(async image => {
        if (!imageTypes.has(image.contentType)) {
          unsupportedImages += 1;
          return {};
        }
        const bytes = Uint8Array.from(atob(await image.read("base64")), character => character.charCodeAt(0));
        const picture = new Blob([bytes], { type: image.contentType });
        const key = `word-image-${images.size + 1}`;
        images.set(key, { picture });
        return { src: key };
      }),
    });
    const nodes = normalizeHeadings(parseHtml(result.value), title);
    return { type: "word", nodes, images, warnings: result.messages.length + unsupportedImages };
  }

  return { fromDocx, parseBrowserHtml, renderWord, escapeHtml, textOf, imageTypes };
});
