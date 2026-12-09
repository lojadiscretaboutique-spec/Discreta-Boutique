// Minimal XLSX transport for plain tabular workbooks; no macros, formulas or external relationships.
export const PRODUCT_COLUMNS = ['referencia', 'id', 'nome', 'sku', 'codigo_barras', 'categoria', 'descricao', 'preco_venda', 'preco_custo', 'preco_promocional', 'estoque', 'estoque_minimo', 'tem_variacoes', 'atributo_personalizado', 'imagem_1', 'imagem_2', 'imagem_3', ...Array.from({ length: 12 }, (_, i) => [`especificacao_${i + 1}_nome`, `especificacao_${i + 1}_valor`]).flat(), 'modo_disponibilidade', 'disponivel_agora', 'aceita_observacoes', 'modo_artesanato', 'dias_producao', 'personalizacao_json'];
export const VARIANT_COLUMNS = ['referencia_pai', 'id', 'tamanho', 'cor', 'valor_personalizado', 'rotulo', 'sku', 'preco', 'estoque', 'ativo'];
// Cabeçalhos das abas de dados permanecem estáveis; todas as orientações são em pt-BR.
const P='Produtos', V='Variações', optional='Opcional', required='Obrigatório', keep='Mantém o valor existente em atualizações.';
const specRows=Array.from({length:12},(_,i)=>{const n=i+1;const examples=[['Material','Microfibra'],['Composição','90% poliamida e 10% elastano'],['Possui bojo','Sim'],['Possui aro','Não'],['Dimensões','20 x 30 cm'],['Acabamento','Fosco'],['Peso','500 g'],['Origem','Nacional'],['Fabricante','Marca exemplo'],['Modelo','Clássico'],['Capacidade','750 ml'],['Cuidados','Lavar à mão']];return [[P,`especificacao_${n}_nome`,optional,'Nome da característica descritiva do produto. Não é tamanho, cor nem outra variação. Preencha junto com o valor correspondente.','Texto de até 50 caracteres.',examples[i][0],'Não cria esta característica; em atualização mantém a anterior.'],[P,`especificacao_${n}_valor`,optional,'Valor ou resposta da característica indicada no nome da mesma especificação. Não é preço nem quantidade.','Texto de até 120 caracteres.',examples[i][1],'Deixe os dois campos vazios quando não precisar da característica. '+keep]];}).flat();
export const INSTRUCTIONS = [
 ['Aba','Campo','Obrigatoriedade','Para que serve','Formato e valores aceitos','Exemplo','Se ficar vazio'],
 [P,'referencia',required,'Código de controle da linha do produto na planilha. Use uma referência única e estável; repita-a na aba Variações para ligar o produto às suas variações.','Texto único de até 128 caracteres. Preserve zeros à esquerda.','PROD001','A linha será rejeitada.'],
 [P,'id',optional,'Identificador interno do Balcão Vitrine. Utilize somente o ID de um produto exportado da própria loja. Não é o SKU.','Texto com letras, números, hífen ou sublinhado.','ID obtido na exportação','Novo cadastro ou identificação por referência, SKU ou código de barras.'],
 [P,'nome',required,'Nome comercial do produto que aparecerá no cadastro e na vitrine.','Texto de 2 a 120 caracteres.','Conjunto Pandora','Obrigatório em novos produtos; '+keep],
 [P,'sku',optional,'Código de referência comercial utilizado pela loja para identificar o produto.','Texto de até 50 caracteres; preserve zeros à esquerda.','00042','Novo produto sem SKU; '+keep],
 [P,'codigo_barras',optional,'Código de barras utilizado na busca e leitura do produto.','Texto; código válido conforme o cadastro. Preserve zeros à esquerda.','7891234567895','Gera código interno no novo produto; '+keep],
 [P,'categoria',optional,'Categoria interna criada pelo parceiro para organizar o catálogo. Não altera a classificação no Marketplace.','Texto de até 60 caracteres.','Calcinhas','Novo produto: Geral; '+keep],
 [P,'descricao',optional,'Informações comerciais que descrevem o produto.','Texto de até 1.000 caracteres.','Conjunto de renda com alças ajustáveis.','Novo produto sem descrição; '+keep],
 [P,'preco_venda',required,'Preço normal de venda, em reais.','Número decimal não negativo. Vírgula ou ponto decimal.','62,90','Obrigatório em novo produto; '+keep],
 [P,'preco_custo',optional,'Quanto a loja paga pelo produto. Informação interna.','Número decimal não negativo.','25,00','Novo produto: 0; '+keep],
 [P,'preco_promocional',optional,'Preço temporário de oferta; deve ser menor que o preço de venda.','Número decimal válido ou 0 para remover a promoção.','48,00','Novo produto sem promoção; '+keep],
 [P,'estoque',optional,'Quantidade final disponível; não soma ao saldo e não gera movimentação. Se houver variações, o saldo é calculado a partir delas.','Número inteiro, respeitando as regras da loja.','30','Novo produto simples: 0; '+keep],
 [P,'estoque_minimo',optional,'Quantidade que serve de referência para alertas de reposição.','Número inteiro não negativo.','5','Usa o padrão da loja no novo produto; '+keep],
 [P,'tem_variacoes',optional,'Indica se o produto possui tamanhos, cores ou outras opções. Preencha a aba Variações quando houver opções.','Sim ou Não.','Sim','O sistema identifica a presença de variações; as anteriores são preservadas.'],
 [P,'atributo_personalizado',optional,'Nome de uma característica que diferencia as variações, além de tamanho e cor. Não confundir com especificações descritivas.','Texto de até 40 caracteres.','Sabor','Sem atributo adicional; '+keep],
 ...[1,2,3].map(n=>[P,`imagem_${n}`,optional,`Endereço público da imagem ${n} do produto. Imagem 1 é a principal. Alimentação e segmento simples aceitam uma imagem; outros modelos aceitam até três.`, 'URL HTTPS pública, inclusive PNG, JPG, WebP ou Google Drive público quando renderizável.','https://exemplo.com/foto.png','Novo produto pode ficar sem imagem; '+keep]),
 ...specRows,
 [P,'modo_disponibilidade',optional,'Exclusivo das configurações de alimentação. Define se a venda depende da quantidade em estoque ou de uma indicação de disponibilidade.','Digite stock para controlar por estoque; availability para disponibilidade.','availability','Em novo produto de alimentação: stock se informou estoque, caso contrário availability; '+keep],
 [P,'disponivel_agora',optional,'Configuração de alimentação: informa se o item está disponível para venda agora.','Sim ou Não.','Sim','Novo produto de alimentação: Sim; '+keep],
 [P,'aceita_observacoes',optional,'Configuração de alimentação: permite ao cliente acrescentar observações no pedido do item.','Sim ou Não.','Sim','Novo produto de alimentação: Sim; '+keep],
 [P,'modo_artesanato',optional,'Configuração do segmento artesanal: indica se o item está pronto para venda ou se será produzido por encomenda. Não é uma categoria de produto.','Digite ready para pronta entrega ou made_to_order para sob encomenda.','made_to_order','Mantém a configuração existente. Se todos os campos artesanais ficarem vazios, não cria configuração artesanal na importação.'],
 [P,'dias_producao',optional,'Prazo de produção, em dias, para o produto artesanal.','Inteiro entre 0 e 180; para sob encomenda, o sistema utiliza ao menos 1 dia (0 é ajustado conforme a regra atual).','7','Mantém prazo existente; ao configurar artesanato novo, utiliza 3 dias como padrão.'],
 [P,'personalizacao_json',optional,'Configuração avançada do artesanato: define campos para o cliente informar nome, frase ou outra personalização. Se não souber usar este formato, deixe vazio e configure pelo painel.','Lista no formato JSON, até 8 campos. label é o nome; required indica se é obrigatório (true/false); maxLength limita caracteres de 10 a 200; placeholder é a dica. Use [] para limpar.','[{"label":"Nome","required":true,"maxLength":40}]','Preserva campos existentes; em nova configuração, nenhum campo de personalização.'],
 [V,'referencia_pai',required,'Referencia o produto principal da primeira aba. Deve ser exatamente o mesmo código informado em referencia.','Texto que corresponda a uma referência única na aba Produtos.','PROD001','A linha da variação será rejeitada.'],
 [V,'id',optional,'Identificador interno de uma variação exportada. Para novas variações, deixe vazio.','Texto com letras, números, hífen ou sublinhado.','ID obtido na exportação','A combinação de atributos ou rótulo identifica a variação.'],
 [V,'tamanho',optional,'Tamanho da variação.','Texto de até 40 caracteres.','M','Sem tamanho; mantém o tamanho anterior quando identificado.'],
 [V,'cor',optional,'Cor da variação.','Texto de até 40 caracteres.','Preto','Sem cor; mantém a cor anterior quando identificado.'],
 [V,'valor_personalizado',optional,'Valor da característica adicional definida em atributo_personalizado na aba Produtos.','Texto de até 40 caracteres.','Chocolate (atributo: Sabor)','Sem valor adicional; mantém o anterior quando identificado.'],
 [V,'rotulo',optional,'Nome exibido para identificar uma variação. Se não informar atributos, utilize um rótulo para identificá-la.','Texto de até 90 caracteres.','Preto · M','O sistema monta a identificação a partir dos atributos ou preserva o rótulo existente.'],
 [V,'sku',optional,'Código comercial exclusivo da variação dentro do produto.','Texto de até 50 caracteres; preserve zeros à esquerda.','PAN-M-PTO','Novo registro sem SKU; '+keep],
 [V,'preco',optional,'Preço de venda específico desta variação.','Número decimal entre 0 e 10.000.000.','65,90','Nova variação utiliza o preço do produto principal; '+keep],
 [V,'estoque',optional,'Saldo final desta variação. O estoque do produto principal é calculado a partir das variações.','Número inteiro de 0 a 1.000.000.','8','Nova variação: 0; '+keep],
 [V,'ativo',optional,'Define se esta opção estará disponível quando o produto principal for ativado.','Sim ou Não.','Sim','Nova variação: Sim; '+keep],
 ['Geral','Regras','—','Novos produtos entram inativos. A importação não gera vendas, movimentações de estoque ou lançamentos financeiros.','Não altere os cabeçalhos nem use fórmulas ou macros.','Use a prévia para revisar os registros.','Campos vazios em atualizações geralmente preservam dados existentes.'],
 ['Geral','Imagens','—','As URLs não são copiadas para o Storage. O arquivo deve estar público; o Google Drive pode impedir exibição direta.','Use HTTPS. No Drive, permita acesso a qualquer pessoa com o link.','https://drive.google.com/file/d/ID/view','Adicione imagens depois no painel.'],
 ['Geral','Variações','—','A aba Variações não possui GTIN, imagem, custo ou promoção individual no cadastro atual.','Cada linha deve ter atributos, rótulo ou ID existente.','Preto / M','Variações omitidas em atualização são preservadas.'],
 ['Geral','Campos técnicos','—','Os nomes dos campos e códigos como ready, made_to_order, stock e availability são mantidos para compatibilidade.','Siga exatamente os valores indicados acima.','ready = pronta entrega','Não preencha campos de outro segmento.']
];
const enc = new TextEncoder(), dec = new TextDecoder();
const xml = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => { for (let n = 0; n < 8; n++)
    i = (i >>> 1) ^ ((i & 1) ? 0xedb88320 : 0); return i >>> 0; });
