// dsh-html-to-markdown — HTML 转 Markdown（基础实现，纯 Node）。
import { defineTool } from "@deepseek-ai/dsh-tools";

const name = "HTML 转 Markdown";
const inject = ["tools"];

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

/** 基础 HTML → Markdown：标题/段落/列表/代码/加粗/斜体/链接/图片/引用/分隔线。 */
function htmlToMarkdown(html) {
  let s = String(html);
  // 先规整换行与标签
  s = s.replace(/\r\n/g, "\n");
  // 列表项/列表容器前补换行（否则 <ul><li> 会粘在一行漏掉首项）
  s = s.replace(/<(ul|ol)[^>]*>/gi, "\n<$1>");
  s = s.replace(/<li[^>]*>/gi, "\n<li>");
  // 块级标签后补换行，便于按行处理
  const blocks = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "div", "ul", "ol", "li", "pre", "blockquote", "hr", "br", "tr"];
  for (const b of blocks) s = s.replace(new RegExp(`<\\/${b}>`, "gi"), `</${b}>\n`);
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<hr\s*\/?>/gi, "\n---\n");

  const lines = s.split("\n");
  const out = [];
  for (let raw of lines) {
    let line = raw.trim();
    if (!line) continue;
    // 代码块
    if (/^<(pre|code)/i.test(line)) {
      const code = line.replace(/<[^>]+>/g, "");
      out.push("```\n" + decodeEntities(code) + "\n```");
      continue;
    }
    // 标题
    const h = line.match(/^<h([1-6])[^>]*>(.*)<\/h\1>/i);
    if (h) { out.push("#".repeat(Number(h[1])) + " " + toMarkdownInline(h[2])); continue; }
    // 列表项
    const li = line.match(/^<li[^>]*>(.*)<\/li>/i);
    if (li) { out.push("- " + toMarkdownInline(li[1])); continue; }
    // 引用
    if (/^<blockquote>/i.test(line)) { out.push("> " + toMarkdownInline(line.replace(/<\/?blockquote>/gi, ""))); continue; }
    // 图片
    const img = line.match(/^<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/i);
    if (img) { out.push(`![${img[2]}](${img[1]})`); continue; }
    // 链接（整行）
    const a = line.match(/^<a[^>]*href=["']([^"']+)["'][^>]*>(.*)<\/a>/i);
    if (a) { out.push(`[${toMarkdownInline(a[2])}](${a[1]})`); continue; }
    // 段落
    const p = line.match(/^<p[^>]*>(.*)<\/p>/i);
    const content = p ? p[1] : line;
    const text = toMarkdownInline(content); // toMarkdownInline 内部处理 strong/em/code/a 等并去残留标签
    if (text) out.push(text);
  }
  return out.join("\n");
}

function toMarkdownInline(s) {
  let t = decodeEntities(s);
  t = t.replace(/<strong[^>]*>(.*?)<\/strong>/gi, "**$1**");
  t = t.replace(/<b[^>]*>(.*?)<\/b>/gi, "**$1**");
  t = t.replace(/<em[^>]*>(.*?)<\/em>/gi, "*$1*");
  t = t.replace(/<i[^>]*>(.*?)<\/i>/gi, "*$1*");
  t = t.replace(/<code[^>]*>(.*?)<\/code>/gi, "`$1`");
  t = t.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, "[$2]($1)");
  t = t.replace(/<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/gi, "![$2]($1)");
  t = t.replace(/<[^>]+>/g, "");
  return t;
}

async function apply(ctx, _config) {
  ctx.tools.register(defineTool({
    name: "html_to_markdown",
    description: "把 HTML 转换为 Markdown（基础实现：标题/段落/列表/代码块/加粗/斜体/链接/图片/引用/分隔线）。复杂 HTML 建议用 turndown 等完整库。",
    parameters: { html: { type: "string", required: true, description: "HTML 文本。" } },
    output: {
      schema: {
        type: "object", additionalProperties: false,
        properties: { markdown: { type: "string", required: true } },
      },
      render: (_a, v) => [{ type: "text", text: v.markdown }],
    },
    execute: async (args) => ({ markdown: htmlToMarkdown(args.html) }),
  }));
}

export { apply, inject, name };
