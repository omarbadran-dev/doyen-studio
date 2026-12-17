// Run with: npm test  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import JSZip from 'jszip'
import { languageOf, modelFormat, parseTable, siteAddress } from '../src/preview.ts'
import { columnOf, readWorkbook } from '../src/xlsx.ts'

test('code is coloured by its file name', () => {
  assert.equal(languageOf('src/App.tsx'), 'typescript')
  assert.equal(languageOf('main.go'), 'go')
  assert.equal(languageOf('deploy/Dockerfile'), 'dockerfile')
  assert.equal(languageOf('LICENSE'), 'plaintext')
})

test('comma and tab separated files become rows, quotes included', () => {
  assert.deepEqual(parseTable('name,city\r\n"Badran, Omar",Cairo\n"say ""hi""",\n'), [
    ['name', 'city'],
    ['Badran, Omar', 'Cairo'],
    ['say "hi"', ''],
  ])
  assert.deepEqual(parseTable('a\tb\n1\t2', '\t'), [['a', 'b'], ['1', '2']])
  assert.deepEqual(parseTable('"two\nlines",x'), [['two\nlines', 'x']])
})

test('the site view opens only this computer', () => {
  assert.equal(siteAddress('5173'), 'http://localhost:5173/')
  assert.equal(siteAddress('localhost:3000/about'), 'http://localhost:3000/about')
  assert.equal(siteAddress('http://127.0.0.1:8080'), 'http://127.0.0.1:8080/')
  assert.equal(siteAddress('http://[::1]:4000'), 'http://[::1]:4000/')
  assert.equal(siteAddress('https://app.localhost'), 'https://app.localhost/')
  for (const far of ['example.com', 'https://google.com', 'http://localhost.evil.com', 'http://user@localhost', 'file:///etc/passwd', 'javascript:alert(1)', 'http://192.168.1.5']) {
    assert.equal(siteAddress(far), null, far)
  }
})

test('models are read by their own loader', () => {
  assert.equal(modelFormat('car.GLB'), 'gltf')
  assert.equal(modelFormat('a/b.gltf'), 'gltf')
  assert.equal(modelFormat('part.stl'), 'stl')
  assert.equal(modelFormat('pot.obj'), 'obj')
  assert.equal(modelFormat('pot.fbx'), null)
})

test('a workbook is read on this computer, sheet by sheet', async () => {
  const zip = new JSZip()
  zip.file('xl/workbook.xml', '<workbook><sheets><sheet name="Sales &amp; costs" sheetId="1" r:id="rId1"/><sheet name="Empty" sheetId="2" r:id="rId2"/></sheets></workbook>')
  zip.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="x" Target="/xl/worksheets/sheet2.xml"/></Relationships>')
  zip.file('xl/sharedStrings.xml', '<sst><si><t>Month</t></si><si><r><t>Tot</t></r><r><t xml:space="preserve">al </t></r></si></sst>')
  zip.file(
    'xl/worksheets/sheet1.xml',
    '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
      '<row r="3"><c r="A3" t="inlineStr"><is><t>May &lt;late&gt;</t></is></c><c r="B3"><v>12.5</v></c><c r="C3" t="b"><v>1</v></c>' +
      '<c r="D3"><f>SUM(B1:B3)</f><v></v></c><c r="E3"><f>B3*2</f><v>25</v></c></row></sheetData></worksheet>',
  )
  zip.file('xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>')
  const sheets = await readWorkbook(await zip.generateAsync({ type: 'uint8array' }))
  assert.deepEqual(sheets, [
    { name: 'Sales & costs', rows: [['Month', '', 'Total '], [], ['May <late>', '12.5', 'TRUE', '=SUM(B1:B3)', '25']] },
    { name: 'Empty', rows: [] },
  ])
  assert.equal(columnOf('A1'), 0)
  assert.equal(columnOf('AA7'), 26)
})
