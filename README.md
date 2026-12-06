# 个人简历网站

## 添加文章

1. 用电脑上的 Microsoft Edge 或 Chrome 打开 `tools/editor.html`。
2. 选择栏目，填写标题与正文。使用「添加文字」「添加图片」「添加链接」排版，也可以直接粘贴截图。
3. 点击「保存文章」，首次保存时选择本项目的根文件夹 `9iang.github.io`，并允许浏览器写入该目录。
4. 从编辑器打开保存后的文章，或刷新 `index.html` 查看首页列表。

「若有所思」的文章保存在 `documents/analysis/`，「个人作品」保存在 `documents/portfolio/`。每篇文章有独立文件夹，包含阅读页、目录元数据和附图。移动或删除文章后，可以在编辑器里点「更新本地目录」。要修改已保存的文章，可编辑其文件夹内的 `index.html`；更改标题时同步修改 `article.json` 里的 `title`。

## 发布

把文章文件夹与更新后的 `article-index.local.js` 提交并推送到 `main`。GitHub Pages 下次构建时会自动生成公开目录。访客点击标题即可阅读文章，并通过页面左上角的链接返回原栏目。
