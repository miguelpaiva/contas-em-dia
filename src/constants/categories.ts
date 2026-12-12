import type { CategoryId, ExpenseType, IncomeType } from '@/types/finance';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  icon: string;
  color: string;
  tintBg: string;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  casa: {
    id: 'casa',
    label: 'Casa e Aluguel',
    icon: 'home',
    color: '#0E9F77',
    tintBg: '#E6F7F1',
  },
  contas: {
    id: 'contas',
    label: 'Luz, Água e Gás',
    icon: 'flash',
    color: '#D97706',
    tintBg: '#FEF3C7',
  },
  mercado: {
    id: 'mercado',
    label: 'Mercado e Comida',
    icon: 'cart',
    color: '#EA580C',
    tintBg: '#FFEDD5',
  },
  cartao: {
    id: 'cartao',
    label: 'Cartão de Crédito',
    icon: 'card',
    color: '#7C3AED',
    tintBg: '#F3E8FF',
  },
  saude: {
    id: 'saude',
    label: 'Saúde e Remédios',
    icon: 'medkit',
    color: '#DC2626',
    tintBg: '#FEE2E2',
  },
  transporte: {
    id: 'transporte',
    label: 'Transporte e Condução',
    icon: 'bus',
    color: '#2563EB',
    tintBg: '#DBEAFE',
  },
  celular: {
    id: 'celular',
    label: 'Celular e Internet',
    icon: 'wifi',
    color: '#0284C7',
    tintBg: '#E0F2FE',
  },
  familia: {
    id: 'familia',
    label: 'Família e Filhos',
    icon: 'people',
    color: '#DB2777',
    tintBg: '#FCE7F3',
  },
  lazer: {
    id: 'lazer',
    label: 'Passeio e Lazer',
    icon: 'happy',
    color: '#0D9488',
    tintBg: '#CCFBF1',
  },
  salario: {
    id: 'salario',
    label: 'Salário',
    icon: 'cash',
    color: '#059669',
    tintBg: '#D1FAE5',
  },
  extra: {
    id: 'extra',
    label: 'Bico / Extra',
    icon: 'sparkles',
    color: '#0D9488',
    tintBg: '#CCFBF1',
  },
  beneficio: {
    id: 'beneficio',
    label: 'Benefício / Pensão',
    icon: 'shield-checkmark',
    color: '#2563EB',
    tintBg: '#DBEAFE',
  },
  outros: {
    id: 'outros',
    label: 'Outros',
    icon: 'pricetag',
    color: '#475569',
    tintBg: '#F1F5F9',
  },
};

export interface TypeOption<T extends string> {
  value: T;
  label: string;
  hint: string;
  icon: string;
  defaultCategory: CategoryId;
  defaultMonthly: boolean;
  suggestions: string[];
}

export const EXPENSE_TYPE_OPTIONS: TypeOption<ExpenseType>[] = [
  {
    value: 'bill',
    label: 'Conta da casa',
    hint: 'Luz, água, internet, gás ou boleto',
    icon: 'receipt',
    defaultCategory: 'contas',
    defaultMonthly: true,
    suggestions: ['Conta de Luz', 'Conta de Água', 'Internet / Wi-Fi', 'Gás', 'Celular'],
  },
  {
    value: 'rent',
    label: 'Aluguel ou moradia',
    hint: 'Aluguel, condomínio ou prestação',
    icon: 'home',
    defaultCategory: 'casa',
    defaultMonthly: true,
    suggestions: ['Aluguel', 'Condomínio', 'Prestação da Casa', 'IPTU'],
  },
  {
    value: 'card',
    label: 'Cartão de crédito',
    hint: 'Compra no cartão (à vista ou em vezes)',
    icon: 'card',
    defaultCategory: 'cartao',
    defaultMonthly: false,
    suggestions: ['Compra no Mercado', 'Farmácia', 'Roupa / Calçado', 'Loja / Parcela'],
  },
  {
    value: 'single',
    label: 'Gasto só dessa vez',
    hint: 'Mercado, farmácia, lanche ou imprevisto',
    icon: 'bag-handle',
    defaultCategory: 'mercado',
    defaultMonthly: false,
    suggestions: ['Mercado', 'Padaria / Feira', 'Farmácia', 'Passagem / Uber', 'Conserto'],
  },
  {
    value: 'recurring',
    label: 'Outro gasto todo mês',
    hint: 'Escola, plano de saúde, academia, TV',
    icon: 'repeat',
    defaultCategory: 'outros',
    defaultMonthly: true,
    suggestions: ['Plano de Saúde', 'Escola / Curso', 'Academia', 'Ajuda em Casa', 'Streaming / TV'],
  },
];

export const INCOME_TYPE_OPTIONS: TypeOption<IncomeType>[] = [
  {
    value: 'salary',
    label: 'Salário',
    hint: 'Pagamento fixo do trabalho',
    icon: 'cash',
    defaultCategory: 'salario',
    defaultMonthly: true,
    suggestions: ['Salário do mês', 'Salário da empresa', '13º Salário'],
  },
  {
    value: 'advance',
    label: 'Vale / Adiantamento',
    hint: 'Parte do salário que cai antes',
    icon: 'wallet',
    defaultCategory: 'salario',
    defaultMonthly: true,
    suggestions: ['Vale / Quinzena', 'Adiantamento', 'Vale-Alimentação'],
  },
  {
    value: 'extra',
    label: 'Bico / Dinheiro extra',
    hint: 'Serviço por fora, hora extra, freela',
    icon: 'sparkles',
    defaultCategory: 'extra',
    defaultMonthly: false,
    suggestions: ['Serviço / Bico', 'Hora Extra', 'Comissão', 'Freela'],
  },
  {
    value: 'benefit',
    label: 'Aposentadoria / Auxílio',
    hint: 'INSS, pensão ou benefício do governo',
    icon: 'shield-checkmark',
    defaultCategory: 'beneficio',
    defaultMonthly: true,
    suggestions: ['Aposentadoria INSS', 'Pensão', 'Benefício / Auxílio'],
  },
  {
    value: 'other',
    label: 'Venda / Outro valor',
    hint: 'Algo que você vendeu ou recebeu',
    icon: 'gift',
    defaultCategory: 'outros',
    defaultMonthly: false,
    suggestions: ['Venda', 'Reembolso', 'Presente em dinheiro'],
  },
];

export const CARD_COLORS = [
  { label: 'Roxo', hex: '#7C3AED' },
  { label: 'Laranja', hex: '#EA580C' },
  { label: 'Azul', hex: '#2563EB' },
  { label: 'Verde', hex: '#059669' },
  { label: 'Vermelho', hex: '#DC2626' },
  { label: 'Grafite', hex: '#334155' },
] as const;

export const LIST_PRESETS = [
  { title: 'Compras do Mercado', icon: 'cart', color: '#EA580C' },
  { title: 'Farmácia e Saúde', icon: 'medkit', color: '#DC2626' },
  { title: 'Lista da Casa', icon: 'home', color: '#0E9F77' },
  { title: 'Material Escolar', icon: 'book', color: '#2563EB' },
  { title: 'Passeio / Viagem', icon: 'airplane', color: '#7C3AED' },
] as const;
