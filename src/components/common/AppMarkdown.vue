<script setup lang="ts">
/*
 * 教材文で許可する段落・改行・強調・リストだけをVue要素として描画する。
 * 生HTML、リンク、画像を解釈せず、v-htmlを使わないことで問題データ由来のHTML実行を防ぐ。
 */
import { computed } from 'vue'

type MarkdownInline =
  | {
      type: 'text'
      content: string
    }
  | {
      type: 'strong'
      content: string
    }
  | {
      type: 'break'
    }

type MarkdownBlock =
  | {
      type: 'paragraph'
      inlines: MarkdownInline[]
    }
  | {
      type: 'unordered-list' | 'ordered-list'
      items: MarkdownInline[][]
    }

const props = defineProps<{
  content: string
}>()

const UNORDERED_LIST_PATTERN = /^\s{0,3}-\s+(.+)$/
const ORDERED_LIST_PATTERN = /^\s{0,3}\d+\.\s+(.+)$/

// インライン文字列はVueのテキスト補間へ渡し、Markdown中のHTMLを文字列のまま扱う。
const parseInline = (text: string): MarkdownInline[] => {
  const inlines: MarkdownInline[] = []
  const strongPattern = /\*\*(.+?)\*\*/g
  let currentIndex = 0

  for (const match of text.matchAll(strongPattern)) {
    const matchIndex = match.index

    if (matchIndex > currentIndex) {
      inlines.push({
        type: 'text',
        content: text.slice(currentIndex, matchIndex),
      })
    }

    inlines.push({
      type: 'strong',
      content: match[1],
    })
    currentIndex = matchIndex + match[0].length
  }

  if (currentIndex < text.length) {
    inlines.push({
      type: 'text',
      content: text.slice(currentIndex),
    })
  }

  return inlines
}

const parseParagraph = (lines: string[]): MarkdownBlock => {
  const inlines: MarkdownInline[] = []

  lines.forEach((line, index) => {
    if (index > 0) {
      inlines.push({ type: 'break' })
    }

    inlines.push(...parseInline(line))
  })

  return {
    type: 'paragraph',
    inlines,
  }
}

const parseMarkdown = (markdown: string): MarkdownBlock[] => {
  // 対応構文を明示的なブロック型へ限定し、未対応構文を任意HTMLへ展開しない。
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let lineIndex = 0

  while (lineIndex < lines.length) {
    const line = lines[lineIndex]

    if (!line.trim()) {
      lineIndex += 1
      continue
    }

    const unorderedMatch = line.match(UNORDERED_LIST_PATTERN)
    const orderedMatch = line.match(ORDERED_LIST_PATTERN)

    if (unorderedMatch || orderedMatch) {
      const isOrdered = Boolean(orderedMatch)
      const items: MarkdownInline[][] = []

      while (lineIndex < lines.length) {
        const listMatch = lines[lineIndex].match(
          isOrdered ? ORDERED_LIST_PATTERN : UNORDERED_LIST_PATTERN,
        )

        if (!listMatch) {
          break
        }

        items.push(parseInline(listMatch[1]))
        lineIndex += 1
      }

      blocks.push({
        type: isOrdered ? 'ordered-list' : 'unordered-list',
        items,
      })
      continue
    }

    const paragraphLines: string[] = []

    while (lineIndex < lines.length) {
      const paragraphLine = lines[lineIndex]

      if (
        !paragraphLine.trim() ||
        UNORDERED_LIST_PATTERN.test(paragraphLine) ||
        ORDERED_LIST_PATTERN.test(paragraphLine)
      ) {
        break
      }

      paragraphLines.push(paragraphLine)
      lineIndex += 1
    }

    blocks.push(parseParagraph(paragraphLines))
  }

  return blocks
}

const blocks = computed(() => parseMarkdown(props.content))
</script>

<template>
  <div v-if="blocks.length > 0" class="app-body-text min-w-0 wrap-break-word">
    <template v-for="(block, blockIndex) in blocks" :key="blockIndex">
      <p v-if="block.type === 'paragraph'" class="mt-2 tracking-normal first:mt-0">
        <template v-for="(inline, inlineIndex) in block.inlines" :key="inlineIndex">
          <strong v-if="inline.type === 'strong'" class="font-semibold text-app-heading">
            {{ inline.content }}
          </strong>
          <br v-else-if="inline.type === 'break'" />
          <template v-else>{{ inline.content }}</template>
        </template>
      </p>

      <component
        :is="block.type === 'ordered-list' ? 'ol' : 'ul'"
        v-else
        class="mt-2 space-y-2 pl-6 first:mt-0"
        :class="block.type === 'ordered-list' ? 'list-decimal' : 'list-disc'"
      >
        <li v-for="(itemInlines, itemIndex) in block.items" :key="itemIndex" class="pl-1">
          <template v-for="(inline, inlineIndex) in itemInlines" :key="inlineIndex">
            <strong v-if="inline.type === 'strong'" class="font-semibold text-app-heading">
              {{ inline.content }}
            </strong>
            <template v-else-if="inline.type === 'text'">{{ inline.content }}</template>
          </template>
        </li>
      </component>
    </template>
  </div>
</template>