function crc(bytes) { let c = 0xffffffff; for (const b of bytes)
    c = (c >>> 8) ^ crcTable[(c ^ b) & 255]; return (c ^ 0xffffffff) >>> 0; }
function header(n) { const a = new Uint8Array(n); return [a, new DataView(a.buffer)]; }
function join(parts) { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let pos = 0; for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
} return out; }
function zip(files) { const chunks = [], central = []; let offset = 0; for (const [name, content] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(content), c = crc(d);
    const [h, v] = header(30);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint32(14, c, true);
    v.setUint32(18, d.length, true);
    v.setUint32(22, d.length, true);
    v.setUint16(26, n.length, true);
    chunks.push(h, n, d);
    const [q, w] = header(46);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint32(16, c, true);
    w.setUint32(20, d.length, true);
    w.setUint32(24, d.length, true);
    w.setUint16(28, n.length, true);
    w.setUint32(42, offset, true);
    central.push(q, n);
    offset += h.length + n.length + d.length;
} const dir = join(central), [end, v] = header(22); v.setUint32(0, 0x06054b50, true); v.setUint16(8, central.length / 2, true); v.setUint16(10, central.length / 2, true); v.setUint32(12, dir.length, true); v.setUint32(16, offset, true); return join([...chunks, dir, end]); }
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
function sheet(rows, instructions = false) { return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${instructions ? [15,30,18,62,65,50,62].map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('') : '<col min="1" max="80" width="22" customWidth="1" style="1"/>'}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}"${instructions ? ` ht="${i===0?24:72}" customHeight="1"` : ''}>${r.map((x, j) => x === '' || x === null || x === undefined ? '' : `<c r="${col(j)}${i + 1}" t="inlineStr" s="${i === 0 ? 2 : instructions ? 3 : 1}"><is><t xml:space="preserve">${xml(x)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`; }
export function makeWorkbook(products = [], variants = []) { const names = ['Produtos', 'Variações', 'Instruções']; const rows = [[PRODUCT_COLUMNS, ...products.map(p => PRODUCT_COLUMNS.map(k => p[k] ?? ''))], [VARIANT_COLUMNS, ...variants.map(p => VARIANT_COLUMNS.map(k => p[k] ?? ''))], INSTRUCTIONS]; const files = { '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`, '_rels/.rels': `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`, 'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`, 'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${pkg}">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId4" Type="${rel}/styles" Target="styles.xml"/></Relationships>`, 'xl/styles.xml': `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF166534"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` }; rows.forEach((r, i) => files[`xl/worksheets/sheet${i + 1}.xml`] = sheet(r, i === 2)); return zip(files); }
// Parse only ordinary XLSX ZIP entries, bound compressed and decompressed bytes before XML parsing.
async function unzip(buffer) { const a = new Uint8Array(buffer); if (a.length > 32 * 1024 * 1024 || a.length < 22)
    throw Error('Planilha inválida ou acima de 32 MB.'); const d = new DataView(a.buffer, a.byteOffset, a.byteLength); let end = -1; for (let i = a.length - 22; i >= Math.max(0, a.length - 65557); i--)
    if (d.getUint32(i, true) === 0x06054b50 && i + 22 + d.getUint16(i + 20, true) === a.length) {
        end = i;
        break;
    } if (end < 0)
    throw Error('Arquivo XLSX inválido.'); const count = d.getUint16(end + 10, true); let p = d.getUint32(end + 16, true), total = 0; const result = new Map(); if (count > 256 || d.getUint16(end + 4, true) || d.getUint16(end + 6, true))
    throw Error('Arquivo ZIP não suportado.'); for (let i = 0; i < count; i++) {
    if (p + 46 > end || d.getUint32(p, true) !== 0x02014b50)
        throw Error('Diretório ZIP inválido.');
    const flags = d.getUint16(p + 8, true), method = d.getUint16(p + 10, true), compressed = d.getUint32(p + 20, true), size = d.getUint32(p + 24, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), off = d.getUint32(p + 42, true), checksum = d.getUint32(p + 16, true);
    const name = dec.decode(a.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (flags & 1 || /vbaProject|\.bin$/i.test(name))
        throw Error('Macros ou criptografia não são aceitas.');
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name))
        continue;
    total += size;
    if (size > 32 * 1024 * 1024 || total > 64 * 1024 * 1024 || off + 30 > a.length || d.getUint32(off, true) !== 0x04034b50)
        throw Error('Limite de conteúdo da planilha excedido.');
    const start = off + 30 + d.getUint16(off + 26, true) + d.getUint16(off + 28, true);
    if (start + compressed > a.length || result.has(name))
        throw Error('Arquivo XLSX corrompido.');
    let bytes = a.subarray(start, start + compressed);
    if (method === 8) {
        const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const chunks = [];
        let length = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            length += value.length;
            if (length > size || length > 32 * 1024 * 1024) {
                await reader.cancel();
                throw Error('Conteúdo compactado inválido.');
            }
            chunks.push(value);
        }
        bytes = join(chunks);
    }
    else if (method !== 0)
        throw Error('Compressão não suportada.');
    if (bytes.length !== size || crc(bytes) !== checksum)
        throw Error('Integridade da planilha inválida.');
    result.set(name, dec.decode(bytes));
} return result; }
function doc(s) { if (!s || /<!DOCTYPE|<!ENTITY/i.test(s))
    throw Error('XML inválido ou não permitido.'); const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length)
    throw Error('XML da planilha inválido.'); return d; }
