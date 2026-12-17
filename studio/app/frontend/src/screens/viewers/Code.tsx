// Code and plain text in Monaco, read only. The editor and its helpers are
// bundled with the app, so nothing is fetched from the internet.
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import CssWorker from 'monaco-editor/languages/features/css/css.worker?worker'
import HtmlWorker from 'monaco-editor/languages/features/html/html.worker?worker'
import JsonWorker from 'monaco-editor/languages/features/json/json.worker?worker'
import TsWorker from 'monaco-editor/languages/features/typescript/ts.worker?worker'
import { useEffect, useRef } from 'react'
import { useSettings } from '../../settings'
import { languageOf } from '../../preview'

self.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    if (label === 'json') return new JsonWorker()
    if (label === 'css' || label === 'scss' || label === 'less') return new CssWorker()
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new HtmlWorker()
    if (label === 'typescript' || label === 'javascript') return new TsWorker()
    return new EditorWorker()
  },
}

export default function Code({ text, path }: { text: string; path: string }) {
  const { dark } = useSettings()
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const editor = monaco.editor.create(box.current!, {
      value: text,
      language: languageOf(path),
      readOnly: true,
      domReadOnly: true,
      automaticLayout: true,
      minimap: { enabled: text.length > 4000 },
      scrollBeyondLastLine: false,
      fontSize: 13,
      renderValidationDecorations: 'off',
      theme: dark ? 'vs-dark' : 'vs',
    })
    return () => {
      editor.getModel()?.dispose()
      editor.dispose()
    }
  }, [text, path])

  useEffect(() => monaco.editor.setTheme(dark ? 'vs-dark' : 'vs'), [dark])

  return <div ref={box} className="code-view" dir="ltr" />
}
