import { describe, expect, it } from 'vitest'
import { rowsToLinks } from '../components/BulkImportDialog'
import { parseCsv } from '../csv'

describe('Importação de CSV', () => {
  it('lê vírgula, aspas e o ponto e vírgula do Excel', () => {
    expect(parseCsv('url,alias\n"https://a.com/?x=1,2",promo\n\n')).toEqual([['url', 'alias'], ['https://a.com/?x=1,2', 'promo']])
    expect(parseCsv('﻿url;tags\r\nexemplo.com;"a;b"\r\n')).toEqual([['url', 'tags'], ['exemplo.com', 'a;b']])
  })

  it('transforma as colunas no formato da API', () => {
    const links = rowsToLinks(parseCsv('URL;Alias;max_clicks;tags;expires_at\nexemplo.com/a;promo;10;\"black friday;ig\";2099-12-31\nb.com;;;;\n'))
    expect(links[0]).toMatchObject({
      original_url: 'https://exemplo.com/a',
      custom_alias: 'promo',
      max_clicks: 10,
      tags: ['black friday', 'ig'],
    })
    // Data sem hora: até o fim do dia, no horário local
    expect(links[0]!.expires_at).toBe(new Date('2099-12-31T23:59').toISOString())
    expect(links[1]).toEqual({ original_url: 'https://b.com' })
  })
})
