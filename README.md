# 个人简历网站

## 添加文章

1. 用电脑上的 Microsoft Edge 或 Chrome 打开 `tools/editor.html`。
2. 选择栏目，点「导入 Word」选择 `.docx`，也可以用「添加文字」「添加图片」「添加链接」排版或直接粘贴截图。
3. 点击「保存文章」，首次保存时选择本项目的根文件夹 `9iang.github.io`，并允许浏览器写入该目录。
4. 从编辑器打开保存后的文章，或刷新 `index.html` 查看首页列表。

「若有所思」的文章保存在 `documents/analysis/`，「个人作品」保存在 `documents/portfolio/`。每篇文章有独立文件夹，包含阅读页、目录元数据和附图。移动或删除文章后，可以在编辑器里点「更新本地目录」。要修改已保存的文章，可编辑其文件夹内的 `index.html`；更改标题时同步修改 `article.json` 里的 `title`。

Word 导入支持常见标题、加粗和斜体、列表、表格、图片及网页链接。页眉页脚、分页、文本框和复杂对象的版式需要在发布前预览确认。导入内容作为一个预览块显示。正文有改动时，可以在 Word 中修改后重新导入。

## 发布

保存文章后，双击 `tools/publish-articles.bat`。批处理会提交 `documents/analysis/`、`documents/portfolio/` 和 `article-index.local.js` 的改动，并推送到 `origin/main`。GitHub Pages 构建完成后，访客就能看到更新。

如果推送失败，处理窗口里的 Git 提示后再次运行即可。若仓库中已有尚未推送的非文章提交，批处理会暂停发布，避免把它们一起传上去。
