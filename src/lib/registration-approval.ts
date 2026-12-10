/** Errors are allow-listed: never display PostgreSQL details to the administrator. */
export function approvalError(error: { message?: string; code?: string }): string {
  const messages: Record<string, string> = {
    invalid_pix_pf: "Chave Pix PF inválida. Revise o tipo, o formato e os dígitos verificadores.",
    invalid_pix_pj: "Chave Pix PJ inválida. Revise o tipo, o formato e os dígitos verificadores.",
    invalid_bank_pf: "Conta PF incompleta. Informe banco, agência, conta e tipo da conta.",
    invalid_bank_pj: "Conta PJ incompleta. Informe banco, agência, conta e tipo da conta.",
    invalid_cnpj: "CNPJ inválido. Confira os caracteres e os dígitos verificadores.",
    invalid_cpf: "CPF inválido. Confira os números e os dígitos verificadores.",
    cnpj_conflict: "O CNPJ informado diverge do CNPJ existente. Revise os dois valores antes de aprovar; nenhum pagamento PJ foi vinculado.",
    cnpj_other_worker: "Este CNPJ consta em outro trabalhador. Encaminhe para revisão administrativa.",
    already_reviewed: "Esta solicitação já foi aprovada ou recusada. Recarregue a lista.",
    forbidden: "Seu perfil não tem autorização para esta operação.",
    inactive_worker: "Este CPF pertence a um cadastro excluído ou unificado. Revise o cadastro principal antes de continuar.",
    registration_conflict: "Há divergências cadastrais. Compare os dados e confirme a complementação sem substituir informações existentes.",
    payment_duplicate: "Este pagamento já está cadastrado. Nenhum registro existente foi alterado.",
    invalid_payment_method: "Escolha Pix ou conta bancária para cada titularidade obrigatória.",
    invalid_company_name: "Informe a razão social da pessoa jurídica.",
    invalid_document: "Um anexo está incompleto ou não corresponde a um tipo de documento permitido.",
    correction_not_allowed: "A revisão só pode corrigir respostas de uma solicitação pendente, com justificativa; CPF e identidade não podem ser alterados.",
    not_found: "Solicitação não encontrada. Recarregue a lista.",
  };
  const entry = Object.entries(messages).find(([key]) => (error.message ?? "").includes(key));
  if (entry) return entry[1];
  if (error.code === "42501") return messages.forbidden;
  return "Não foi possível concluir a integração do cadastro. Nada foi aprovado; tente novamente ou solicite revisão administrativa.";
}

export const COMPLEMENT_ONLY = "DP_COMPLEMENTAR_SEM_SUBSTITUIR";