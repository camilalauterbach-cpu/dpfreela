// Standard questions of the public event registration form (same as the
// company's Google Form + DPfreela required extras: mãe, pai, UFs, Pix).
export const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export const EDUCATION_OPTIONS = [
  "Analfabeto",
  "Até o 5º ano incompleto do Ensino Fundamental",
  "5º ano completo do Ensino Fundamental",
  "6º ao 9º ano do Ensino Fundamental",
  "Ensino Fundamental completo",
  "Ensino Médio incompleto",
  "Ensino Médio completo",
  "Ensino Superior incompleto",
  "Ensino Superior completo",
  "Pós graduação",
  "Mestrado",
  "Doutorado",
];

export type RegField = {
  key: string;
  label: string;
  required?: boolean;
  type?: "text" | "email" | "tel" | "date" | "select" | "radio";
  options?: { value: string; label: string }[] | string[];
  max?: number;
  full?: boolean;
  section: string;
};

const o = (a: string[]) => a;

export const REG_FIELDS: RegField[] = [
  { section: "Identificação", key: "email", label: "E-mail", required: true, type: "email", max: 255 },
  { section: "Identificação", key: "cpf", label: "CPF", required: true, max: 14 },
  { section: "Identificação", key: "full_name", label: "Nome completo", required: true, max: 150, full: true },
  { section: "Identificação", key: "social_name", label: "Nome social, se houver", max: 150, full: true },
  { section: "Identificação", key: "gender", label: "Sexo", required: true, type: "radio", options: o(["Masculino", "Feminino"]) },
  { section: "Identificação", key: "race_color", label: "Etnia e raça do trabalhador", required: true, type: "select", options: o(["Branca", "Preta", "Parda", "Amarela", "Indígena", "Não informado"]) },
  { section: "Identificação", key: "marital_status", label: "Estado civil", required: true, type: "select", options: o(["Solteiro(a)", "Casado(a)", "Divorciado(a)", "Separado(a)", "Viúvo(a)", "União estável"]) },
  { section: "Identificação", key: "education_level", label: "Grau de instrução", required: true, type: "select", options: EDUCATION_OPTIONS },
  { section: "Identificação", key: "mother_name", label: "Nome completo da mãe (como no documento)", required: true, max: 150, full: true },
  { section: "Identificação", key: "father_name", label: "Nome completo do pai (como no documento, se houver)", max: 150, full: true },
  { section: "Nascimento", key: "birth_date", label: "Data de nascimento", required: true, type: "date" },
  { section: "Nascimento", key: "birth_city", label: "Local de nascimento (cidade)", required: true, max: 120 },
  { section: "Nascimento", key: "birth_state", label: "UF de nascimento", required: true, type: "select", options: UFS },
  { section: "Nascimento", key: "nationality", label: "País de nacionalidade", required: true, max: 60 },
  { section: "Endereço", key: "residence_country", label: "Local de residência", required: true, type: "radio", options: o(["Brasil", "Exterior"]) },
  { section: "Endereço", key: "zip_code", label: "CEP", required: true, max: 10 },
  { section: "Endereço", key: "street_type", label: "Tipo de logradouro", required: true, type: "select", options: o(["Rua", "Avenida", "Travessa", "Estrada", "Rodovia", "Alameda", "Praça", "Largo", "Outro"]) },
  { section: "Endereço", key: "street", label: "Logradouro (nome da rua etc)", required: true, max: 200, full: true },
  { section: "Endereço", key: "address_number", label: "Número (se não houver coloque 0)", required: true, max: 20 },
  { section: "Endereço", key: "address_complement", label: "Complemento (casa, apto)", required: true, max: 80 },
  { section: "Endereço", key: "neighborhood", label: "Bairro/Distrito", required: true, max: 120 },
  { section: "Endereço", key: "city", label: "Município", required: true, max: 120 },
  { section: "Endereço", key: "state", label: "UF", required: true, type: "select", options: UFS },
  { section: "Documento e contato", key: "rg", label: "Número do RG", required: true, max: 20 },
  { section: "Documento e contato", key: "rg_issuer", label: "Órgão emissor do RG (Ex. SSP)", required: true, max: 20 },
  { section: "Documento e contato", key: "rg_state", label: "UF do RG", required: true, type: "select", options: UFS },
  { section: "Documento e contato", key: "phone_main", label: "Telefone/WhatsApp para contato", required: true, type: "tel", max: 20 },
  { section: "Documento e contato", key: "intermittent_other", label: "Possui outro vínculo de contrato de trabalho INTERMITENTE em 2026?", required: true, type: "radio", options: o(["Sim", "Não"]), full: true },
  { section: "Pagamento", key: "pix_key_type", label: "Tipo da chave Pix", required: true, type: "select", options: [
    { value: "cpf", label: "CPF" }, { value: "phone", label: "Telefone" }, { value: "email", label: "E-mail" }, { value: "random", label: "Aleatória" },
  ] },
  { section: "Pagamento", key: "pix_key", label: "Chave Pix (em seu nome)", required: true, max: 120 },
];

export const REG_LABELS: Record<string, string> = Object.fromEntries(REG_FIELDS.map((f) => [f.key, f.label]));

export function optionLabel(f: RegField, v: string) {
  const opt = (f.options ?? []).find((x) => (typeof x === "string" ? x : x.value) === v);
  return opt ? (typeof opt === "string" ? opt : opt.label) : v;
}
