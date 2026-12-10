import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { evaluateSeriesAudienceEducationCompatibility } from './audience-compatibility'

test('магистратура + бакалавриат блокируется', () => {
  const result = evaluateSeriesAudienceEducationCompatibility({
    seriesLevel: { id: 3, name: 'магистратура' },
    seriesForm: { id: 1, name: 'очная' },
    audienceLevel: { id: 2, name: 'бакалавриат' },
    audienceForm: { id: 1, name: 'очная' }
  })

  assert.equal(result.compatible, false)
  assert.match(result.label, /занятие — магистратура, состав — бакалавриат/)
})

test('одинаковые уровень и форма разрешены', () => {
  const result = evaluateSeriesAudienceEducationCompatibility({
    seriesLevel: { id: 3, name: 'магистратура' },
    seriesForm: { id: 1, name: 'очная' },
    audienceLevel: { id: 3, name: 'магистратура' },
    audienceForm: { id: 1, name: 'очная' }
  })

  assert.equal(result.compatible, true)
  assert.equal(result.label, 'совместим с текущим занятием')
})

test('несовместимый уже выбранный состав отображается как ошибка', () => {
  const result = evaluateSeriesAudienceEducationCompatibility({
    seriesLevel: { id: 3, name: 'магистратура' },
    seriesForm: { id: 1, name: 'очная' },
    audienceLevel: { id: 2, name: 'бакалавриат' },
    audienceForm: { id: 1, name: 'очная' },
    isSelected: true
  })

  assert.equal(result.compatible, false)
  assert.match(result.label, /^текущий состав несовместим:/)
})

test('mixed или unknown у состава блокируется при известном контексте серии', () => {
  const result = evaluateSeriesAudienceEducationCompatibility({
    seriesLevel: { id: 3, name: 'магистратура' },
    seriesForm: { id: 1, name: 'очная' },
    audienceLevel: { id: null, name: null },
    audienceForm: { id: null, name: null }
  })

  assert.equal(result.compatible, false)
  assert.match(result.label, /уровень не определён или смешанный/)
  assert.match(result.label, /форма не определена или смешанная/)
})

test('серверная синхронизация x_Series_Audience валидирует несовместимую связь', () => {
  const source = readFileSync('lib/audiences.ts', 'utf8')

  assert.match(source, /validateSeriesAudienceEducationCompatibility\(executor,\s*seriesId,\s*resolvedAudienceIds\)/)
  assert.match(source, /evaluateSeriesAudienceEducationCompatibility/)
  assert.match(source, /throw new Error\(`Несовместимый состав/)
})
