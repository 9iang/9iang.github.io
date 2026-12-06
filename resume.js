const resume = window.RESUME;
const documentCollections = ["analysis", "portfolio"];
const articleOrder = new Intl.Collator("zh-CN", { numeric: true });

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

async function loadArticleIndex() {
  if (location.protocol === "file:") return window.LOCAL_ARTICLES;

  try {
    const response = await fetch("./article-index.json", { cache: "no-cache" });
    if (!response.ok) return null;
    const articles = await response.json();
    return Array.isArray(articles) ? articles : null;
  } catch {
    return null;
  }
}

function renderCollection(key, articles) {
  const list = document.getElementById(`${key}-documents`);
  const folder = `documents/${key}/`;
  const documents = articles?.filter(article => {
    if (typeof article?.title !== "string" || typeof article.path !== "string" || !article.path.startsWith(folder)) return false;
    return /^[^./\\][^/\\]*\/index\.html$/.test(article.path.slice(folder.length));
  }).sort((first, second) => articleOrder.compare(second.path, first.path)) ?? [];

  if (!documents.length) {
    const empty = document.createElement("li");
    empty.className = "empty-documents";
    empty.textContent = articles ? "暂无文章" : "暂时无法读取文章列表";
    list.append(empty);
  }

  for (const article of documents) {
    const segments = article.path.split("/");
    const entry = document.createElement("li");
    const row = document.createElement("a");
    row.className = "document-row";
    row.href = `./${segments.map(encodeURIComponent).join("/")}`;

    const icon = document.createElement("span");
    icon.className = "document-icon";
    icon.setAttribute("aria-hidden", "true");
    const title = document.createElement("span");
    title.className = "document-title";
    title.textContent = article.title;
    title.title = article.title;
    const arrow = document.createElement("span");
    arrow.className = "document-arrow";
    arrow.textContent = "›";
    arrow.setAttribute("aria-hidden", "true");
    row.append(icon, title, arrow);
    entry.append(row);
    list.append(entry);
  }

  if (list.scrollHeight > list.clientHeight) list.tabIndex = 0;
}

const title = resume.siteTitle || "个人简历";
document.title = title;
setText("footer-name", title);
setText("profile-name", resume.name);
setText("intro-name", resume.name);
setText("profile-role", resume.role);
setText("bio", resume.bio);

if (resume.photo) {
  const portrait = document.getElementById("portrait");
  const photo = document.createElement("img");
  photo.alt = `${resume.name}的照片`;
  photo.addEventListener("load", () => portrait.replaceChildren(photo), { once: true });
  photo.src = resume.photo;
}

if (resume.education) {
  setText("education-school", resume.education.school);
  setText("education-program", resume.education.program);
  setText("education-period", resume.education.period);
  document.getElementById("education-section").hidden = false;
}

const skills = document.getElementById("skills");
for (const skill of resume.skills) {
  const item = document.createElement("li");
  item.textContent = skill;
  skills.append(item);
}
document.getElementById("skills-section").hidden = !resume.skills.length;

const contacts = document.getElementById("contacts");
for (const [key, label] of [["wechat", "微信"], ["qq", "QQ"], ["email", "邮箱"]]) {
  const value = resume.contacts[key];
  const term = document.createElement("dt");
  term.textContent = label;
  const detail = document.createElement("dd");

  if (key === "email" && value) {
    const mail = document.createElement("a");
    mail.href = `mailto:${encodeURIComponent(value).replace("%40", "@")}`;
    mail.textContent = value;
    detail.append(mail);
  } else {
    detail.textContent = value || "未填写";
  }

  contacts.append(term, detail);
}

for (const key of documentCollections) setText(`${key}-title`, resume[key].title);
loadArticleIndex().then(articles => {
  for (const key of documentCollections) renderCollection(key, articles);
});
