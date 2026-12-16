import { defineConfig } from 'vitepress'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sidebars from './sidebar.mjs'

function placeholderPlugin() {
  const root = resolve(import.meta.dirname, '..')
  const placeholder = resolve(root, 'api', 'figures', 'placeholder.png')
  return {
    name: 'placeholder-images',
    resolveId(id, importer) {
      if (!importer || !id.match(/\.(png|jpg|jpeg|gif|svg|webp)$/i)) return
      const importerDir = resolve(importer, '..')
      const resolved = resolve(importerDir, id)
      if (!existsSync(resolved)) {
        return placeholder
      }
    },
  }
}

function fixSpanCrossingTableCells(src) {
  let prev
  do {
    prev = src
    src = src.replace(
      /(<span[^>]*>)([\s\S]*?)\|([\s\S]*?)<\/span>/g,
      (match, open, beforePipe, afterPipe) =>
        open + beforePipe + '</span>|' + afterPipe
    )
  } while (src !== prev)
  return src
}

function escapeVueInterpolations(html) {
  return html.replace(
    /(<code\b[\s\S]*?<\/code>|<pre\b[\s\S]*?<\/pre>)|(\{\{[\s\S]*?\}\})/g,
    (match, codeBlock, templateExpr) => {
      if (codeBlock) return codeBlock
      return '<span v-pre>' + templateExpr + '</span>'
    }
  )
}

function loadHeaderCache(filePath) {
  const cachePath = filePath + '.header'
  if (!existsSync(cachePath)) return null
  try {
    return JSON.parse(readFileSync(cachePath, 'utf-8'))
  } catch {
    return null
  }
}

export default defineConfig({
  title: 'Ascend C',
  description: 'Ascend C 算子开发文档',
  lang: 'zh-CN',
  ignoreDeadLinks: true,

  markdown: {
    html: false,
    config(md) {
      const originalRender = md.render.bind(md)
      md.render = function (src, env) {
        src = fixSpanCrossingTableCells(src)
        let html = originalRender(src, env)
        html = html.replace(/<p>\s*CANNFILTER_DIV_(\w+)_OPEN\s*<\/p>/g, '<div data-filter="$1">')
        html = html.replace(/<p>\s*CANNFILTER_DIV_(\w+)_CLOSE\s*<\/p>/g, '</div>')
        html = escapeVueInterpolations(html)
        return html
      }
    },
  },

  transformPageData(pageData) {
    const cache = loadHeaderCache(pageData.filePath)
    if (cache && cache.length > 0) {
      pageData.headers = cache
    }
  },

  vite: {
    plugins: [placeholderPlugin()],
  },

  themeConfig: {
    logo: '/CANNlogo.png',

    nav: [
      { text: '首页', link: '/' },
      { text: '算子库', link: '/#cat-ops' },
      { text: '通信库', link: '/#cat-comm' },
      { text: '图引擎', link: '/#cat-graph' },
      { text: '算子编程', link: '/#cat-programming' },
      { text: '运行时', link: '/#cat-runtime' },
      { text: '调试与分析工具', link: '/#cat-tools' },
      { text: '参考', link: '/#cat-reference' },
    ],

    sidebar: sidebars,

    search: {
      provider: 'local',
    },

    outline: {
      level: [2, 3],
      label: '本页内容',
    },

    docFooter: {
      prev: '上一页',
      next: '下一页',
    },

    footer: {
      copyright: 'Copyright © 2026 Huawei Technologies Co., Ltd. All Rights Reserved.<br>版权所有 © 2026 华为技术有限公司 保留一切权利',
    },
  },
})
