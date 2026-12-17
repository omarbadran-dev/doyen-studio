// Spreadsheets: an Excel workbook, or comma and tab separated values, as a table.
import { useEffect, useState } from 'react'
import { useSettings } from '../../settings'
import { bytesOf, parseTable } from '../../preview'
import { MAX_ROWS, readWorkbook, type Sheet } from '../../xlsx'

export default function SheetView({ data, text, path }: { data: string; text: string; path: string }) {
  const { t } = useSettings()
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const [shown, setShown] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (data) readWorkbook(bytesOf(data)).then(setSheets, () => setFailed(true))
    else setSheets([{ name: '', rows: parseTable(text, path.toLowerCase().endsWith('.tsv') ? '\t' : ',').slice(0, MAX_ROWS) }])
  }, [data, text, path])

  if (failed) return <p className="empty">{t.files.cannot}</p>
  if (!sheets) return null
  const rows = sheets[shown]?.rows ?? []
  const width = Math.max(0, ...rows.map((row) => row.length))
  return (
    <div className="sheet-view" dir="ltr">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th />
              {Array.from({ length: width }, (_, n) => (
                <th key={n}>{columnName(n)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                <th>{r + 1}</th>
                {Array.from({ length: width }, (_, n) => (
                  <td key={n} dir="auto">
                    {row[n] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sheets.length > 1 && (
        <div className="sheet-tabs" role="tablist">
          {sheets.map((sheet, n) => (
            <button key={n} role="tab" aria-selected={n === shown} className={n === shown ? 'on' : ''} onClick={() => setShown(n)}>
              {sheet.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function columnName(n: number): string {
  let name = ''
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}
