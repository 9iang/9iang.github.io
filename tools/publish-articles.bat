@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul

set "article_paths=documents/analysis documents/portfolio article-index.local.js"
set "publish_exit=1"
pushd "%~dp0.." >nul 2>&1
if errorlevel 1 goto no_project

where git >nul 2>&1
if errorlevel 1 goto no_git
if not exist ".git" goto wrong_project
if not exist "article-index.local.js" goto wrong_project

set "publish_branch="
for /f "delims=" %%B in ('git branch --show-current 2^>nul') do set "publish_branch=%%B"
if not "%publish_branch%"=="main" goto wrong_branch
for %%S in (MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD) do (
    git rev-parse --verify -q %%S >nul 2>&1
    if not errorlevel 1 goto operation_in_progress
)

echo 正在核对 GitHub 的 main 分支…
git fetch --no-tags origin main
if errorlevel 1 goto fetch_failed
git merge-base --is-ancestor FETCH_HEAD HEAD
if errorlevel 1 goto remote_changed

rem A push sends every pending commit, so check the existing history before adding a new one.
for /f "delims=" %%C in ('git rev-list --full-history -1 FETCH_HEAD..HEAD -- . ":(exclude)documents/analysis" ":(exclude)documents/portfolio" ":(exclude)article-index.local.js"') do goto other_commits

echo 正在提交两个栏目的文章变更…
git add -A -- %article_paths%
if errorlevel 1 goto commit_failed
git diff --cached --quiet -- %article_paths%
if errorlevel 2 goto commit_failed
if not errorlevel 1 goto check_push

git var GIT_AUTHOR_IDENT >nul 2>&1
if errorlevel 1 goto default_author
git var GIT_COMMITTER_IDENT >nul 2>&1
if errorlevel 1 goto default_author
git commit --only -m "Update website articles" -- %article_paths%
goto check_commit

:default_author
echo Git 未配置提交者，本次使用 Codex 作为作者。
git -c user.name=Codex -c user.email=codex@localhost commit --only -m "Update website articles" -- %article_paths%

:check_commit
if errorlevel 1 goto commit_failed

:check_push
git merge-base --is-ancestor HEAD FETCH_HEAD
if errorlevel 2 goto commit_failed
if not errorlevel 1 goto already_current

echo 正在推送文章…
git push origin main:main
if errorlevel 1 goto push_failed
echo 已推送到 GitHub。GitHub Pages 构建完成后，访客即可看到更新。
goto success

:already_current
echo 两个栏目已是最新，没有需要推送的修改。

:success
set "publish_exit=0"
goto finish

:no_git
echo 找不到 Git。请先安装 Git for Windows，并让命令行可以调用 git。
goto finish

:wrong_project
echo 找不到网站项目。请从项目的 tools 文件夹运行此批处理。
goto finish

:wrong_branch
echo 当前需要处于 main 分支。
goto finish

:operation_in_progress
echo 仓库正在合并或处理其他 Git 操作，请先完成当前操作。
goto finish

:fetch_failed
echo 无法读取 GitHub 的 main 分支，请检查网络和 GitHub 登录状态。
goto finish

:remote_changed
echo GitHub 有本地尚未合入的提交，请先同步 main 分支，再运行发布。
goto finish

:other_commits
echo 当前待推送的提交包含其他项目文件，请先处理这些提交，再单独发布文章。
goto finish

:commit_failed
echo 文章提交失败，请查看上方的 Git 提示。
goto finish

:push_failed
echo 推送失败，提交已保存在本地。处理上方的 Git 提示后可以再次运行。
goto finish

:no_project
echo 无法进入项目文件夹。
goto exit_script

:finish
popd

:exit_script
if /i not "%~1"=="--no-pause" pause
exit /b %publish_exit%
