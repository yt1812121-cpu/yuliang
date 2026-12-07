# 余量

面向学生和实习生活的手机记账网页。支持日常与自由消费、跨日分配、日历、双环收支图表，以及文字、图片、CSV、XLSX 导入。

首次运行前执行 `python3 scripts/prepare-assets.py` 下载已锁定并校验的公开依赖。

本地运行：`python3 -m http.server 4173 --directory dist`，打开 http://localhost:4173/ 。无需构建。

GitHub Pages：仓库 Settings → Pages → Source 选择 GitHub Actions。推送 main 后自动部署 dist。

账单保存在当前浏览器，不随代码上传。文字解析使用本地规则，图片使用 Tesseract OCR，表格使用 SheetJS。切换域名或浏览器不会自动迁移原有账单；请先在原网页备份，保留原网页以便查看历史数据。

第三方授权文件保留在 dist/ocr 和 dist/vendor 中。
