type Field = {
  name: string
  label: string
  placeholder?: string
  type?: 'date' | 'time' | 'tel' | 'number'
  options?: readonly string[]
  required?: boolean
  multiline?: boolean
}

const YES_NO = ['Sim', 'Não', 'Não informado']
const STATES =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(
    ' ',
  )

export const steps: { title: string; fields: Field[] }[] = [
  {
    title: 'Dados do solicitante',
    fields: [
      {
        name: 'solicitante',
        label: 'Nome completo do solicitante',
        placeholder: 'Ex.: Maria da Silva',
        required: true,
      },
      {
        name: 'cpfSolicitante',
        label: 'CPF do solicitante',
        placeholder: '000.000.000-00',
      },
      {
        name: 'telefone',
        label: 'Telefone para contato',
        placeholder: '(79) 00000-0000',
        type: 'tel',
        required: true,
      },
      {
        name: 'vinculo',
        label: 'Parentesco ou vínculo com o falecido',
        placeholder: 'Ex.: Filha, cônjuge ou profissional de saúde',
        required: true,
      },
      {
        name: 'instituicao',
        label: 'Instituição solicitante, quando aplicável',
        placeholder: 'Ex.: Unidade de Saúde do bairro',
      },
    ],
  },
  {
    title: 'Dados do falecido e do óbito',
    fields: [
      {
        name: 'nomeFalecido',
        label: 'Nome completo do falecido, se conhecido',
        placeholder: 'Ex.: João da Silva',
      },
      {
        name: 'documentoFalecido',
        label: 'CPF ou RG do falecido, se disponível',
        placeholder: 'Ex.: 000.000.000-00 ou 00.000.000-0',
      },
      { name: 'nascimento', label: 'Data de nascimento', type: 'date' },
      { name: 'idade', label: 'Idade', type: 'number', placeholder: 'Ex.: 72' },
      {
        name: 'sexo',
        label: 'Sexo',
        options: ['Feminino', 'Masculino', 'Outro', 'Não informado'],
      },
      {
        name: 'nomeMae',
        label: 'Nome da mãe, se conhecido',
        placeholder: 'Ex.: Ana da Silva',
      },
      {
        name: 'dataObito',
        label: 'Data aproximada do óbito',
        type: 'date',
        required: true,
      },
      {
        name: 'horaObito',
        label: 'Horário aproximado do óbito',
        type: 'time',
        required: true,
      },
      {
        name: 'localObito',
        label: 'Local do óbito',
        options: ['Residência', 'Hospital', 'Unidade de saúde', 'Outro'],
      },
      { name: 'assistencia', label: 'Houve assistência médica?', options: YES_NO },
      {
        name: 'historico',
        label: 'Histórico de doenças, se conhecido',
        placeholder: 'Ex.: Hipertensão em acompanhamento.',
        multiline: true,
      },
      {
        name: 'circunstancias',
        label: 'Circunstâncias do óbito',
        placeholder: 'Ex.: A família encontrou a pessoa sem resposta em casa pela manhã.',
        required: true,
        multiline: true,
      },
      {
        name: 'observacoes',
        label: 'Observações adicionais',
        placeholder: 'Ex.: Um familiar estará no local para receber a equipe.',
        multiline: true,
      },
    ],
  },
  {
    title: 'Localização da remoção',
    fields: [
      { name: 'cep', label: 'CEP', placeholder: '00000-000' },
      { name: 'uf', label: 'Estado', options: STATES, required: true },
      { name: 'cidade', label: 'Município', placeholder: 'Ex.: Aracaju', required: true },
      { name: 'bairro', label: 'Bairro', placeholder: 'Ex.: Centro' },
      {
        name: 'logradouro',
        label: 'Logradouro',
        placeholder: 'Ex.: Rua das Flores',
        required: true,
      },
      { name: 'numero', label: 'Número (ou S/N)', placeholder: 'Ex.: 120 ou S/N' },
      {
        name: 'complemento',
        label: 'Complemento',
        placeholder: 'Ex.: Bloco B, apto. 202',
      },
      {
        name: 'referencia',
        label: 'Ponto de referência',
        placeholder: 'Ex.: Ao lado da praça',
      },
    ],
  },
  { title: 'Documentação e confirmação', fields: [] },
]

export const documents = [
  'Documento de identificação do falecido',
  'Documento de identificação do solicitante',
  'Guia de encaminhamento ao SVO',
  'Relatório médico',
]