const tags = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
const textParts = node => tags(node, 't').map(t => t.textContent || '').join('');
export async function readWorkbook(buffer) { const files = await unzip(buffer); const workbook = doc(files.get('xl/workbook.xml')), relationships = doc(files.get('xl/_rels/workbook.xml.rels')); const shared = files.has('xl/sharedStrings.xml') ? tags(doc(files.get('xl/sharedStrings.xml')), 'si').map(textParts) : []; const refs = new Map(tags(relationships, 'Relationship').filter(r => r.getAttribute('TargetMode') !== 'External').map(r => [r.getAttribute('Id'), r.getAttribute('Target')])); const out = []; for (const s of tags(workbook, 'sheet')) {
    const target = refs.get(s.getAttributeNS(rel, 'id') || s.getAttribute('r:id'));
    if (!target)
        continue;
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    const raw = files.get(path);
    if (!raw)
        continue;
    const name = s.getAttribute('name') || '';
    if (name.toLowerCase().startsWith('instru'))
        continue;
    const rows = [];
    for (const row of tags(doc(raw), 'row')) {
        const values = [];
        for (const cell of tags(row, 'c')) {
            if (tags(cell, 'f').length)
                throw Error('Fórmulas não são aceitas. Cole apenas valores.');
            const ref = cell.getAttribute('r') || '', letters = ref.match(/^[A-Z]+/i)?.[0];
            if (!letters)
                continue;
            let index = 0;
            for (const l of letters.toUpperCase())
                index = index * 26 + l.charCodeAt(0) - 64;
            if (index > 256)
                throw Error('Máximo de 256 colunas.');
            const type = cell.getAttribute('t'), v = tags(cell, 'v')[0]?.textContent || '';
            if (type === 'e')
                throw Error('Célula com erro. Corrija a planilha.');
            values[index - 1] = type === 'inlineStr' ? textParts(cell) : type === 's' ? (shared[Number(v)] ?? '') : type === 'b' ? (v === '1' ? 'Sim' : 'Não') : v;
        }
        if (values.some(v => String(v ?? '').trim()))
            rows.push(Array.from({ length: values.length }, (_, i) => values[i] ?? ''));
        if (rows.length > 25001)
            throw Error('Máximo de 25.000 linhas por aba.');
    }
    out.push({ name, rows });
} if (!out.length)
    throw Error('Nenhuma aba de dados encontrada.'); return out; }
